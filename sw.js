// Service worker : fonctionnement hors ligne.
// Ã€ chaque mise Ã  jour de l'application, augmente le numÃ©ro de VERSION pour invalider l'ancien cache.
const VERSION = 'coach-v5';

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
  // `cache: 'reload'` contourne le cache HTTP : le nouveau cache ne mÃ©lange pas d'anciens fichiers.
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
  // Cache d'abord (hors ligne), puis mise Ã  jour en arriÃ¨re-plan : la visite suivante a la derniÃ¨re version,
  // mÃªme si on oublie d'augmenter VERSION.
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
