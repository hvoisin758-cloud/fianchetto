// Hors connexion : fichiers du site en cache ; les API de parties passent toujours par le réseau.
const CACHE = 'fianchetto-v5';
const ground = ['anim', 'api', 'autoPieces', 'board', 'chessground', 'config', 'drag', 'draw', 'drop', 'events',
  'explosion', 'fen', 'premove', 'render', 'state', 'svg', 'sync', 'types', 'util', 'wrap'];
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/util.js', 'js/analysis.js', 'js/engine.js', 'js/games.js', 'js/sound.js', 'js/board.js',
  'js/openings.js', 'js/progress.js', 'js/views/home.js', 'js/views/review.js', 'js/views/openings.js',
  'js/views/lesson.js', 'js/views/family.js', 'js/views/mistakes.js', 'js/views/settings.js',
  'data/openings.json', 'data/book.json', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png',
  'js/ui.js', 'js/icons.js', 'js/courses.js', 'js/explain.js', 'js/lines.js', 'js/names.js', 'js/insights.js', 'fonts/inter.woff2', 'fonts/inter-ext.woff2', 'fonts/newsreader.woff2',
  'vendor/chessjs/chess.js', 'vendor/chessground/chessground.base.css', 'vendor/chessground/chessground.cburnett.css',
  ...ground.map((f) => `vendor/chessground/${f}.js`),
  'vendor/stockfish/stockfish-19-lite-single.js', 'vendor/stockfish/stockfish-19-lite-single.wasm',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fianchetto-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Réseau d'abord (pour recevoir les mises à jour), cache si hors connexion.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
