/*
 * Hält die leere App-Hülle auf dem Gerät vor. Geteilter Text steht in der
 * Adresse der Seite; er wird hier abgeschnitten und nie an GitHub geschickt.
 * Neue Dateien erscheinen beim zweiten Öffnen.
 */
const LAGER = 'termin-app-12';
const NOETIG = ['index.html', 'gestaltung.css', 'aufbau.css', 'verbindung.js', 'heute.js', 'reisen.js', 'konzerte.js', 'wuensche.js', 'interessen.js', 'angebote.js', 'datenlecks.js', 'fotos.js', 'app.js'];
// Fehlt hiervon etwas, läuft die App trotzdem
const ZUSATZ = ['manifest.webmanifest', 'symbol-192.png', 'barlow-latin-400-normal.woff2', 'barlow-latin-600-normal.woff2', 'barlow-semi-condensed-latin-600-normal.woff2'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  const neu = (d) => new Request(d, { cache: 'reload' });
  e.waitUntil(caches.open(LAGER).then((l) => Promise.all([l.addAll(NOETIG.map(neu)), ...ZUSATZ.map((d) => l.add(neu(d)).catch(() => {}))])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((alle) => Promise.all(alle.filter((n) => n.startsWith('termin-app-') && n !== LAGER).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const ziel = e.request.mode === 'navigate' ? new URL('index.html', self.registration.scope).href : url.origin + url.pathname;
  const frisch = fetch(ziel, { cache: 'no-cache' }).then(async (antwort) => {
    if (antwort.ok) await (await caches.open(LAGER)).put(ziel, antwort.clone());
    return antwort;
  });
  e.waitUntil(frisch.catch(() => {}));
  e.respondWith(caches.match(ziel).then((da) => da || frisch));
});
