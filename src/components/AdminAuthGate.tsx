import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import {
  clearAdminSession,
  hasValidAdminSession,
  subscribeToAdminSession,
} from "../utils/adminSession";

const AdminAuthGate = () => {
  const location = useLocation();
  const queryClient = useQueryClient();
  const isAuthenticated = useSyncExternalStore(
    subscribeToAdminSession,
    hasValidAdminSession,
    () => false,
  );

  useEffect(() => {
    if (!isAuthenticated) {
      clearAdminSession();
      queryClient.clear();
    }
  }, [isAuthenticated, queryClient]);

  if (isAuthenticated) return <Outlet />;

  const nextPath = `${location.pathname}${location.search}`;
  return <Navigate to="/login" replace state={{ nextPath }} />;
};

export default AdminAuthGate;
