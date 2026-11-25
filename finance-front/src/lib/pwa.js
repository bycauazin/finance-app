/**
 * Installable app (PWA): registers the service worker built by vite-plugin-pwa
 * (config in vite.config.js). Production build only: `npm run dev` has none.
 *
 * With registerType "autoUpdate", a new version takes over and the page
 * reloads by itself. A flag kept for that reload lets the toast say "Atualizado".
 */
const UPDATED_KEY = "finance-pwa-updated";

export function startPwa() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // The first install also "takes over" the page: only a replacement is an update.
  const hadWorker = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadWorker) return;
    try {
      sessionStorage.setItem(UPDATED_KEY, "1");
    } catch {
      // storage blocked: no notice, the update still happens
    }
  });
  import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true }));
}

/** True once after the reload that brought a new version. */
export function takeUpdatedNotice() {
  try {
    if (sessionStorage.getItem(UPDATED_KEY) !== "1") return false;
    sessionStorage.removeItem(UPDATED_KEY);
    return true;
  } catch {
    return false;
  }
}
