import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LockerExtensionPage } from "../../locker-rental/pages/LockerExtensionPage";
import { LockerRequestPendingPage } from "../../locker-rental/pages/LockerRequestPendingPage";
import { LockerFeedback } from "../components/LockerFeedback";
import { LockerManagerApprovalDialog } from "../components/LockerManagerApprovalDialog";
import { RentalPlaceProvider } from "../components/RentalPlaceProvider";
import { useRentalPlace } from "../model/rental-place.context";
import { lockerErrorMessage } from "../model/locker.errors";
import { isLockerId, isLockerPublicId } from "../api/locker.api";
import {
  canUseLockerMockWrites,
  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
} from "../api/client";
import {
  EXTENSION_APPROVAL_UNAVAILABLE,
  matchesExtensionContext,
} from "../model/locker.extension";
import {
  getRentalType,
  getSelectedLockerId,
  lockerExtensionPath,
  rentalHomePath,
} from "../routes";
import { useLockerLayout, useLockerZones } from "../hooks/useLockerQueries";
import {
  useApproveLockerExtension,
  useCreateLockerExtension,
  useLockerExtensionForm,
  useLockerExtensionStatus,
} from "../hooks/useLockerExtensionQueries";

const useBackToLockers = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { navigationState } = useRentalPlace();
  return (clearSelection = false) => {
    const next = new URLSearchParams(params);
    if (clearSelection) next.delete("lockerId");
    const nextState = { ...navigationState };
    delete nextState.lockerExtension;
    navigate(rentalHomePath(next, "locker"), {
      replace: true,
      state: nextState,
    });
  };
};

// The public ID and exact extension ID identify the requested extension across refreshes.
const LockerExtensionStatusRoute = ({
  publicId,
  extensionId,
}: {
  publicId: string;
  extensionId: string;
}) => {
  const [open, setOpen] = useState(false);
  const [processed, setProcessed] = useState(false);
  const { place, navigationState } = useRentalPlace();
  const [params] = useSearchParams();
  const back = useBackToLockers();
  const query = useLockerExtensionStatus(publicId, extensionId, processed);
  const approval = useApproveLockerExtension(publicId, extensionId);
  const onHome = () => back(true);
  if (!isLockerPublicId(publicId) || !isLockerId(extensionId))
    return (
      <LockerFeedback
        message="연장 요청 식별자가 올바르지 않습니다."
        onBack={onHome}
      />
    );
  if (query.isPending && !processed)
    return (
      <LockerFeedback
        message="연장 요청 상태를 확인하고 있습니다."
        onBack={onHome}
      />
    );
  if (query.isError && !processed)
    return (
      <LockerFeedback
        message={lockerErrorMessage(
          query.error,
          "연장 요청 상태를 불러오지 못했습니다.",
        )}
        onBack={onHome}
        onRetry={() => void query.refetch()}
      />
    );
  const status = processed ? "APPROVED" : (query.data?.status ?? "REQUESTED");
  const writesEnabled = canUseLockerMockWrites();
  const sameRequest = Boolean(
    query.data &&
    matchesExtensionContext(navigationState.lockerExtension, {
      publicId,
      extensionId,
      organizationId: place.id,
      zoneId: params.get("zone") ?? "",
      lockerId: params.get("lockerId") ?? "",
      previousDueDate: query.data.previousDueDate,
      newDueDate: query.data.newDueDate,
    }),
  );
  const canApprove = writesEnabled && sameRequest;
  const approvalUnavailableMessage = !writesEnabled
    ? EXTENSION_APPROVAL_UNAVAILABLE
    : !sameRequest
      ? "현장 승인은 이 화면에서 직접 신청한 연장 요청만 이용할 수 있습니다."
      : undefined;
  return (
    <>
      <LockerRequestPendingPage
        extension
        status={status}
        onHome={onHome}
        onApprove={canApprove ? () => setOpen(true) : undefined}
        approvalUnavailableMessage={approvalUnavailableMessage}
      />
      {canApprove && open && status === "REQUESTED" && (
        <LockerManagerApprovalDialog
          onClose={() => {
            if (!approval.isPending) setOpen(false);
          }}
          onSubmit={async (input) => {
            if (!canUseLockerMockWrites() || !sameRequest)
              throw new Error(
                approvalUnavailableMessage ??
                  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
              );
            try {
              await approval.mutateAsync({
                ...input,
                organizationId: place.id,
              });
              setProcessed(true);
              setOpen(false);
            } finally {
              approval.reset();
            }
          }}
        />
      )}
    </>
  );
};

const LockerExtensionFormRoute = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { place, navigationState } = useRentalPlace();
  const back = useBackToLockers();
  const onBack = () => back();
  const lockerId = getSelectedLockerId(params);
  const zoneId = params.get("zone") ?? "";
  const zones = useLockerZones(place.id);
  const zone = zones.data?.zones.find(
    (candidate) => candidate.zoneId === zoneId,
  );
  const layout = useLockerLayout(zone?.zoneId ?? "");
  const selected = layout.data?.lockers.find(
    (locker) =>
      locker.lockerId.toLowerCase() === lockerId.toLowerCase() &&
      !locker.parentId,
  );
  const eligible =
    selected?.status === "RENTED" && selected.extensionAvailable === true;
  const form = useLockerExtensionForm(lockerId, eligible);
  const creation = useCreateLockerExtension();
  if (!isLockerId(lockerId) || !isLockerId(zoneId))
    return (
      <LockerFeedback
        message="목록에서 연장할 사물함을 선택해주세요."
        onBack={onBack}
      />
    );
  if (zones.isPending || (zone && layout.isPending))
    return (
      <LockerFeedback
        message="사물함 연장 가능 여부를 확인하고 있습니다."
        onBack={onBack}
      />
    );
  if (zones.isError || layout.isError)
    return (
      <LockerFeedback
        message={lockerErrorMessage(
          zones.error ?? layout.error,
          "사물함 정보를 불러오지 못했습니다.",
        )}
        onBack={onBack}
        onRetry={() =>
          void (zones.isError ? zones.refetch() : layout.refetch())
        }
      />
    );
  if (!zone || !eligible)
    return (
      <LockerFeedback
        message="해당 사물함은 연장할 수 없습니다. 목록을 확인해주세요."
        onBack={onBack}
      />
    );
  if (form.isPending)
    return (
      <LockerFeedback
        message="사물함 연장 신청 정보를 불러오고 있습니다."
        onBack={onBack}
      />
    );
  if (form.isError)
    return (
      <LockerFeedback
        message={lockerErrorMessage(
          form.error,
          "연장 신청 정보를 불러오지 못했습니다.",
        )}
        onBack={onBack}
        onRetry={() => void form.refetch()}
      />
    );
  if (
    !form.data ||
    form.data.zoneName !== zone.name ||
    form.data.lockerLabel !== selected?.label
  )
    return (
      <LockerFeedback
        message="선택한 사물함과 연장 신청 정보가 일치하지 않습니다."
        onBack={onBack}
      />
    );
  const extensionForm = form.data;
  return (
    <LockerExtensionPage
      key={`${lockerId}:${extensionForm.rentalId}:${extensionForm.previousDueDate}`}
      placeName={place.name}
      form={extensionForm}
      onBack={onBack}
      onSubmit={async (body) => {
        try {
          const result = await creation.mutateAsync({ lockerId, body });
          if (
            result.previousDueDate !== extensionForm.previousDueDate ||
            result.newDueDate !== extensionForm.newDueDate
          )
            throw new Error(
              "연장 요청 기간이 확인한 내용과 일치하지 않습니다. 다시 신청하기 전 관리자에게 문의해주세요.",
            );
          return result;
        } finally {
          creation.reset();
        }
      }}
      onRequested={(data) => {
        const next = new URLSearchParams(params);
        next.set("publicId", data.rentalPublicId);
        next.set("extensionId", data.extensionId);
        navigate(lockerExtensionPath(next), {
          replace: true,
          state: {
            ...navigationState,
            lockerExtension: {
              publicId: data.rentalPublicId,
              extensionId: data.extensionId,
              organizationId: place.id,
              zoneId,
              lockerId,
              previousDueDate: data.previousDueDate,
              newDueDate: data.newDueDate,
            },
          },
        });
      }}
    />
  );
};

const LockerExtensionFlow = () => {
  const [params] = useSearchParams();
  const publicId = params.get("publicId") ?? "";
  const extensionId = params.get("extensionId") ?? "";
  return params.has("publicId") || params.has("extensionId") ? (
    <LockerExtensionStatusRoute
      key={`${publicId}:${extensionId}`}
      publicId={publicId}
      extensionId={extensionId}
    />
  ) : (
    <LockerExtensionFormRoute />
  );
};

export const LockerExtensionRoute = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  if (getRentalType(params) !== "locker") {
    return (
      <LockerFeedback
        message="목록에서 연장할 사물함을 선택해주세요."
        onBack={() => navigate("/renewal/place-search")}
      />
    );
  }
  return (
    <RentalPlaceProvider>
      <LockerExtensionFlow />
    </RentalPlaceProvider>
  );
};
