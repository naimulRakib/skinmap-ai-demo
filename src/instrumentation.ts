/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.VERCEL) {
    // The public demo: only /tmp can be written there, and it is empty again whenever Vercel starts a new copy. Real accounts need a server with a disk.
    const tmp = "/tmp/skinmap", site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const demo = { SKINMAP_DEMO: "true", SKINMAP_SHOWCASE: "true", SKINMAP_REMINDERS: "off", SKINMAP_DATA_DIR: `${tmp}/app`, CLINIC_DATA_DIR: `${tmp}/clinic`, SKINMAP_DATASET_DIR: `${tmp}/dataset`, GEMINI_MODEL: "gemini-3.5-flash-lite", ...(site && { SKINMAP_PUBLIC_URL: `https://${site}` }) };
    for (const [k, v] of Object.entries(demo)) process.env[k] ||= v;
  }
  (await import("@/server/demo/showcase")).seedShowcase();
  if (process.env.SKINMAP_REMINDERS === "off") return;
  const { startReminders } = await import("@/server/push/reminders");
  startReminders();
}
