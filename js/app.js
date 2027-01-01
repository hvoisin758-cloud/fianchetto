// Routage par « # » et enregistrement du service worker.
import { settings } from './util.js';
import { icon } from './icons.js';
import { homeView } from './views/home.js';
import { reviewView } from './views/review.js';
import { openingsView } from './views/openings.js';
import { lessonView } from './views/lesson.js';
import { familyView } from './views/family.js';
import { mistakesView } from './views/mistakes.js';
import { settingsView } from './views/settings.js';

const root = document.getElementById('app');
let cleanup;

// « cours-id », « ligne-famille-numéro », « hasard-famille » ou « revision ».
function lessonRoute(hash) {
  if (hash === 'revision') return { review: true };
  if (hash.startsWith('cours-')) return { course: hash.slice(6) };
  if (hash.startsWith('hasard-')) return { slug: hash.slice(7), random: true };
  const [, slug, line] = hash.match(/^ligne-(.+)-(\d+)$/) || [];
  return { slug, line };
}

function route() {
  const hash = location.hash.slice(1) || 'accueil';
  cleanup?.();
  cleanup = undefined;
  root.replaceChildren();
  document.body.dataset.view = hash.split('-')[0];
  let section = hash;
  if (hash === 'analyse') cleanup = reviewView(root, { isGame: false });
  else if (hash.startsWith('analyse-')) { section = 'analyse'; cleanup = reviewView(root, { isGame: true }); }
  else if (hash === 'ouvertures') cleanup = openingsView(root);
  else if (hash.startsWith('ouverture-')) { section = 'ouvertures'; cleanup = familyView(root, { slug: hash.slice(10) }); }
  else if (/^(cours|ligne|hasard)-|^revision$/.test(hash)) { section = 'ouvertures'; cleanup = lessonView(root, lessonRoute(hash)); }
  else if (hash === 'erreurs') { section = 'accueil'; cleanup = mistakesView(root); }
  else if (hash === 'reglages') cleanup = settingsView(root);
  else { section = 'accueil'; cleanup = homeView(root); }
  for (const a of document.querySelectorAll('nav a[data-icon]')) a.classList.toggle('active', a.getAttribute('href') === `#${section}`);
  window.scrollTo(0, 0);
  root.scrollTop = 0;
}

for (const a of document.querySelectorAll('nav a[data-icon]')) a.prepend(icon(a.dataset.icon));
document.documentElement.dataset.board = settings().theme;
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
