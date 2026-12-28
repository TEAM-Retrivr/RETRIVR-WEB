import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LockerRequestPendingPage } from "../../locker-rental/pages/LockerRequestPendingPage";
import { LockerManagerApprovalDialog } from "../components/LockerManagerApprovalDialog";
import { LockerFeedback } from "../components/LockerFeedback";
import { lockerErrorMessage } from "../model/locker.errors";
import {
  useApproveLockerRental,
  useLockerRentalStatus,
} from "../hooks/useLockerQueries";
import { rentalHomePath } from "../routes";
import {
  canUseLockerMockWrites,
  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
} from "../api/client";
import { matchesLockerRequestContext } from "../model/locker.selection";
import type { LockerRentalStatus } from "../api/locker.types";
import { useRentalPlace } from "../model/rental-place.context";

export const LockerRentalStatusRoute = ({ publicId }: { publicId: string }) => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { place, navigationState } = useRentalPlace();
  const [open, setOpen] = useState(false);
  const [processed, setProcessed] = useState<LockerRentalStatus | null>(null);
  const approval = useApproveLockerRental(publicId);
  const status = useLockerRentalStatus(publicId, processed !== null);
  const onHome = () => {
    const next = new URLSearchParams(params);
    next.delete("publicId");
    next.delete("lockerId");
    const nextState = { ...navigationState };
    delete nextState.lockerRequest;
    navigate(rentalHomePath(next, "locker"), {
      replace: true,
      state: nextState,
    });
  };
  if (status.isPending)
    return (
      <LockerFeedback
        message="대여 요청 상태를 확인하고 있습니다."
        onBack={onHome}
      />
    );
  if (status.isError && !processed)
    return (
      <LockerFeedback
        message={lockerErrorMessage(
          status.error,
          "대여 요청 상태를 불러오지 못했습니다.",
        )}
        onBack={onHome}
        onRetry={() => void status.refetch()}
      />
    );
  const current = processed ?? status.data?.status ?? "REQUESTED";
  const canWrite = canUseLockerMockWrites();
  const sameRequest =
    status.data &&
    matchesLockerRequestContext(navigationState.lockerRequest, {
      publicId,
      rentalId: status.data.rentalId,
      organizationId: place.id,
      zoneId: params.get("zone") ?? "",
      lockerId: params.get("lockerId") ?? "",
    });
  const canApprove = canWrite && Boolean(sameRequest);
  const approvalDisabledReason = !canWrite
    ? LOCKER_MOCK_WRITE_DISABLED_MESSAGE
    : !sameRequest
      ? "현장 승인은 이 화면에서 직접 신청한 대여 요청만 이용할 수 있습니다."
      : undefined;
  return (
    <>
      <LockerRequestPendingPage
        status={current}
        onHome={onHome}
        onApprove={canApprove ? () => setOpen(true) : undefined}
        approvalUnavailableMessage={approvalDisabledReason}
      />
      {open && canApprove && current === "REQUESTED" && (
        <LockerManagerApprovalDialog
          onClose={() => {
            if (!approval.isPending) setOpen(false);
          }}
          onSubmit={async (input) => {
            if (!canUseLockerMockWrites() || !sameRequest)
              throw new Error(
                approvalDisabledReason ?? "승인할 대여 요청을 확인해주세요.",
              );
            const organizationId = place.id;
            try {
              const result = await approval.mutateAsync({
                ...input,
                organizationId,
              });
              setProcessed(result.status);
              setOpen(false);
            } finally {
              // 완료/실패 후 로그인 입력값을 mutation observer/cache에 남기지 않는다.
              approval.reset();
            }
          }}
        />
      )}
    </>
  );
};
