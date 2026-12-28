import {
  canUseLockerMockWrites,
  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
  rentalHomeClient,
} from "./client";
import { isLockerId, isLockerPublicId } from "./locker.api";
import type {
  LockerActionResponse,
  LockerApprovalRequest,
  LockerBorrowerFieldResponse,
  LockerRentalCreateRequest,
} from "./locker.types";
import { validDate } from "../model/locker.extension";
import {
  getLockerApprovalBody,
  type LockerManagerApproval,
} from "./approval.api";

// Types follow the documented MOCK / 2.1 사물함 대여자 contract.
export type LockerExtensionForm = {
  rentalId: string;
  lockerId: string;
  zoneName: string;
  lockerLabel: string;
  startDate: string;
  previousDueDate: string;
  newDueDate: string;
  extensionCount: number;
  maxExtensionCount: number;
  borrowerFields: LockerBorrowerFieldResponse[];
};
export type LockerExtensionCreateRequest = Pick<
  LockerRentalCreateRequest,
  "borrower"
>;
export type LockerExtensionStatus = "REQUESTED" | "APPROVED" | "REJECTED";
export type LockerExtensionResponse = {
  extensionId: string;
  rentalPublicId: string;
  status: LockerExtensionStatus;
  requestedAt: string;
  previousDueDate: string;
  newDueDate: string;
};

const idPath = (lockerId: string) => {
  if (!isLockerId(lockerId))
    throw new Error("사물함 식별자가 올바르지 않습니다.");
  return encodeURIComponent(lockerId);
};
const extensionPath = (publicId: string, extensionId: string) => {
  if (!isLockerPublicId(publicId) || !isLockerId(extensionId))
    throw new Error("연장 요청 식별자가 올바르지 않습니다.");
  return `/api/public/v1/locker-rentals/${encodeURIComponent(publicId)}/extensions/latest`;
};
const validFields = (
  fields: unknown,
): fields is LockerBorrowerFieldResponse[] =>
  Array.isArray(fields) &&
  fields.every(
    (field) =>
      field &&
      typeof field.fieldKey === "string" &&
      Boolean(field.fieldKey.trim()) &&
      typeof field.label === "string" &&
      typeof field.required === "boolean" &&
      Number.isSafeInteger(field.sortOrder),
  ) &&
  new Set(fields.map((field) => field.fieldKey)).size === fields.length;

export const isEligibleExtensionForm = (form: LockerExtensionForm) =>
  !!form &&
  isLockerId(form.rentalId) &&
  typeof form.zoneName === "string" &&
  !!form.zoneName.trim() &&
  typeof form.lockerLabel === "string" &&
  !!form.lockerLabel.trim() &&
  validDate(form.startDate) &&
  validDate(form.previousDueDate) &&
  validDate(form.newDueDate) &&
  form.startDate <= form.previousDueDate &&
  form.previousDueDate < form.newDueDate &&
  Number.isSafeInteger(form.extensionCount) &&
  form.extensionCount >= 0 &&
  Number.isSafeInteger(form.maxExtensionCount) &&
  form.extensionCount < form.maxExtensionCount &&
  validFields(form.borrowerFields);

const validExtensionResponse = (data: LockerExtensionResponse) =>
  !!data &&
  isLockerId(data.extensionId) &&
  isLockerPublicId(data.rentalPublicId) &&
  ["REQUESTED", "APPROVED", "REJECTED"].includes(data.status) &&
  validDate(data.previousDueDate) &&
  validDate(data.newDueDate) &&
  data.previousDueDate < data.newDueDate;

export const getLockerExtensionForm = async (
  lockerId: string,
  signal?: AbortSignal,
) => {
  const { data } = await rentalHomeClient.get<LockerExtensionForm>(
    `/api/public/v1/lockers/${idPath(lockerId)}/extension-form`,
    { signal },
  );
  if (!data || data.lockerId?.toLowerCase() !== lockerId.toLowerCase())
    throw new Error("선택한 사물함과 연장 정보가 일치하지 않습니다.");
  if (!isEligibleExtensionForm(data))
    throw new Error(
      "연장할 수 없는 사물함이거나 연장 신청 정보를 확인할 수 없습니다.",
    );
  return data;
};

// The publicly documented MOCK create endpoint identifies only the locker,
// not the rentalId or terms shown by extension-form. Approval identifies only
// the latest request, not the extensionId. A preceding GET cannot prevent a
// concurrent change before the POST. Keep writes strictly in the shared opt-in
// local mock environment until the backend provides an atomic identity contract.
const assertExtensionMockWrites = () => {
  if (!canUseLockerMockWrites())
    throw new Error(LOCKER_MOCK_WRITE_DISABLED_MESSAGE);
};

export const createLockerExtension = async (
  lockerId: string,
  body: LockerExtensionCreateRequest,
) => {
  assertExtensionMockWrites();
  const { data } = await rentalHomeClient.post<LockerExtensionResponse>(
    `/api/public/v1/lockers/${idPath(lockerId)}/extensions`,
    body,
  );
  if (!validExtensionResponse(data))
    throw new Error(
      "연장 요청 결과를 확인할 수 없습니다. 다시 신청하기 전에 관리자에게 문의해주세요.",
    );
  return data;
};

export const getLockerExtensionStatus = async (
  publicId: string,
  extensionId: string,
  signal?: AbortSignal,
) => {
  const { data } = await rentalHomeClient.get<LockerExtensionResponse>(
    extensionPath(publicId, extensionId),
    { signal },
  );
  if (
    !validExtensionResponse(data) ||
    data.rentalPublicId !== publicId ||
    data.extensionId.toLowerCase() !== extensionId.toLowerCase()
  )
    throw new Error("최신 연장 요청이 현재 요청과 일치하지 않습니다.");
  return data;
};

export const approveLockerExtension = async (
  publicId: string,
  extensionId: string,
  body: LockerApprovalRequest,
) => {
  assertExtensionMockWrites();
  const { data } = await rentalHomeClient.post<LockerActionResponse>(
    `${extensionPath(publicId, extensionId)}/approve`,
    body,
  );
  if (
    data?.status !== "APPROVED" ||
    data.id?.toLowerCase() !== extensionId.toLowerCase()
  )
    throw new Error("연장 승인 결과를 확인할 수 없습니다.");
  return data;
};

export const completeLockerExtensionApproval = async (
  publicId: string,
  extensionId: string,
  input: LockerManagerApproval,
) => {
  assertExtensionMockWrites();
  extensionPath(publicId, extensionId);
  const body = await getLockerApprovalBody(input);
  // Recheck the selected extension in local mock QA only. Production needs
  // a server-side conditional operation; a GET followed by POST is not atomic.
  const status = await getLockerExtensionStatus(publicId, extensionId);
  if (status.status !== "REQUESTED")
    throw new Error("이미 처리된 연장 요청입니다.");
  return approveLockerExtension(publicId, extensionId, body);
};
