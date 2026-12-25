// Notifications only: no caching, no fetch handling.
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
