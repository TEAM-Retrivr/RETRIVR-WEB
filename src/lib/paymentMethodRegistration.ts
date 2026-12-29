import type { AdminPaymentMethodCreateRequest } from "../api/admin/admin.type";
import type { PaymentMethodRegisterOption } from "../types/paymentMethod";

const REGISTRATION_STORAGE_KEY = "retrivr.portone.paymentMethodOption";
const REGISTRATION_TTL_MS = 30 * 60 * 1000;

export type PaymentMethodRegistration =
  | { option: "kakao" }
  | { option: "card"; phoneNumber: string };

export const toPortonePhoneNumber = (value: string) => {
  const digits = value.trim().replace(/[-\s]/g, "");
  if (!/^0[0-9]{9,10}$/.test(digits)) return "";
  return `${digits.slice(0, 3)}-${digits.slice(3, -4)}-${digits.slice(-4)}`;
};

export const getPaymentMethodRegistration = (
  option: PaymentMethodRegisterOption,
  phoneNumber = "",
): PaymentMethodRegistration | null => {
  if (option === "kakao") return { option };
  const normalizedPhoneNumber = toPortonePhoneNumber(phoneNumber);
  return normalizedPhoneNumber
    ? { option, phoneNumber: normalizedPhoneNumber }
    : null;
};

export const createPaymentMethodRequest = (
  registration: PaymentMethodRegistration,
  billingKey: string,
  isDefault: boolean,
): AdminPaymentMethodCreateRequest =>
  registration.option === "card"
    ? {
        provider: "KGINICIS",
        billingKey,
        isDefault,
        phoneNumber: registration.phoneNumber,
      }
    : { provider: "KAKAOPAY", billingKey, isDefault };

// Only the current tab needs the registration data for mobile PG redirects.
// Never put the phone number into the return URL or localStorage.
export const savePaymentMethodRegistration = (
  registration: PaymentMethodRegistration,
  organizationId: string,
  storage: Storage = sessionStorage,
  now = Date.now(),
) => {
  storage.setItem(
    REGISTRATION_STORAGE_KEY,
    JSON.stringify({
      registration,
      organizationId,
      expiresAt: now + REGISTRATION_TTL_MS,
    }),
  );
};

export const clearPaymentMethodRegistration = (
  storage: Storage = sessionStorage,
) => {
  storage.removeItem(REGISTRATION_STORAGE_KEY);
};

// Consume once on a redirect. Legacy Kakao callbacks remain compatible; old
// card callbacks missing the required contact number must restart safely.
export const takePaymentMethodRegistration = (
  organizationId: string,
  storage: Storage = sessionStorage,
  now = Date.now(),
): PaymentMethodRegistration | null => {
  const stored = storage.getItem(REGISTRATION_STORAGE_KEY);
  clearPaymentMethodRegistration(storage);
  if (!stored) return null;
  if (stored === "kakao") return { option: "kakao" };

  try {
    const data = JSON.parse(stored);
    if (
      !data ||
      data.organizationId !== organizationId ||
      typeof data.expiresAt !== "number" ||
      !Number.isFinite(data.expiresAt) ||
      data.expiresAt <= now ||
      data.expiresAt > now + REGISTRATION_TTL_MS
    ) {
      return null;
    }
    if (data.registration?.option === "kakao") return { option: "kakao" };
    if (
      data.registration?.option === "card" &&
      typeof data.registration.phoneNumber === "string"
    ) {
      return getPaymentMethodRegistration(
        "card",
        data.registration.phoneNumber,
      );
    }
  } catch {
    // A missing or malformed redirect context is not a valid registration.
  }
  return null;
};
