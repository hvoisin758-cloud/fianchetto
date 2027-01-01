// Routage par « # » et enregistrement du service worker.
import { settings } from './util.js';
import { homeView } from './views/home.js';
import { reviewView } from './views/review.js';
import { openingsView } from './views/openings.js';
import { trainerView } from './views/trainer.js';
import { settingsView } from './views/settings.js';

const root = document.getElementById('app');
let cleanup;

function route() {
  const hash = location.hash.slice(1) || 'accueil';
  cleanup?.();
  cleanup = undefined;
  root.replaceChildren();
  let section = hash;
  if (hash === 'analyse') cleanup = reviewView(root, { isGame: false });
  else if (hash.startsWith('analyse-')) { section = 'analyse'; cleanup = reviewView(root, { isGame: true }); }
  else if (hash === 'ouvertures') cleanup = openingsView(root);
  else if (hash.startsWith('ouverture-')) { section = 'ouvertures'; cleanup = trainerView(root, { slug: hash.slice(10) }); }
  else if (hash === 'revision') { section = 'ouvertures'; cleanup = trainerView(root, { review: true }); }
  else if (hash === 'reglages') cleanup = settingsView(root);
  else { section = 'accueil'; cleanup = homeView(root); }
  for (const a of document.querySelectorAll('nav a')) a.classList.toggle('active', a.getAttribute('href') === `#${section}`);
  window.scrollTo(0, 0);
}

document.documentElement.dataset.board = settings().theme;
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
