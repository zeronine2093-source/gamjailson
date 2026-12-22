// 하루일손 서비스 워커: 휴대폰 알림만 받아요 (화면 저장·캐시는 안 해요. 항상 최신 화면을 보여 드리려고요)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: '하루일손', body: e.data ? e.data.text() : '' }; }
  const title = d.title || '하루일손';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: d.id || undefined,
    lang: 'ko',
    requireInteraction: d.kind === 'confirmed' || d.kind === 'remind_soon' || d.kind === 'late',
    data: { link: d.link || '/', id: d.id },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || '/';
  const url = new URL('./#' + link, self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) {
        await w.focus();
        return w.navigate(url);
      }
    }
    return self.clients.openWindow(url);
  })());
});
