// 응답값이 잘못된 경우 인증 성공으로 간주하지 않는다.
export const positiveSeconds = (seconds: unknown): seconds is number =>
  typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds > 0;

export const remainingSeconds = (deadline: number, now: number): number =>
  Math.max(0, Math.ceil((deadline - now) / 1000));

export const formatResetTime = (seconds: number): string =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

export const isResetEmailValid = (email: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const isResetCodeValid = (code: string): boolean => /^\d{6}$/.test(code);

// 인증 완료 시 기존 번호를 읽기 전용으로 유지하고, 만료된 번호는 숨긴다.
export const getResetCodeInputState = (
  code: string,
  verified: boolean,
  codeTime: number,
  busy: boolean,
) => ({
  value: verified || codeTime > 0 ? code : "",
  disabled: verified || busy || codeTime === 0,
});

export const validResetVerification = (data: {
  tokenType?: unknown;
  token?: unknown;
  expiresInSeconds?: unknown;
}): data is {
  tokenType: "PASSWORD_RESET";
  token: string;
  expiresInSeconds: number;
} =>
  data.tokenType === "PASSWORD_RESET" &&
  typeof data.token === "string" &&
  data.token.trim().length > 0 &&
  positiveSeconds(data.expiresInSeconds);

export const isInvalidResetTokenCode = (code: unknown): boolean =>
  typeof code === "number" && [8000, 8001, 8002, 8003].includes(code);

export const resendCooldownSeconds = (detail: unknown): number => {
  const value =
    typeof detail === "string" && /^\d+$/.test(detail.trim())
      ? Number(detail)
      : detail;
  return positiveSeconds(value) ? value : 60;
};
