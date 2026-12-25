/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  (await import("@/server/demo/showcase")).seedShowcase();
  if (process.env.SKINMAP_REMINDERS === "off") return;
  const { startReminders } = await import("@/server/push/reminders");
  startReminders();
}
