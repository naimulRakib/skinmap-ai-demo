import * as webpush from "web-push";
import { one, run } from "@/server/db";

/** Web Push. The key pair is made once and kept in the database: new keys would silently disconnect every phone. */
interface Keys { publicKey: string; privateKey: string }
function vapid(): Keys {
  const read = () => one<{ value: string }>("SELECT value FROM settings WHERE key = 'vapid'")?.value;
  if (!read()) run("INSERT OR IGNORE INTO settings VALUES ('vapid', ?)", JSON.stringify(webpush.generateVAPIDKeys()));
  return JSON.parse(read()!) as Keys;
}
export const vapidPublicKey = () => vapid().publicKey;

const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/];
export function allowedEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.port && !u.username && HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

export interface PushMessage { title: string; body: string; tag: string }
export interface Sub { endpoint: string; p256dh: string; auth: string }
/** "gone" = the browser unsubscribed: forget it. */
export type Sender = (s: Sub, m: PushMessage) => Promise<"ok" | "gone" | "failed">;

export const sendPush: Sender = async (s, m) => {
  const k = vapid();
  // push services want a contact address; the site's own URL is accepted
  const site = process.env.SKINMAP_PUBLIC_URL?.startsWith("https://") ? process.env.SKINMAP_PUBLIC_URL : "https://skinmap.invalid";
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(m),
      { vapidDetails: { subject: site, ...k }, TTL: 30 * 60, urgency: "high", timeout: 10_000 });
    return "ok";
  } catch (e) {
    if (e instanceof webpush.WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return "gone";
    console.warn(`[push] not delivered: ${e instanceof webpush.WebPushError ? e.statusCode : "network"}`);
    return "failed";
  }
};
