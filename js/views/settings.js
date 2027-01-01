// Réglages.
import { h, store, settings, saveSettings, toast } from '../util.js';
import { STRENGTHS } from '../engine.js';

const THEMES = { sauge: 'Sauge', ocean: 'Océan', bois: 'Bois', ardoise: 'Ardoise' };

export function settingsView(root) {
  const s = settings();
  const choice = (name, entries, current) => h('div', { class: 'choices' }, Object.entries(entries).map(([value, label]) => h('label', { class: 'choice' },
    h('input', { type: 'radio', name, value, id: `${name}-${value}`, checked: value === current, onchange: () => saveSettings({ [name]: value }) }),
    h('span', {}, label))));

  root.append(h('div', { class: 'page narrow' },
    h('h1', {}, 'Réglages'),
    h('section', { class: 'card' }, h('h2', {}, 'Force de l’analyse'),
      choice('strength', Object.fromEntries(Object.entries(STRENGTHS).map(([k, v]) => [k, `${v.label} (profondeur ${v.depth})`])), s.strength),
      h('p', { class: 'muted small' }, 'Plus c’est profond, plus c’est fiable et long. Le calcul se fait sur cet appareil.')),
    h('section', { class: 'card' }, h('h2', {}, 'Couleur de l’échiquier'), choice('theme', THEMES, s.theme)),
    h('section', { class: 'card' }, h('h2', {}, 'Sons'),
      h('label', { class: 'choice' }, h('input', { type: 'checkbox', id: 'sound', checked: s.sound, onchange: (e) => saveSettings({ sound: e.target.checked }) }), h('span', {}, 'Sons des coups'))),
    h('section', { class: 'card' }, h('h2', {}, 'Raccourci sur ton écran'),
      h('p', {}, 'iPhone (Safari) : bouton Partager, puis « Sur l’écran d’accueil ».'),
      h('p', {}, 'Android (Chrome) : menu ⋮, puis « Ajouter à l’écran d’accueil » ou « Installer l’application ».'),
      h('p', {}, 'Ordinateur (Chrome ou Edge) : icône d’installation dans la barre d’adresse.')),
    h('section', { class: 'card' }, h('h2', {}, 'Données'),
      h('p', { class: 'muted' }, 'Pseudos, parties, analyses et progression restent dans ce navigateur.'),
      h('button', {
        class: 'btn', onclick: () => { store.remove('analyses'); toast('Analyses enregistrées effacées'); },
      }, 'Effacer les analyses enregistrées')),
    h('p', { class: 'muted small' }, 'Fianchetto est un projet libre (GPL-3.0), sans lien avec Chess.com ni Lichess. Il utilise Stockfish et stockfish.js (GPL-3.0), chessground (GPL-3.0, pièces « cburnett » de Colin M.L. Burnett), chess.js (BSD-2) et la base d’ouvertures de Lichess (CC0).'),
  ));
}
