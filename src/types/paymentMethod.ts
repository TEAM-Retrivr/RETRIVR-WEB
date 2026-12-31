import type { AdminPaymentMethodProvider } from "../api/admin/admin.type";

export type PaymentMethodProvider = AdminPaymentMethodProvider;

export type PaymentMethodRegisterOption = "kakao" | "card";

export type PaymentMethod = {
  id: string;
  name: string;
  maskedNumber?: string;
  provider: PaymentMethodProvider;
  isDefault: boolean;
  registeredAt?: string;
};

export const PAYMENT_PROVIDER_LABEL: Record<PaymentMethodProvider, string> = {
  KAKAOPAY: "카카오페이",
  TOSSPAY: "토스페이",
  KGINICIS: "카드",
};

export const REGISTER_OPTION_LABEL: Record<PaymentMethodRegisterOption, string> =
  {
    kakao: "카카오페이",
    card: "카드 등록",
  };

export const REGISTER_OPTION_PROVIDER: Record<
  PaymentMethodRegisterOption,
  PaymentMethodProvider
> = {
  kakao: "KAKAOPAY",
  card: "KGINICIS",
};

type PaymentMethodSource = {
  paymentMethodId: string;
  provider: PaymentMethodProvider | string;
  status?: string;
  isDefault: boolean;
  registeredAt?: string;
  maskedCardNumber?: string | null;
  cardIssuer?: string | null;
};

// PortOne provides issuer codes instead of names in its REST Card schema.
// SDK names: https://developers.portone.io/sdk/ko/v2-sdk/payment-request?v=v2
// Legacy codes: https://developers.portone.io/opi/ko/support/code-info/card-code
const CARD_ISSUER_LABELS = new Map<string, string>([
  ["KOREA_DEVELOPMENT_BANK", "KDB산업은행 카드"],
  ["KFCC", "새마을금고 카드"],
  ["SHINHYUP", "신협 카드"],
  ["EPOST", "우체국 카드"],
  ["SAVINGS_BANK_KOREA", "저축은행 카드"],
  ["KAKAO_BANK", "카카오뱅크 카드"],
  ["WOORI_CARD", "우리카드"],
  ["BC_CARD", "BC카드"],
  ["GWANGJU_CARD", "광주카드"],
  ["SAMSUNG_CARD", "삼성카드"],
  ["SHINHAN_CARD", "신한카드"],
  ["HYUNDAI_CARD", "현대카드"],
  ["LOTTE_CARD", "롯데카드"],
  ["SUHYUP_CARD", "수협카드"],
  ["CITI_CARD", "씨티카드"],
  ["NH_CARD", "NH농협카드"],
  ["JEONBUK_CARD", "전북카드"],
  ["JEJU_CARD", "제주카드"],
  ["HANA_CARD", "하나카드"],
  ["KOOKMIN_CARD", "국민카드"],
  ["K_BANK", "케이뱅크 카드"],
  ["TOSS_BANK", "토스뱅크 카드"],
  ["361", "BC카드"],
  ["381", "국민카드"],
  ["367", "현대카드"],
  ["365", "삼성카드"],
  ["368", "롯데카드"],
  ["371", "NH농협카드"],
  ["041", "우리카드"],
  ["374", "하나카드"],
  ["045", "새마을금고 카드"],
  ["373", "제주카드"],
  ["364", "광주카드"],
  ["366", "신한카드"],
  ["002", "KDB산업은행 카드"],
  ["369", "수협카드"],
  ["048", "신협 카드"],
  ["370", "씨티카드"],
  ["071", "우체국 카드"],
  ["089", "케이뱅크 카드"],
  ["372", "전북카드"],
  ["090", "카카오뱅크 카드"],
]);

const formatCardIssuer = (issuer: unknown): string => {
  if (typeof issuer !== "string") return "";
  const value = issuer.trim();
  return CARD_ISSUER_LABELS.get(value.toUpperCase()) ?? value;
};

// Swagger exposes maskedCardNumber. Never render an unexpected full PAN or
// shift visible leading/middle digits into the last-four position.
const maskPaymentCardNumber = (number: unknown): string | undefined => {
  if (typeof number !== "string") return undefined;
  const compact = number.trim().replace(/[\s-]/g, "");
  if (!/^[0-9*xX•●]{1,19}$/.test(compact)) return undefined;
  const normalized = compact.replace(/[xX•●]/g, "*");
  if (!/[0-9]/.test(normalized)) return undefined;

  const tail = normalized.slice(-4);
  if (/[0-9]/.test(tail)) return `*****${tail}`;

  // Some issuers provide only the leading digits and mask the entire tail.
  // Keep those digits on the left rather than suggesting they are the suffix.
  const prefix = normalized.slice(0, 4);
  return /[0-9]/.test(prefix) ? `${prefix}*****` : undefined;
};

export const toPaymentMethodView = (
  item: PaymentMethodSource,
): PaymentMethod => {
  const provider = item.provider as PaymentMethodProvider;
  const isCard = provider === "KGINICIS";
  const issuer = isCard ? formatCardIssuer(item.cardIssuer) : "";
  return {
    id: item.paymentMethodId,
    name: issuer || (PAYMENT_PROVIDER_LABEL[provider] ?? item.provider),
    maskedNumber: isCard
      ? maskPaymentCardNumber(item.maskedCardNumber)
      : undefined,
    provider,
    isDefault: item.isDefault,
    registeredAt: item.registeredAt,
  };
};

export const toActivePaymentMethods = (
  items?: PaymentMethodSource[],
): PaymentMethod[] =>
  (items ?? [])
    .filter((item) => item.status !== "DISABLED")
    .map(toPaymentMethodView);

export const getPrimaryPaymentMethodId = (methods: PaymentMethod[]) =>
  methods.find((method) => method.isDefault)?.id ?? methods[0]?.id ?? "";
