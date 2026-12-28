import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  completeLockerExtensionApproval,
  createLockerExtension,
  getLockerExtensionForm,
  getLockerExtensionStatus,
  type LockerExtensionCreateRequest,
  type LockerExtensionResponse,
} from "../api/extension.api";
import type { LockerManagerApproval } from "../api/approval.api";
import { isLockerId, isLockerPublicId } from "../api/locker.api";
import { lockerKeys } from "./useLockerQueries";

const extensionKeys = {
  form: (lockerId: string) =>
    [...lockerKeys.all, "extension-form", lockerId] as const,
  status: (publicId: string, extensionId: string) =>
    [...lockerKeys.all, "extension-status", publicId, extensionId] as const,
};

export const useLockerExtensionForm = (lockerId: string, enabled: boolean) =>
  useQuery({
    queryKey: extensionKeys.form(lockerId),
    queryFn: ({ signal }) => getLockerExtensionForm(lockerId, signal),
    enabled: enabled && isLockerId(lockerId),
    retry: false,
  });

export const useLockerExtensionStatus = (
  publicId: string,
  extensionId: string,
  processed = false,
) =>
  useQuery({
    queryKey: extensionKeys.status(publicId, extensionId),
    queryFn: ({ signal }) =>
      getLockerExtensionStatus(publicId, extensionId, signal),
    enabled:
      isLockerPublicId(publicId) && isLockerId(extensionId) && !processed,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "REQUESTED" ? 10_000 : false,
  });

export const useCreateLockerExtension = () => {
  const client = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: ({
      lockerId,
      body,
    }: {
      lockerId: string;
      body: LockerExtensionCreateRequest;
    }) => createLockerExtension(lockerId, body),
    onSuccess: (data) => {
      client.setQueryData(
        extensionKeys.status(data.rentalPublicId, data.extensionId),
        data,
      );
      void client.invalidateQueries({
        queryKey: [...lockerKeys.all, "layout"],
      });
    },
  });
};

export const useApproveLockerExtension = (
  publicId: string,
  extensionId: string,
) => {
  const client = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (body: LockerManagerApproval) =>
      completeLockerExtensionApproval(publicId, extensionId, body),
    onSuccess: async () => {
      await client.cancelQueries({
        queryKey: extensionKeys.status(publicId, extensionId),
      });
      client.setQueryData<LockerExtensionResponse>(
        extensionKeys.status(publicId, extensionId),
        (data) => (data ? { ...data, status: "APPROVED" } : undefined),
      );
      void client.invalidateQueries({
        queryKey: [...lockerKeys.all, "layout"],
      });
    },
  });
};
