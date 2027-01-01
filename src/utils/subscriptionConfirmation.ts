// The API may return 202 after accepting a charge/cancellation. The response is
// neither success nor failure; keep the operation locked until safely confirmed.
export type SubscriptionAction = "start" | "cancel";
export type SubscriptionPlan = "MONTHLY" | "YEARLY";

export type SubscriptionConfirmation = {
  id: string;
  action: SubscriptionAction;
  phase: "submitting" | "pending";
  plan?: SubscriptionPlan;
};

type Reservation = {
  scope: string;
  marker: SubscriptionConfirmation;
};

export type SubscriptionMutationResult<T> =
  | { outcome: "completed"; data: T }
  | { outcome: "pending" };

type MutationResponse<T> = { status: number; data: T };

const PREFIX = "retrivr.subscription-confirmation.v1:";
const CHANGE_EVENT = "retrivr-subscription-confirmation-change";
export const CONFIRMATION_STORAGE_UNAVAILABLE = "unavailable";

const keyFor = (scope: string) => PREFIX + scope;
const notify = () => window.dispatchEvent(new Event(CHANGE_EVENT));

// The backend JWT subject is the organization ID. Do not persist JWT, email,
// card data or payment credentials; the storage key is scoped to this ID only.
export const getSubscriptionOrganizationScope = (): string | null => {
  try {
    const token = localStorage.getItem("accessToken");
    const part = token?.split(".")[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const payload: unknown = JSON.parse(
      atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")),
    );
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("sub" in payload) ||
      typeof payload.sub !== "string" ||
      !/^\d+$/.test(payload.sub) ||
      !("exp" in payload) ||
      typeof payload.exp !== "number" ||
      payload.exp * 1000 <= Date.now()
    )
      return null;
    return payload.sub;
  } catch {
    return null;
  }
};

export const getSubscriptionConfirmationSnapshot = (): string => {
  const scope = getSubscriptionOrganizationScope();
  if (!scope) return "";
  try {
    return localStorage.getItem(keyFor(scope)) ?? "";
  } catch {
    return CONFIRMATION_STORAGE_UNAVAILABLE;
  }
};

export const parseSubscriptionConfirmation = (
  raw: string,
): SubscriptionConfirmation | null => {
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !value ||
      typeof value !== "object" ||
      !("id" in value) ||
      typeof value.id !== "string" ||
      !("action" in value) ||
      (value.action !== "start" && value.action !== "cancel") ||
      !("phase" in value) ||
      (value.phase !== "pending" && value.phase !== "submitting") ||
      (value.action === "start" &&
        (!("plan" in value) ||
          (value.plan !== "MONTHLY" && value.plan !== "YEARLY")))
    )
      return null;
    return value as SubscriptionConfirmation;
  } catch {
    return null;
  }
};

export const subscribeToSubscriptionConfirmation = (listener: () => void) => {
  const target = window;
  target.addEventListener(CHANGE_EVENT, listener);
  target.addEventListener("storage", listener);
  target.addEventListener("focus", listener);
  target.addEventListener("pageshow", listener);
  return () => {
    target.removeEventListener(CHANGE_EVENT, listener);
    target.removeEventListener("storage", listener);
    target.removeEventListener("focus", listener);
    target.removeEventListener("pageshow", listener);
  };
};

// Web Locks serializes same-organization reservations across browser tabs when
// available. The persisted marker also prevents resubmits after navigation/reload.
const withOrganizationLock = async <T>(
  scope: string,
  action: () => T,
): Promise<T> => {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(keyFor(scope), action);
  }
  return action();
};

const reserve = async (
  action: SubscriptionAction,
  plan?: SubscriptionPlan,
): Promise<Reservation | null> => {
  const scope = getSubscriptionOrganizationScope();
  if (!scope) throw new Error("로그인 상태를 확인한 뒤 다시 시도해주세요.");
  return withOrganizationLock(scope, () => {
    if (getSubscriptionOrganizationScope() !== scope) {
      throw new Error("로그인 상태가 변경되었어요.");
    }
    // No durable lock means no charge/cancel request. Fail closed on storage errors.
    if (localStorage.getItem(keyFor(scope)) !== null) return null;
    const marker: SubscriptionConfirmation = {
      id: crypto.randomUUID(),
      action,
      phase: "submitting",
      ...(plan ? { plan } : {}),
    };
    localStorage.setItem(keyFor(scope), JSON.stringify(marker));
    notify();
    return { scope, marker };
  });
};

const finish = async (reservation: Reservation, pending: boolean) => {
  const { scope, marker } = reservation;
  await withOrganizationLock(scope, () => {
    const current = parseSubscriptionConfirmation(
      localStorage.getItem(keyFor(scope)) ?? "",
    );
    if (current?.id !== marker.id) return;
    if (pending) {
      localStorage.setItem(
        keyFor(scope),
        JSON.stringify({ ...marker, phase: "pending" }),
      );
    } else {
      localStorage.removeItem(keyFor(scope));
    }
    notify();
  });
};

export const isConfirmationPendingResponse = (
  status: number | undefined,
  data: unknown,
): boolean =>
  status === 202 ||
  (typeof data === "object" &&
    data !== null &&
    "code" in data &&
    data.code === 12407) ||
  (typeof data === "object" &&
    data !== null &&
    "status" in data &&
    data.status === "START_PENDING");

const responseFromError = (
  error: unknown,
): MutationResponse<unknown> | undefined => {
  if (!error || typeof error !== "object" || !("response" in error))
    return undefined;
  const response = error.response;
  if (
    !response ||
    typeof response !== "object" ||
    !("status" in response) ||
    typeof response.status !== "number"
  )
    return undefined;
  return {
    status: response.status,
    data: "data" in response ? response.data : undefined,
  };
};

export const runSubscriptionMutation = async <T>(
  action: SubscriptionAction,
  plan: SubscriptionPlan | undefined,
  request: () => Promise<MutationResponse<T>>,
): Promise<SubscriptionMutationResult<T>> => {
  const reservation = await reserve(action, plan);
  // Repeated click / stale tab: don't dispatch a second request.
  if (!reservation) return { outcome: "pending" };

  // A session switch between reservation and the API call must not submit
  // under a different organization.
  if (getSubscriptionOrganizationScope() !== reservation.scope) {
    await finish(reservation, false);
    throw new Error("로그인 상태가 변경되었어요.");
  }
  let response: MutationResponse<T>;
  try {
    response = await request();
  } catch (error) {
    const rejected = responseFromError(error);
    const status = rejected?.status;
    // A response with a definitive 4xx (e.g. 402/12400) is failure, not pending.
    // No response, timeout, or server error is ambiguous after a mutation.
    if (
      !isConfirmationPendingResponse(status, rejected?.data) &&
      status !== undefined &&
      status >= 400 &&
      status < 500 &&
      status !== 408
    ) {
      await finish(reservation, false);
      throw error;
    }
    try {
      await finish(reservation, true);
    } catch {
      // The pre-dispatch reservation remains; do not report failure here.
    }
    return { outcome: "pending" };
  }

  const data = response.data;
  const bodyStatus =
    typeof data === "object" && data !== null && "status" in data
      ? data.status
      : undefined;
  // Only contract-guaranteed terminal results can unlock the mutation. Unknown
  // 2xx bodies stay pending instead of announcing an unverified success.
  const completed =
    !isConfirmationPendingResponse(response.status, data) &&
    response.status === 200 &&
    (action === "start"
      ? bodyStatus === "ACTIVE" || bodyStatus === "PAYMENT_FAILED"
      : bodyStatus === "CANCELED");
  try {
    await finish(reservation, !completed);
  } catch {
    // Never report an unverified result as failure if persistence is unavailable.
    return { outcome: "pending" };
  }
  return completed ? { outcome: "completed", data } : { outcome: "pending" };
};

export const canConfirmStartedSubscription = (
  marker: SubscriptionConfirmation,
  membership: unknown,
): boolean => {
  // Cancellation is committed locally in the backend *before* PG confirmation;
  // memberships/current and history cannot establish cancellation completion.
  if (
    marker.action !== "start" ||
    marker.phase !== "pending" ||
    !membership ||
    typeof membership !== "object"
  )
    return false;
  return (
    "subscribed" in membership &&
    membership.subscribed === true &&
    "subscriptionPlan" in membership &&
    membership.subscriptionPlan === marker.plan &&
    "nextBillingAt" in membership &&
    typeof membership.nextBillingAt === "string" &&
    /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(membership.nextBillingAt)
  );
};

export const confirmStartedSubscriptionFromRead = async (
  scope: string,
  marker: SubscriptionConfirmation,
  membership: unknown,
): Promise<boolean> => {
  if (!canConfirmStartedSubscription(marker, membership)) return false;
  return withOrganizationLock(scope, () => {
    if (getSubscriptionOrganizationScope() !== scope) return false;
    const current = parseSubscriptionConfirmation(
      localStorage.getItem(keyFor(scope)) ?? "",
    );
    if (current?.id !== marker.id || current.phase !== "pending") return false;
    localStorage.removeItem(keyFor(scope));
    notify();
    return true;
  });
};
