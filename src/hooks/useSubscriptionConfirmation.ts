import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { requestAdminMembership } from "../api/admin/admin.api";
import {
  confirmStartedSubscriptionFromRead,
  getSubscriptionConfirmationSnapshot,
  getSubscriptionOrganizationScope,
  parseSubscriptionConfirmation,
  subscribeToSubscriptionConfirmation,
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
  const marker = parseSubscriptionConfirmation(snapshot);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const refreshing = useRef(false);

  const refresh = useCallback(async () => {
    const current = parseSubscriptionConfirmation(
      getSubscriptionConfirmationSnapshot(),
    );
    const scope = getSubscriptionOrganizationScope();
    if (!current || !scope || refreshing.current) return;
    refreshing.current = true;
    setIsRefreshing(true);
    setRefreshFailed(false);
    try {
      // Fresh GET only: never repeat a charge/cancellation to query its status.
      const membership = await requestAdminMembership();
      if (getSubscriptionOrganizationScope() !== scope) return;
      const latest = parseSubscriptionConfirmation(
        getSubscriptionConfirmationSnapshot(),
      );
      if (latest?.id !== current.id) return;
      queryClient.setQueryData(["adminMembership"], membership);
      if (
        await confirmStartedSubscriptionFromRead(scope, current, membership)
      ) {
        void queryClient.invalidateQueries({
          queryKey: ["adminSubscriptionPreview"],
        });
        void queryClient.invalidateQueries({
          queryKey: ["adminMembershipHistory"],
        });
      }
    } catch {
      // An unavailable or ambiguous GET must keep the operation locked.
      setRefreshFailed(true);
    } finally {
      refreshing.current = false;
      setIsRefreshing(false);
    }
  }, [queryClient]);

  // Read-only polling can also recover a start after reload interrupted
  // dispatch; the store only confirms it with idle dispatch proof.
  // Cancellation has no terminal-evidence API, so don't poll indefinitely.
  useEffect(() => {
    const current = parseSubscriptionConfirmation(snapshot);
    if (current?.action !== "start") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, CHECK_INTERVAL);
    return () => window.clearInterval(timer);
  }, [snapshot, refresh]);

  return {
    isLocked: Boolean(snapshot),
    marker,
    isRefreshing,
    refreshFailed,
    refresh,
  };
};
