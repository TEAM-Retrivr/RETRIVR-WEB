import { useNavigate, useSearchParams } from "react-router-dom";
import { LockerRequestPage } from "../../locker-rental/pages/LockerRequestPage";
import { isLockerId } from "../api/locker.api";
import {
  canUseLockerMockWrites,
  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
} from "../api/client";
import { isRentalFormInPlace } from "../model/locker.selection";
import { LockerFeedback } from "../components/LockerFeedback";
import { lockerErrorMessage } from "../model/locker.errors";
import {
  useCreateLockerRental,
  useLockerRentalForm,
  useLockerZones,
  useLockerLayout,
} from "../hooks/useLockerQueries";
import { mapLocker, mapLockerZone } from "../model/locker.mappers";
import { lockerRequestBody } from "../model/locker.request";
import {
  getSelectedLockerId,
  rentalHomePath,
  rentalSubmitPath,
} from "../routes";
import { useRentalPlace } from "../model/rental-place.context";
import { LockerRentalStatusRoute } from "./LockerRentalStatusRoute";

export const LockerRentalSubmitRoute = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { place, navigationState } = useRentalPlace();
  const publicId = params.get("publicId") ?? "";
  const lockerId = getSelectedLockerId(params);
  const canWrite = canUseLockerMockWrites();
  const form = useLockerRentalForm(publicId || !canWrite ? "" : lockerId);
  const zones = useLockerZones(publicId || !canWrite ? 0 : place.id);
  const formZoneId = form.data?.zone?.zoneId;
  const layout = useLockerLayout(
    formZoneId &&
      zones.data?.zones.some(
        (zone) => zone.zoneId.toLowerCase() === formZoneId.toLowerCase(),
      )
      ? formZoneId
      : "",
  );
  const createRental = useCreateLockerRental();
  const onBack = () =>
    navigate(rentalHomePath(params, "locker"), {
      replace: true,
      state: navigationState,
    });

  if (publicId)
    return <LockerRentalStatusRoute key={publicId} publicId={publicId} />;
  if (!canWrite)
    return (
      <LockerFeedback
        message={LOCKER_MOCK_WRITE_DISABLED_MESSAGE}
        onBack={onBack}
      />
    );
  if (!isLockerId(lockerId))
    return (
      <LockerFeedback
        message="목록에서 대여할 사물함을 선택해주세요."
        onBack={onBack}
      />
    );
  if (form.isPending)
    return (
      <LockerFeedback
        message="대여 신청 정보를 불러오고 있습니다."
        onBack={onBack}
      />
    );
  if (form.isError)
    return (
      <LockerFeedback
        message={lockerErrorMessage(
          form.error,
          "대여 신청 정보를 불러오지 못했습니다.",
        )}
        onBack={onBack}
        onRetry={() => void form.refetch()}
      />
    );
  if (zones.isPending)
    return (
      <LockerFeedback
        message="대여지의 사물함 구역을 확인하고 있습니다."
        onBack={onBack}
      />
    );
  if (zones.isError)
    return (
      <LockerFeedback
        message={lockerErrorMessage(
          zones.error,
          "사물함 구역 정보 확인에 실패했습니다.",
        )}
        onBack={onBack}
        onRetry={() => void zones.refetch()}
      />
    );
  const data = form.data;
  if (
    !formZoneId ||
    !zones.data.zones.some(
      (zone) => zone.zoneId.toLowerCase() === formZoneId.toLowerCase(),
    )
  )
    return (
      <LockerFeedback
        message="선택한 대여지의 사물함이 아닙니다."
        onBack={onBack}
      />
    );
  if (layout.isPending)
    return (
      <LockerFeedback
        message="선택한 사물함을 확인하고 있습니다."
        onBack={onBack}
      />
    );
  if (layout.isError)
    return (
      <LockerFeedback
        message={lockerErrorMessage(
          layout.error,
          "사물함 배치 정보를 확인하지 못했습니다.",
        )}
        onBack={onBack}
        onRetry={() => void layout.refetch()}
      />
    );
  if (
    !layout.data ||
    !isRentalFormInPlace(
      place.name,
      params.get("zone") ?? undefined,
      lockerId,
      zones.data.zones,
      data,
      layout.data,
    )
  )
    return (
      <LockerFeedback
        message="선택한 대여지·구역·사물함 정보가 일치하지 않습니다. 목록에서 다시 선택해주세요."
        onBack={onBack}
      />
    );
  return (
    <LockerRequestPage
      key={`${lockerId}:${data.policy.termsVersion}`}
      place={{
        name: data.organizationName,
        rentalDays: data.policy.rentalDays,
        guaranteedGoods: data.policy.collateral,
        startDate: data.startDate,
        dueDate: data.dueDate,
      }}
      selection={{
        zone: mapLockerZone(data.zone),
        locker: mapLocker(data.locker),
      }}
      fields={data.policy.borrowerFields}
      terms={data.policy.terms}
      termsVersion={data.policy.termsVersion}
      onBack={onBack}
      onSubmit={(request) =>
        createRental.mutateAsync({
          lockerId: request.lockerId,
          body: lockerRequestBody(request),
        })
      }
      onRequested={(result) => {
        const next = new URLSearchParams(params);
        next.set("publicId", result.publicId);
        next.set("zone", data.zone.zoneId);
        next.set("lockerId", data.locker.lockerId);
        next.delete("preview");
        next.delete("step");
        navigate(rentalSubmitPath(next), {
          replace: true,
          state: {
            ...navigationState,
            lockerRequest: {
              publicId: result.publicId,
              rentalId: result.rentalId,
              organizationId: place.id,
              zoneId: data.zone.zoneId,
              lockerId: data.locker.lockerId,
            },
          },
        });
      }}
    />
  );
};
