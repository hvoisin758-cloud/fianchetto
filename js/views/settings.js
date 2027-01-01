// Réglages.
import { h, store, settings, saveSettings, toast } from '../util.js';
import { STRENGTHS } from '../engine.js';
import { segmented } from '../ui.js';

const THEMES = { olive: ['Olive', '#e7e3d3', '#7c8665'], noyer: ['Noyer', '#ddc9a6', '#93704f'], pierre: ['Pierre', '#dad8d1', '#84827a'], encre: ['Encre', '#d3d9dc', '#667b89'] };

export function settingsView(root) {
  const s = settings();
  const setting = (title, text, control) => h('div', { class: 'setting' },
    h('div', {}, h('h3', {}, title), text ? h('p', { class: 'muted small' }, text) : null), control);

  const swatches = h('div', { class: 'swatches' });
  const drawSwatches = (current) => swatches.replaceChildren(...Object.entries(THEMES).map(([key, [name, a, b]]) => h('button', {
    class: `swatch ${key === current ? 'active' : ''}`,
    'aria-pressed': String(key === current),
    onclick: () => { saveSettings({ theme: key }); drawSwatches(key); },
  }, h('i', { style: `--a:${a};--b:${b}` }), name)));
  drawSwatches(s.theme);

  root.append(h('div', { class: 'page narrow' },
    h('div', { class: 'page-head' }, h('h1', {}, 'Réglages')),
    h('section', { class: 'panel' },
      setting('Force de l’analyse', 'Plus c’est profond, plus c’est fiable et long. Le calcul se fait sur cet appareil.',
        segmented(Object.entries(STRENGTHS).map(([k, v]) => [k, v.label]), s.strength, (v) => saveSettings({ strength: v }), 'Force de l’analyse')),
      setting('Échiquier', null, swatches),
      setting('Sons des coups', null, h('input', { type: 'checkbox', class: 'switch', id: 'sound', 'aria-label': 'Sons des coups', checked: s.sound, onchange: (e) => saveSettings({ sound: e.target.checked }) }))),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', {}, 'Sur ton écran d’accueil')),
      h('div', { class: 'panel' },
        setting('iPhone', 'Dans Safari : bouton Partager, puis « Sur l’écran d’accueil ».', null),
        setting('Android', 'Dans Chrome : menu ⋮, puis « Ajouter à l’écran d’accueil ».', null),
        setting('Ordinateur', 'Dans Chrome ou Edge : icône d’installation dans la barre d’adresse.', null))),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', {}, 'Données')),
      h('div', { class: 'panel' }, setting('Analyses enregistrées', 'Pseudos, parties, analyses et progression restent dans ce navigateur.',
        h('button', { class: 'btn small', onclick: () => { store.remove('analyses'); toast('Analyses effacées'); } }, 'Effacer')))),
    h('p', { class: 'muted small section' }, 'Fianchetto est un projet libre (GPL-3.0), sans lien avec Chess.com ni Lichess. Il utilise Stockfish et stockfish.js (GPL-3.0), chessground (GPL-3.0, pièces « cburnett » de Colin M.L. Burnett), chess.js (BSD-2), la base d’ouvertures de Lichess (CC0), les polices Inter et Newsreader (OFL) et les icônes Lucide (ISC).'),
  ));
}
