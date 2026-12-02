// Google Analytics for StoryMachine, gated by consent.
// Nothing loads, and no request reaches Google, until the visitor accepts.
// Events called before consent queue in dataLayer and are dropped on decline.
// Same pattern as the FFF and OSCI sites, so the estate reports one way.

export const GA_ID = "G-CQ64NQ4GD5";
export const CONSENT_COOKIE = "sm_cookie_choice";

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

function gtag(...args: unknown[]) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.gtag =
    window.gtag ||
    function () {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
  window.gtag(...args);
}

/** Record an event. Safe to call anywhere: it does nothing on the server and nothing reaches Google without consent. */
export function track(name: string, params: Record<string, unknown> = {}) {
  try {
    gtag("event", name, { event_category: "StoryMachine", ...params });
  } catch (e) {
    console.error("[analytics] track failed", e);
  }
}

export function readChoice(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(^|;\\s*)${CONSENT_COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[2]) : null;
}

export function writeChoice(v: "accepted" | "declined") {
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(v)}; max-age=${60 * 60 * 24 * 365}; path=/; SameSite=Lax`;
}

let loaded = false;
export function loadAnalytics() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  s.onerror = () => console.error("[analytics] failed to load");
  document.head.appendChild(s);
  gtag("js", new Date());
  gtag("config", GA_ID, { content_group: "StoryMachine" });
}

export function dropQueue() {
  if (typeof window !== "undefined" && window.dataLayer) window.dataLayer.length = 0;
}

export function resetChoice() {
  document.cookie = `${CONSENT_COOKIE}=; max-age=0; path=/; SameSite=Lax`;
  window.location.reload();
}
