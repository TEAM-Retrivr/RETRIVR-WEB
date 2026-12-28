import type {
  LockerLayoutResponse,
  LockerRentalFormResponse,
  LockerZoneResponse,
} from "../api/locker.types";

const sameId = (a: string | undefined, b: string | undefined) =>
  Boolean(a && b && a.toLowerCase() === b.toLowerCase());

export const isRentalFormInPlace = (
  placeName: string,
  expectedZoneId: string | undefined,
  expectedLockerId: string,
  zones: LockerZoneResponse[],
  form: LockerRentalFormResponse,
  layout: LockerLayoutResponse,
) =>
  form.organizationName?.trim().normalize("NFC") ===
    placeName.trim().normalize("NFC") &&
  (!expectedZoneId || sameId(expectedZoneId, form.zone.zoneId)) &&
  zones.some((zone) => sameId(zone.zoneId, form.zone.zoneId)) &&
  sameId(form.zone.zoneId, layout.zone.zoneId) &&
  sameId(expectedLockerId, form.locker.lockerId) &&
  layout.lockers.some(
    (locker) => sameId(expectedLockerId, locker.lockerId) && !locker.parentId,
  ) &&
  !form.locker.parentId;

export type LockerRequestContext = {
  publicId: string;
  rentalId: string;
  organizationId: number;
  zoneId: string;
  lockerId: string;
};

export const matchesLockerRequestContext = (
  actual: unknown,
  expected: LockerRequestContext,
): boolean => {
  if (!actual || typeof actual !== "object") return false;
  const value = actual as Partial<LockerRequestContext>;
  return (
    value.publicId === expected.publicId &&
    value.rentalId === expected.rentalId &&
    value.organizationId === expected.organizationId &&
    value.zoneId === expected.zoneId &&
    value.lockerId === expected.lockerId
  );
};
