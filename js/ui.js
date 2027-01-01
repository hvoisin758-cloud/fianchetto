// Composants partagés : mini-échiquiers, sélecteurs segmentés, pièces capturées.
import { Chess } from '../vendor/chessjs/chess.js';
import { h } from './util.js';

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Échiquier miniature, non interactif. */
export function miniBoard(fen, orientation = 'white') {
  const el = h('div', { class: 'mini cg-wrap', 'aria-hidden': 'true' });
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const c of row) {
      if (/\d/.test(c)) { f += Number(c); continue; }
      const x = orientation === 'white' ? f : 7 - f;
      const y = orientation === 'white' ? r : 7 - r;
      el.append(h('piece', {
        class: `${NAMES[c.toLowerCase()]} ${c === c.toUpperCase() ? 'white' : 'black'}`,
        style: `left:${x * 12.5}%;top:${y * 12.5}%`,
      }));
      f += 1;
    }
  });
  return el;
}

export function fenAfter(moves) {
  const chess = new Chess();
  for (const san of moves) chess.move(san);
  return chess.fen();
}

/** Boutons exclusifs. entries : [valeur, libellé]. */
export function segmented(entries, current, onChange, label) {
  const el = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  const draw = (value) => el.replaceChildren(...entries.map(([v, text]) => h('button', {
    type: 'button',
    class: v === value ? 'active' : '',
    'aria-pressed': String(v === value),
    'data-value': v,
    onclick: () => { draw(v); onChange(v); },
  }, text)));
  draw(current);
  return el;
}

const FULL = { p: 8, n: 2, b: 2, r: 2, q: 1 };

/** Pièces prises par un camp (couleur des pièces affichées : celle de l'adversaire). */
export function captured(fen, side) {
  const victim = side === 'white' ? 'black' : 'white';
  const board = fen.split(' ')[0];
  const el = h('span', { class: 'captured cg-wrap' });
  for (const [p, full] of Object.entries(FULL)) {
    const letter = victim === 'white' ? p.toUpperCase() : p;
    const missing = full - [...board].filter((c) => c === letter).length;
    if (missing > 0) {
      el.append(h('span', { class: 'group' }, Array.from({ length: missing }, () => h('piece', { class: `${NAMES[p]} ${victim}` }))));
    }
  }
  return el;
}

/** Cinq crans de maîtrise. */
export function levelBar(level) {
  if (level === null || level === undefined) return h('span', {});
  return h('span', { class: 'level', title: `Maîtrise ${level}/5` }, [1, 2, 3, 4, 5].map((i) => h('i', { class: i <= level ? 'on' : '' })));
}
