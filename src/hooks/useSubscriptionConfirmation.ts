import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { requestAdminMembership } from "../api/admin/admin.api";
import { useAdminMembership } from "./queries/useAdminQueries";
import {
  getServerPendingAction,
  getSubscriptionConfirmationSnapshot,
  getSubscriptionOrganizationScope,
  parseSubscriptionConfirmation,
  readConfirmationStatuses,
  reconcileSubscriptionFromRead,
  subscribeToSubscriptionConfirmation,
  type SubscriptionAction,
} from "../utils/subscriptionConfirmation";

const getServerSnapshot = () => "";
const CHECK_INTERVAL = 15_000;

export const useSubscriptionConfirmation = () => {
  const queryClient = useQueryClient();
  const snapshot = useSyncExternalStore(
    subscribeToSubscriptionConfirmation,
    getSubscriptionConfirmationSnapshot,
    getServerSnapshot,
  );
  const localMarker = parseSubscriptionConfirmation(snapshot);
  const membership = useAdminMembership();
  const serverAction = getServerPendingAction(membership.data);
  const serverStatuses = readConfirmationStatuses(membership.data);
  // Pending survives a fresh browser/device with no local marker. When a
  // server field is missing or the read fails, don't expose mutation controls.
  const marker =
    localMarker ??
    (serverAction
      ? { id: "server", phase: "pending" as const, action: serverAction }
      : null);
  const isLocked = Boolean(
    snapshot ||
    serverAction ||
    !serverStatuses ||
    membership.isError ||
    !membership.isFetchedAfterMount,
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [result, setResult] = useState<{
    scope: string;
    action: SubscriptionAction;
    status: "SUCCEEDED" | "FAILED";
  } | null>(null);
  const refreshing = useRef(false);
  const scope = getSubscriptionOrganizationScope();

  const refresh = useCallback(async () => {
    const current = parseSubscriptionConfirmation(
      getSubscriptionConfirmationSnapshot(),
    );
    const scope = getSubscriptionOrganizationScope();
    if (!scope || refreshing.current) return;
    refreshing.current = true;
    setIsRefreshing(true);
    setRefreshFailed(false);
    try {
      await queryClient.cancelQueries({ queryKey: ["adminMembership"] });
      const membership = await requestAdminMembership();
      if (getSubscriptionOrganizationScope() !== scope) return;
      const latest = parseSubscriptionConfirmation(
        getSubscriptionConfirmationSnapshot(),
      );
      queryClient.setQueryData(["adminMembership"], membership);
      if (current && latest?.id === current.id) {
        const status = await reconcileSubscriptionFromRead(
          scope,
          current,
          membership,
        );
        if (status) {
          setResult({ scope, action: current.action, status });
          void queryClient.invalidateQueries({
            queryKey: ["adminSubscriptionPreview"],
          });
          void queryClient.invalidateQueries({
            queryKey: ["adminMembershipHistory"],
          });
        }
      }
    } catch {
      setRefreshFailed(true);
    } finally {
      refreshing.current = false;
      setIsRefreshing(false);
    }
  }, [queryClient]);

  // Only fresh GETs may resolve local markers. Poll both operations, including
  // server-only pending state, while the page is visible. Never retry a mutation.
  useEffect(() => {
    if (!snapshot && !serverAction) return;
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, CHECK_INTERVAL);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [snapshot, serverAction, refresh]);

  const terminalResult =
    !isLocked &&
    result?.scope === scope &&
    serverStatuses?.[result.action] === result.status
      ? result
      : null;
  return {
    isLocked,
    marker,
    isRefreshing,
    refreshFailed: refreshFailed || membership.isError,
    refresh,
    terminalResult,
    // Distinguish "cancel accepted" from 202 with no matching request proof.
    unidentifiedCancellation:
      localMarker?.action === "cancel" &&
      !localMarker.observedPending &&
      serverStatuses?.cancel !== "PENDING" &&
      (serverStatuses?.cancel === null ||
        serverStatuses?.cancel === localMarker.baseline),
  };
};
