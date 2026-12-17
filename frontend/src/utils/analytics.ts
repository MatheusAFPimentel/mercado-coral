export const COOKIE_CONSENT_STORAGE_KEY = "scoutcoral_cookie_consent";

export type CookieConsentStatus = "accepted" | "rejected";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let gaInitialized = false;

function getMeasurementId(): string | null {
  const raw = import.meta.env.VITE_GA_MEASUREMENT_ID;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getCookieConsent(): CookieConsentStatus | null {
  try {
    const value = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (value === "accepted" || value === "rejected") {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function setCookieConsent(status: CookieConsentStatus): void {
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, status);
  } catch {
    // Ignore storage errors in private/restricted browser contexts
  }
}

export function initAnalyticsIfConsented(): boolean {
  if (gaInitialized) return true;

  const measurementId = getMeasurementId();
  if (!measurementId) return false;
  if (getCookieConsent() !== "accepted") return false;

  try {
    const scriptId = "scoutcoral-ga4-script";
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
      document.head.appendChild(script);
    }

    window.dataLayer = window.dataLayer ?? [];
    window.gtag =
      window.gtag ??
      function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };

    window.gtag("js", new Date());
    window.gtag("config", measurementId, {
      anonymize_ip: true,
      send_page_view: false,
    });

    gaInitialized = true;
    return true;
  } catch {
    return false;
  }
}

export function trackPageView(tab: string): void {
  const measurementId = getMeasurementId();
  if (!measurementId) return;
  if (getCookieConsent() !== "accepted") return;

  if (!gaInitialized) {
    initAnalyticsIfConsented();
  }

  if (typeof window.gtag !== "function") return;

  try {
    window.gtag("event", "page_view", {
      page_path: `/?tab=${encodeURIComponent(tab)}`,
      page_title: document.title,
    });
  } catch {
    // No-op if analytics call fails
  }
}
