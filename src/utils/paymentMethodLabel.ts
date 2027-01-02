import type { PaymentMethod } from "../types/paymentMethod";

// Use the API's masked card number without reformatting it.
export const formatPaymentMethodDisplayLabel = (method: PaymentMethod) =>
  method.maskedNumber ? `${method.name} ${method.maskedNumber}` : method.name;

export const formatPaymentMethodRegisteredAt = (registeredAt?: string) => {
  if (!registeredAt) return null;
  const match = registeredAt.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/,
  );
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  return `등록일자: ${year}년 ${month}월 ${day}일 ${hour}:${minute}:${second}`;
};

export const formatPaymentMethodOptionLabel = (
  method: PaymentMethod,
  isPrimary: boolean,
) => {
  const body = formatPaymentMethodDisplayLabel(method);
  return isPrimary ? `${body} (대표)` : body;
};
