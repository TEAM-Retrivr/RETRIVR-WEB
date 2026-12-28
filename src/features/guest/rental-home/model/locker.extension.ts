import type { Locker } from "../../locker-rental/types";
import type { LockerBorrowerValues } from "../../locker-rental/components/LockerBorrowerFields";
import type { RentalVerificationCredentials } from "../../rent/submit/hooks/useRentalVerification";
import type { LockerBorrowerFieldResponse } from "../api/locker.types";

export const EXTENSION_CREATE_UNAVAILABLE =
  "연장 대상과 기간 확인 API 지원이 필요합니다. 현재 연장 신청은 로컬 모의 환경에서만 가능합니다.";
export const EXTENSION_APPROVAL_UNAVAILABLE =
  "정확한 연장 요청 지정 API 지원이 필요합니다. 현재 현장 승인은 로컬 모의 환경에서만 가능합니다.";

export type LockerExtensionContext = {
  publicId: string;
  extensionId: string;
  organizationId: number;
  zoneId: string;
  lockerId: string;
  previousDueDate: string;
  newDueDate: string;
};

// Even in a local fixture, only a request created from the current form can be
// approved. URLs copied into a different tab may still check read-only status.
export const matchesExtensionContext = (
  actual: unknown,
  expected: LockerExtensionContext,
) => {
  if (!actual || typeof actual !== "object") return false;
  const context = actual as Partial<LockerExtensionContext>;
  return (
    context.publicId === expected.publicId &&
    context.extensionId === expected.extensionId &&
    context.organizationId === expected.organizationId &&
    context.zoneId === expected.zoneId &&
    context.lockerId === expected.lockerId &&
    context.previousDueDate === expected.previousDueDate &&
    context.newDueDate === expected.newDueDate
  );
};

export type LockerAction = "rent" | "extend";
export const lockerAction = (locker: Locker): LockerAction | null =>
  locker.status === "available"
    ? "rent"
    : locker.status === "rented" && locker.extensionAvailable === true
      ? "extend"
      : null;

export const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

// Interpret dates as calendar dates rather than shifting in the browser timezone.
export const formatExtensionDate = (value: string) => {
  if (!validDate(value)) return "날짜 확인 필요";
  const date = new Date(`${value}T00:00:00Z`);
  const day = "일월화수목금토"[date.getUTCDay()];
  return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일(${day})`;
};

export const canSubmitExtension = (
  values: LockerBorrowerValues,
  fields: LockerBorrowerFieldResponse[],
  credentials: RentalVerificationCredentials | null,
) =>
  Boolean(
    credentials &&
    "phone" in credentials &&
    /^\d{10,11}$/.test(credentials.phone.replace(/\D/g, "")) &&
    credentials.rawToken.trim() &&
    credentials.tokenId.trim() &&
    values.name.trim() &&
    values.name.trim().length <= 255 &&
    values.requestNote.length <= 30 &&
    fields.every(
      ({ fieldKey, required }) =>
        !required || Boolean(values.additionalInfo[fieldKey]?.trim()),
    ),
  );

export const extensionRequestBody = (
  values: LockerBorrowerValues,
  fields: LockerBorrowerFieldResponse[],
  credentials: Extract<RentalVerificationCredentials, { phone: string }>,
) => ({
  borrower: {
    name: values.name.trim(),
    phone: credentials.phone.replace(/\D/g, ""),
    additionalInfo: Object.fromEntries(
      fields
        .map(({ fieldKey }) => [
          fieldKey,
          values.additionalInfo[fieldKey]?.trim() ?? "",
        ])
        .filter(([, value]) => value),
    ),
    requestNote: values.requestNote.trim() || undefined,
    phoneVerificationToken: credentials.rawToken,
  },
});
