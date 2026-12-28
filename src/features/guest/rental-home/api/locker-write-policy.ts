// This client speaks the documented development MOCK APIs. Never collect
// borrower/admin credentials or send mutating requests to a deployed backend.
export const LOCKER_MOCK_WRITE_DISABLED_MESSAGE =
  "사물함 신청·승인은 현재 안전한 로컬 모의 환경에서만 제공됩니다.";

export const isIsolatedLockerMockDestination = (
  enabled: unknown,
  browserUrl: string,
  configuredApiUrl: unknown,
): boolean => {
  if (enabled !== "true" || typeof configuredApiUrl !== "string") return false;
  try {
    const page = new URL(browserUrl);
    const api = new URL(configuredApiUrl);
    const loopback = ["localhost", "127.0.0.1", "[::1]"];
    return (
      ["http:", "https:"].includes(page.protocol) &&
      loopback.includes(page.hostname) &&
      api.origin === page.origin &&
      api.pathname === "/" &&
      !api.username &&
      !api.password &&
      !api.search &&
      !api.hash
    );
  } catch {
    return false;
  }
};

export const isLockerReadMethod = (method?: string): boolean =>
  ["GET", "HEAD", "OPTIONS"].includes((method ?? "GET").toUpperCase());
