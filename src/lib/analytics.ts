export const ADMIN_TERMS_CONSENT_STORAGE_KEY = "adminTermsConsentGranted";
export const CLIENT_TERMS_CONSENT_STORAGE_KEY = "clientTermsConsentGranted";
export const ADMIN_GA_CONSENT_STORAGE_KEY = "adminGa4ConsentGranted";
// Do not treat the old value (set by accepting required terms) as analytics opt-in.
const CLIENT_GA_CONSENT_STORAGE_KEY = "retrivr.client.ga4OptIn.v1";

export type AnalyticsUserType = "admin" | "client";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const GA_SCRIPT_ID = "ga4-script";
const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_ID?.trim();
const clientSubmitPath = "/client-rental-information-submit";
const trackedRentalIds = new Set<number>();

const analyticsEnvironment = (hostname: string) => {
  if (hostname === "retrivr.kr" || hostname === "www.retrivr.kr")
    return "production";
  if (hostname === "retrivr-web.vercel.app") return "develop";
  if (["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return "local";
  return null;
};

const inMemoryAnalyticsConsent: Partial<Record<AnalyticsUserType, boolean>> =
  {};

const ADMIN_PATH_PREFIXES = [
  "/login",
  "/register",
  "/home",
  "/account",
  "/membership",
  "/profile",
  "/item-manage",
  "/item-register",
  "/item-edit",
  "/return-manage",
  "/return-check",
  "/rental-request",
];

const canUseGA = () =>
  typeof window !== "undefined" &&
  typeof document !== "undefined" &&
  Boolean(GA_MEASUREMENT_ID && /^G-[A-Z0-9]+$/.test(GA_MEASUREMENT_ID)) &&
  analyticsEnvironment(window.location.hostname) !== null;

const getConsentStorage = (userType: AnalyticsUserType) =>
  userType === "client" ? sessionStorage : localStorage;

const getTermsConsentStorageKey = (userType: AnalyticsUserType) =>
  userType === "client"
    ? CLIENT_TERMS_CONSENT_STORAGE_KEY
    : ADMIN_TERMS_CONSENT_STORAGE_KEY;

const getAnalyticsConsentStorageKey = (userType: AnalyticsUserType) =>
  userType === "client"
    ? CLIENT_GA_CONSENT_STORAGE_KEY
    : ADMIN_GA_CONSENT_STORAGE_KEY;

export const hasTermsConsent = (userType: AnalyticsUserType) => {
  if (typeof window === "undefined") return false;

  return (
    getConsentStorage(userType).getItem(getTermsConsentStorageKey(userType)) ===
    "true"
  );
};

export const setTermsConsent = (userType: AnalyticsUserType) => {
  getConsentStorage(userType).setItem(
    getTermsConsentStorageKey(userType),
    "true",
  );
};

export const hasAnalyticsConsent = (userType: AnalyticsUserType) => {
  if (typeof window === "undefined") return false;
  try {
    return (
      inMemoryAnalyticsConsent[userType] ??
      (getConsentStorage(userType).getItem(
        getAnalyticsConsentStorageKey(userType),
      ) === "true")
    );
  } catch {
    return inMemoryAnalyticsConsent[userType] ?? false;
  }
};

const storeAnalyticsConsent = (userType: AnalyticsUserType, allowed: boolean) => {
  inMemoryAnalyticsConsent[userType] = allowed;
  try {
    const storage = getConsentStorage(userType);
    const key = getAnalyticsConsentStorageKey(userType);
    if (allowed) storage.setItem(key, "true");
    else storage.removeItem(key);
  } catch {
    // If storage is blocked, honor the choice for the current document only.
  }
};

export const resolveAnalyticsUserType = (
  pathname: string,
): AnalyticsUserType | null => {
  if (pathname.startsWith("/client")) return "client";

  if (
    ADMIN_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return "admin";
  }

  return null;
};

const pageContext = (path: string) => {
  const pathname = path.split(/[?#]/)[0] || "/";
  const pagePath = pathname.replace(
    /^(\/(?:item-edit|return-check))\/[^/]+$/,
    "$1/:id",
  );
  let referrer = "";
  try {
    const url = new URL(document.referrer);
    if (url.protocol === "https:" || url.protocol === "http:")
      referrer = url.origin;
  } catch {
    // Direct visits have no referrer.
  }
  return {
    page_path: pagePath,
    page_location: window.location.origin + pagePath,
    page_referrer: referrer,
    page_title: "RETRIVR",
  };
};

const prepareGA4 = (pathname: string, allowed: boolean) => {
  if (!canUseGA()) return false;

  // An already-loaded tag must stop on unconsented routes/after withdrawal.
  window[`ga-disable-${GA_MEASUREMENT_ID}`] = !allowed;
  if (!allowed) return false;

  if (!document.getElementById(GA_SCRIPT_ID)) {
    window.dataLayer = window.dataLayer || [];
    window.gtag =
      window.gtag ||
      function gtag() {
        // gtag expects the command arguments object in dataLayer.
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer.push(arguments);
      };

    window.gtag("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    window.gtag("js", new Date());
    window.gtag("config", GA_MEASUREMENT_ID, {
      ...pageContext(pathname),
      send_page_view: false,
    });

    const script = document.createElement("script");
    script.id = GA_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    document.head.appendChild(script);
  }

  return typeof window.gtag === "function";
};

export const grantAdminAnalyticsConsent = () =>
  storeAnalyticsConsent("admin", true);

export const trackPageView = (pagePath: string) => {
  const pathname = pagePath.split(/[?#]/)[0] || "/";
  const userType = resolveAnalyticsUserType(pathname);
  if (!prepareGA4(pathname, userType !== null && hasAnalyticsConsent(userType)))
    return;

  const context = pageContext(pathname);
  window.gtag?.("set", context);
  window.gtag?.("event", "page_view", context);
};

export const clientAnalyticsIsAvailable = () => canUseGA();

export const setClientAnalyticsConsent = (allowed: boolean) => {
  if (!canUseGA()) return;
  const wasAllowed = hasAnalyticsConsent("client");
  storeAnalyticsConsent("client", allowed);
  const path = window.location.pathname;
  if (resolveAnalyticsUserType(path) !== "client") return;
  if (allowed && !wasAllowed) trackPageView(path);
  else if (!allowed) prepareGA4(path, false);
};

export const trackRentalRequestSuccess = (
  organizationId: number | undefined,
  rentalId: number,
) => {
  if (
    typeof window === "undefined" ||
    window.location.pathname !== clientSubmitPath ||
    typeof organizationId !== "number" ||
    !Number.isSafeInteger(organizationId) ||
    organizationId <= 0 ||
    !Number.isSafeInteger(rentalId) ||
    rentalId <= 0 ||
    trackedRentalIds.has(rentalId) ||
    !hasAnalyticsConsent("client")
  )
    return;

  try {
    if (!prepareGA4(clientSubmitPath, true)) return;
    window.gtag?.("event", "rental_request_success", {
      ...pageContext(clientSubmitPath),
      send_to: GA_MEASUREMENT_ID,
      // GA4 can coerce numeric-looking custom dimensions; keep this a label.
      organization_id: `org_${organizationId}`,
      deployment_environment: analyticsEnvironment(window.location.hostname),
    });
    trackedRentalIds.add(rentalId);
  } catch {
    // Analytics must never interrupt a completed rental request.
  }
};
