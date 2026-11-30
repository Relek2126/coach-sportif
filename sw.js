// Service worker : fonctionnement hors ligne.
// À chaque mise à jour de l'application, augmente le numéro de VERSION pour invalider l'ancien cache.
const VERSION = 'coach-v2';

const FICHIERS = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/chrono.js',
  'js/conseils.js',
  'js/deroule.js',
  'js/exercises.js',
  'js/planner.js',
  'js/progress.js',
  'js/schemas.js',
  'js/store.js',
  'js/ui-commun.js',
  'js/ui-progres.js',
  'js/ui-seance.js',
  'js/ui.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // `cache: 'reload'` contourne le cache HTTP : le nouveau cache ne mélange pas d'anciens fichiers.
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((noms) => Promise.all(noms.filter((n) => n.startsWith('coach-') && n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const requete = event.request;
  if (requete.method !== 'GET' || new URL(requete.url).origin !== self.location.origin) return;
  // Cache d'abord (hors ligne), puis mise à jour en arrière-plan : la visite suivante a la dernière version,
  // même si on oublie d'augmenter VERSION.
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const trouve = await cache.match(requete);
      const reseau = fetch(requete, { cache: 'no-cache' })
        .then((reponse) => {
          if (reponse.ok) cache.put(requete, reponse.clone());
          return reponse;
        })
        .catch(() => trouve);
      event.waitUntil(reseau);
      return trouve || reseau;
    }),
  );
});
