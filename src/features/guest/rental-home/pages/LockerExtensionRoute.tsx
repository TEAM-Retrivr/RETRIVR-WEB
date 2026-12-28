import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LockerExtensionPage } from "../../locker-rental/pages/LockerExtensionPage";
import { LockerRequestPendingPage } from "../../locker-rental/pages/LockerRequestPendingPage";
import { LockerFeedback } from "../components/LockerFeedback";
import { LockerManagerApprovalDialog } from "../components/LockerManagerApprovalDialog";
import { RentalPlaceProvider } from "../components/RentalPlaceProvider";
import { useRentalPlace } from "../model/rental-place.context";
import { lockerErrorMessage } from "../model/locker.errors";
import { isLockerId } from "../api/locker.api";
import {
  canUseLockerMockWrites,
  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
} from "../api/client";
import { EXTENSION_APPROVAL_UNAVAILABLE } from "../model/locker.extension";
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
    navigate(rentalHomePath(next, "locker"), {
      replace: true,
      state: navigationState,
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
  const { place } = useRentalPlace();
  const back = useBackToLockers();
  const query = useLockerExtensionStatus(publicId, extensionId, processed);
  const approval = useApproveLockerExtension(publicId, extensionId);
  const onHome = () => back(true);
  if (!publicId.trim() || !isLockerId(extensionId))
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
  return (
    <>
      <LockerRequestPendingPage
        extension
        status={status}
        onHome={onHome}
        onApprove={writesEnabled ? () => setOpen(true) : undefined}
        approvalUnavailableMessage={
          writesEnabled ? undefined : EXTENSION_APPROVAL_UNAVAILABLE
        }
      />
      {writesEnabled && open && status === "REQUESTED" && (
        <LockerManagerApprovalDialog
          onClose={() => {
            if (!approval.isPending) setOpen(false);
          }}
          onSubmit={async (input) => {
            if (!canUseLockerMockWrites())
              throw new Error(LOCKER_MOCK_WRITE_DISABLED_MESSAGE);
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
  return (
    <LockerExtensionPage
      key={`${lockerId}:${form.data.rentalId}:${form.data.previousDueDate}`}
      placeName={place.name}
      form={form.data}
      onBack={onBack}
      onSubmit={async (body) => {
        try {
          return await creation.mutateAsync({ lockerId, body });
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
          state: navigationState,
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
