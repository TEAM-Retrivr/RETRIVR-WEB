// The API may return 202 after accepting a charge/cancellation. The response is
// neither success nor failure; keep the operation locked until safely confirmed.
export type SubscriptionAction = "start" | "cancel";
export type SubscriptionPlan = "MONTHLY" | "YEARLY";
export type ConfirmationStatus = "PENDING" | "SUCCEEDED" | "FAILED";
type TerminalStatus = Exclude<ConfirmationStatus, "PENDING">;
type ConfirmationStatuses = {
  start: ConfirmationStatus | null;
  cancel: ConfirmationStatus | null;
};

const validStatus = (value: unknown): value is ConfirmationStatus | null =>
  value === null ||
  value === "PENDING" ||
  value === "SUCCEEDED" ||
  value === "FAILED";

// An omitted field (mixed rollout) is not an explicit null or a terminal result.
export const readConfirmationStatuses = (
  membership: unknown,
): ConfirmationStatuses | null => {
  if (
    !membership ||
    typeof membership !== "object" ||
    !("paymentConfirmationStatus" in membership) ||
    !("cancellationStatus" in membership) ||
    !validStatus(membership.paymentConfirmationStatus) ||
    !validStatus(membership.cancellationStatus)
  )
    return null;
  return {
    start: membership.paymentConfirmationStatus,
    cancel: membership.cancellationStatus,
  };
};

export const getServerPendingAction = (
  membership: unknown,
): SubscriptionAction | null => {
  const status = readConfirmationStatuses(membership);
  return status?.cancel === "PENDING"
    ? "cancel"
    : status?.start === "PENDING"
      ? "start"
      : null;
};

export type SubscriptionConfirmation = {
  id: string;
  action: SubscriptionAction;
  phase: "submitting" | "pending";
  plan?: SubscriptionPlan;
  baseline?: TerminalStatus | null;
  observedPending?: boolean;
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
const dispatchKeyFor = (scope: string) => keyFor(scope) + ":dispatch";
const activeDispatches = new Set<string>();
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
      ("baseline" in value &&
        value.baseline !== null &&
        value.baseline !== "SUCCEEDED" &&
        value.baseline !== "FAILED") ||
      ("observedPending" in value &&
        typeof value.observedPending !== "boolean") ||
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
  scope: string,
  action: SubscriptionAction,
  plan: SubscriptionPlan | undefined,
  baseline: TerminalStatus | null,
): Promise<Reservation | null> => {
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
      baseline,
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

// Only documented, pre-mutation rejections or a confirmed payment failure
// are definitive. Generic 400/404/409 can also surface during reconciliation.
const isDefinitiveFailure = (
  action: SubscriptionAction,
  status: number | undefined,
  data: unknown,
): boolean => {
  if (!data || typeof data !== "object" || !("code" in data)) return false;
  const code = data.code;
  return (
    (status === 402 && code === 12400) ||
    (action === "start" &&
      status === 400 &&
      (code === 2002 || code === 12406)) ||
    (status === 401 && code === 2003) ||
    (status === 403 &&
      (code === 2005 ||
        code === 3005 ||
        code === 12300 ||
        code === 6001 ||
        code === 6004)) ||
    (status === 404 &&
      (code === 3004 || (action === "cancel" && code === 12303)))
  );
};

const executeSubscriptionMutation = async <T>(
  scope: string,
  action: SubscriptionAction,
  plan: SubscriptionPlan | undefined,
  request: () => Promise<MutationResponse<T>>,
  readMembership: () => Promise<unknown>,
): Promise<SubscriptionMutationResult<T>> => {
  if (localStorage.getItem(keyFor(scope)) !== null)
    return { outcome: "pending" };
  // A fresh read under the dispatch lock prevents a new tab from submitting
  // while the server already has an unresolved operation. No read, no mutation.
  const statuses = readConfirmationStatuses(await readMembership());
  if (getSubscriptionOrganizationScope() !== scope)
    throw new Error("로그인 상태가 변경되었어요.");
  if (!statuses)
    throw new Error(
      "구독 확인 상태를 조회할 수 없습니다. 잠시 후 다시 확인해주세요.",
    );
  if (statuses.start === "PENDING" || statuses.cancel === "PENDING")
    return { outcome: "pending" };
  const baseline = statuses[action] as TerminalStatus | null;
  const reservation = await reserve(scope, action, plan, baseline);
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
    if (
      !isConfirmationPendingResponse(status, rejected?.data) &&
      isDefinitiveFailure(action, status, rejected?.data)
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

export const runSubscriptionMutation = async <T>(
  action: SubscriptionAction,
  plan: SubscriptionPlan | undefined,
  request: () => Promise<MutationResponse<T>>,
  readMembership: () => Promise<unknown>,
): Promise<SubscriptionMutationResult<T>> => {
  const scope = getSubscriptionOrganizationScope();
  if (!scope) throw new Error("로그인 상태를 확인한 뒤 다시 시도해주세요.");
  if (activeDispatches.has(scope)) return { outcome: "pending" };
  activeDispatches.add(scope);
  try {
    const dispatch = () =>
      executeSubscriptionMutation(scope, action, plan, request, readMembership);
    // Never wait/queue a second operation while the first is in flight.
    // Hold a distinct lock through the entire HTTP request and persistence.
    if (typeof navigator !== "undefined" && navigator.locks) {
      return await navigator.locks.request(
        dispatchKeyFor(scope),
        {
          ifAvailable: true,
        },
        async (lock) => (lock ? dispatch() : { outcome: "pending" }),
      );
    }
    return await dispatch();
  } finally {
    activeDispatches.delete(scope);
  }
};

// 202 can mean "not accepted yet" (another operation is pending) or
// "accepted and awaiting PG". The GET reports latest status, not an attempt ID.
// Only newly observed evidence for this action can resolve a local marker.
export const reconcileSubscriptionFromRead = async (
  scope: string,
  marker: SubscriptionConfirmation,
  membership: unknown,
): Promise<TerminalStatus | null> => {
  const statuses = readConfirmationStatuses(membership);
  if (!statuses) return null;
  const status = statuses[marker.action];
  const reconcile = () =>
    withOrganizationLock(scope, () => {
      if (getSubscriptionOrganizationScope() !== scope) return null;
      const current = parseSubscriptionConfirmation(
        localStorage.getItem(keyFor(scope)) ?? "",
      );
      if (
        current?.id !== marker.id ||
        current.action !== marker.action ||
        current.plan !== marker.plan ||
        current.phase !== marker.phase
      )
        return null;
      if (status === "PENDING") {
        if (!current.observedPending) {
          localStorage.setItem(
            keyFor(scope),
            JSON.stringify({ ...current, observedPending: true }),
          );
          notify();
        }
        return null;
      }
      if (status === null) {
        // A restart can clear a previous action. Do not carry its pending
        // evidence across an explicit reset to some future latest result.
        if (current.observedPending) {
          const cleared = {
            ...current,
            observedPending: false,
            baseline: undefined,
          };
          localStorage.setItem(keyFor(scope), JSON.stringify(cleared));
          notify();
        }
        return null;
      }
      // A pre-existing terminal value (even if it later changes) may belong to an
      // earlier operation. Require observed pending unless the fresh preflight
      // explicitly showed no prior result. Missing baseline is legacy/unknown.
      if (!current.observedPending && current.baseline !== null) return null;
      // These fields only describe the latest organization action, not an individual request.
      // Do not infer success from pass dates, subscribed, or the opposite action.
      if (
        statuses[marker.action === "start" ? "cancel" : "start"] === "PENDING"
      )
        return null;
      localStorage.removeItem(keyFor(scope));
      notify();
      return status;
    });
  if (activeDispatches.has(scope)) return null;
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(
      dispatchKeyFor(scope),
      { ifAvailable: true },
      async (lock) => (lock ? reconcile() : null),
    );
  }
  return marker.phase === "pending" ? reconcile() : null;
};
