/**
 * System notifications through a tiny service worker. Without an account they fire while the app is open. With an account
 * this browser is also registered with the server, which sends the same reminders when the app is closed.
 */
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

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// goes up when reminders are switched off, so a registration that finishes after that is undone
let round = 0;

/** Registers this browser with the server. The browser can take from a second to minutes. False = reminders only come while the app is open. */
export async function subscribePush(vapidKey: string): Promise<boolean> {
  if (notifyState() !== "granted" || !("PushManager" in window)) return false;
  const mine = round;
  try {
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(vapidKey) }));
    if (mine !== round) { await sub.unsubscribe(); return false; }
    const r = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
    return r.ok;
  } catch {
    return false;
  }
}

/** Stops push on this browser; returns the endpoint so the server can forget it too. */
export async function unsubscribePush(): Promise<string | null> {
  round++;
  try {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (!sub) return null;
    await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
    await sub.unsubscribe();
    return sub.endpoint;
  } catch {
    return null;
  }
}

export async function notify(title: string, body: string, tag: string): Promise<boolean> {
  if (notifyState() !== "granted") return false;
  try {
    await navigator.serviceWorker.register("/sw.js");
    await (await navigator.serviceWorker.ready).showNotification(title, { body, tag, icon: "/icon-192.png", lang: "bn" });
    return true;
  } catch {
    return false;
  }
}
