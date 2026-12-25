// Notifications only: no caching, no fetch handling.
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* shown with the default text */ }
  // same tag as the in-app reminder: a phone that got both shows one
  e.waitUntil(self.registration.showNotification(m.title || "স্কিনম্যাপ", { body: m.body || "একটি রিমাইন্ডার আছে।", tag: m.tag || "skinmap", icon: "/icon-192.png", lang: "bn" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (tabs[0]) {
      await tabs[0].focus();
      if ("navigate" in tabs[0]) await tabs[0].navigate("/bn/agent").catch(() => {});
    } else await self.clients.openWindow("/bn/agent");
  })());
});
