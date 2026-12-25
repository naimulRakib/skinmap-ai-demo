/** System notifications through a tiny service worker (needed on Android). They fire while the app is open in a tab. */
export type NotifyState = "unsupported" | "default" | "granted" | "denied";

export const notifyState = (): NotifyState =>
  typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator) ? "unsupported" : Notification.permission;

/** Must be called from a click. */
export async function enableNotifications(): Promise<NotifyState> {
  if (notifyState() === "unsupported") return "unsupported";
  const p = await Notification.requestPermission();
  if (p === "granted") await navigator.serviceWorker.register("/sw.js");
  return p;
}

export async function notify(title: string, body: string, tag: string): Promise<boolean> {
  if (notifyState() !== "granted") return false;
  try {
    await navigator.serviceWorker.register("/sw.js");
    await (await navigator.serviceWorker.ready).showNotification(title, { body, tag, icon: "/favicon.ico", lang: "bn" });
    return true;
  } catch {
    return false;
  }
}
