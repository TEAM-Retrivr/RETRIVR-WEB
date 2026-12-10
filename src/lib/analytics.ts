export const ADMIN_TERMS_CONSENT_STORAGE_KEY = "adminTermsConsentGranted";
export const CLIENT_TERMS_CONSENT_STORAGE_KEY = "clientTermsConsentGranted";
export const ADMIN_GA_CONSENT_STORAGE_KEY = "adminGa4ConsentGranted";

export type AnalyticsUserType = "admin" | "client";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const GA_SCRIPT_ID = "ga4-script";
const clientSubmitPath = "/client-rental-information-submit";
const trackedRentalIds = new Set<number>();

const analyticsEnvironment = (hostname: string) => {
  if (hostname === "retrivr.kr" || hostname === "www.retrivr.kr")
    return "production";
  if (hostname === "retrivr-web.vercel.app") return "develop";
  if (["localhost", "127.0.0.1", "[::1]"].includes(hostname)) return "local";
  return null;
};

const resolveMeasurementId = () => {
  if (typeof window === "undefined") return undefined;
  const environment = analyticsEnvironment(window.location.hostname);
  const productionId = import.meta.env.VITE_GA_ID?.trim();

  if (environment === "production") return productionId;
  if (environment === "develop" || environment === "local") {
    // Never fall back to the production tag on a test host.
    const testId = import.meta.env.VITE_GA_TEST_ID?.trim();
    return testId !== productionId ? testId : undefined;
  }
  return undefined;
};

const GA_MEASUREMENT_ID = resolveMeasurementId();

let inMemoryAdminAnalyticsConsent = false;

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
  // Use existing rental records for borrower statistics until a new
  // consent design is reviewed. Old session flags must not enable GA4.
  if (userType === "client" || typeof window === "undefined") return false;
  try {
    return (
      inMemoryAdminAnalyticsConsent ||
      localStorage.getItem(ADMIN_GA_CONSENT_STORAGE_KEY) === "true"
    );
  } catch {
    return inMemoryAdminAnalyticsConsent;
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

export const grantAdminAnalyticsConsent = () => {
  inMemoryAdminAnalyticsConsent = true;
  try {
    localStorage.setItem(ADMIN_GA_CONSENT_STORAGE_KEY, "true");
  } catch {
    // Retain the administrative setting in memory for this page.
  }
};

export const trackPageView = (pagePath: string) => {
  const pathname = pagePath.split(/[?#]/)[0] || "/";
  const userType = resolveAnalyticsUserType(pathname);
  if (!prepareGA4(pathname, userType !== null && hasAnalyticsConsent(userType)))
    return;

  const context = pageContext(pathname);
  window.gtag?.("set", context);
  window.gtag?.("event", "page_view", {
    ...context,
    send_to: GA_MEASUREMENT_ID,
  });
};

type RentalAnalyticsEventName =
  | "rental_form_submit"
  | "rental_request_success";

const sendRentalAnalyticsEvent = (
  name: RentalAnalyticsEventName,
  organizationId: number | undefined,
) => {
  try {
    if (
      typeof window === "undefined" ||
      window.location.pathname !== clientSubmitPath ||
      typeof organizationId !== "number" ||
      !Number.isSafeInteger(organizationId) ||
      organizationId <= 0
    )
      return false;

    const environment = analyticsEnvironment(window.location.hostname);
    // Fixture-only QA requires a local Vite dev server, an explicit opt-in,
    // and the dedicated Retrivr Test stream. It cannot enable public visitors.
    const isLocalQa =
      import.meta.env.DEV &&
      import.meta.env.VITE_RENTAL_ANALYTICS_QA === "true" &&
      environment === "local" &&
      GA_MEASUREMENT_ID === "G-LWZ8MBT2ZK";

    if (!hasAnalyticsConsent("client") && !isLocalQa) return false;
    if (!prepareGA4(clientSubmitPath, true) || !window.gtag) return false;

    window.gtag("event", name, {
      ...pageContext(clientSubmitPath),
      send_to: GA_MEASUREMENT_ID,
      // GA4 can coerce numeric-looking custom dimensions; keep this a label.
      organization_id: `org_${organizationId}`,
      deployment_environment: environment,
      ...(isLocalQa ? { debug_mode: true } : {}),
    });
    return true;
  } catch {
    // Analytics must never interrupt submission or a successful rental.
    return false;
  }
};

export const trackRentalFormSubmit = (organizationId: number | undefined) => {
  // "form_submit" is reserved for GA4's browser-level form measurement.
  sendRentalAnalyticsEvent("rental_form_submit", organizationId);
};

export const trackRentalRequestSuccess = (
  organizationId: number | undefined,
  rentalId: number,
) => {
  if (
    !Number.isSafeInteger(rentalId) ||
    rentalId <= 0 ||
    trackedRentalIds.has(rentalId)
  )
    return;

  if (sendRentalAnalyticsEvent("rental_request_success", organizationId))
    trackedRentalIds.add(rentalId);
};
