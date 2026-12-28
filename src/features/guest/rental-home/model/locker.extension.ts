import type { Locker } from "../../locker-rental/types";
import type { LockerBorrowerValues } from "../../locker-rental/components/LockerBorrowerFields";
import type { RentalVerificationCredentials } from "../../rent/submit/hooks/useRentalVerification";
import type { LockerBorrowerFieldResponse } from "../api/locker.types";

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
