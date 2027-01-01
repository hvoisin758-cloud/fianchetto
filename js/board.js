// Échiquier interactif : glisser-déposer ou toucher, flèches, surbrillance, promotion, pastilles.
import { Chessground } from '../vendor/chessground/chessground.js';
import { Chess } from '../vendor/chessjs/chess.js';
import { CLASSES } from './analysis.js';
import { h } from './util.js';

const color = (turn) => (turn === 'w' ? 'white' : 'black');

export class Board {
  constructor({ onMove, orientation = 'white' } = {}) {
    this.onMove = onMove;
    this.fen = new Chess().fen();
    this.mount = h('div', { class: 'cg' });
    this.overlay = h('div', { class: 'board-overlay' });
    this.el = h('div', { class: 'board' }, this.mount, this.overlay);
    this.cg = Chessground(this.mount, {
      orientation,
      coordinates: true,
      animation: { enabled: true, duration: 180 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, color: undefined, events: { after: (from, to) => this.userMove(from, to) } },
      premovable: { enabled: false },
      draggable: { showGhost: true },
      drawable: { enabled: true, visible: true },
    });
    // La page peut se décaler sans redimensionner l'échiquier (titre, polices, barre d'évaluation) :
    // on remesure sa position à chaque contact pour que le doigt tombe sur la bonne case.
    for (const type of ['touchstart', 'mousedown']) {
      this.el.addEventListener(type, () => this.cg.state.dom.bounds.clear(), { capture: true, passive: true });
    }
    this.observer = new ResizeObserver(() => this.cg.redrawAll());
    this.observer.observe(this.el);
  }

  get orientation() { return this.cg.state.orientation; }

  /** movable : 'both' (les deux camps), 'white', 'black' ou null (lecture seule). */
  set(fen, { lastMove, movable = 'both', shapes = [], badge, mark } = {}) {
    this.fen = fen;
    this.movable = movable;
    const chess = new Chess(fen);
    const turn = color(chess.turn());
    const allowed = movable === 'both' || movable === turn;
    const dests = new Map();
    if (allowed) {
      for (const m of chess.moves({ verbose: true })) {
        if (!dests.has(m.from)) dests.set(m.from, []);
        dests.get(m.from).push(m.to);
      }
    }
    const custom = new Map();
    if (mark && lastMove) lastMove.forEach((sq) => custom.set(sq, `mark-${mark}`));
    // La taille a pu être mesurée avant l’insertion dans la page : on la recalcule.
    this.cg.state.dom.bounds.clear();
    this.cg.set({
      fen,
      turnColor: turn,
      lastMove: lastMove || [],
      check: chess.inCheck() ? turn : false,
      highlight: { custom },
      movable: { color: allowed ? turn : undefined, dests },
    });
    this.cg.setAutoShapes(shapes);
    this.closePromotion();
    this.setBadge(badge);
  }

  setShapes(shapes) { this.cg.setAutoShapes(shapes); }

  flip() {
    this.cg.toggleOrientation();
    this.setBadge(this.badge);
  }

  setOrientation(o) {
    if (this.orientation !== o) this.flip();
  }

  /** Pastille de classement posée sur la case d'arrivée. */
  setBadge(badge) {
    this.badge = badge;
    this.overlay.querySelector('.badge')?.remove();
    if (!badge) return;
    const file = badge.square.charCodeAt(0) - 97;
    const rank = Number(badge.square[1]) - 1;
    const white = this.orientation === 'white';
    const x = white ? file : 7 - file;
    const y = white ? 7 - rank : rank;
    const info = CLASSES[badge.cls];
    this.overlay.append(h('span', {
      class: 'badge',
      title: info.label,
      style: `left:${Math.min(95.5, (x + 1) * 12.5)}%;top:${Math.max(4.5, y * 12.5)}%;background:${info.color}`,
    }, info.icon));
  }

  userMove(from, to) {
    const chess = new Chess(this.fen);
    const piece = chess.get(from);
    if (piece?.type === 'p' && (to[1] === '8' || to[1] === '1')) {
      this.askPromotion(piece.color, (promotion) => this.finish(from, to, promotion));
      return;
    }
    this.finish(from, to);
  }

  finish(from, to, promotion) {
    const chess = new Chess(this.fen);
    let move;
    try {
      move = chess.move({ from, to, promotion });
    } catch {
      this.set(this.fen, { movable: this.movable });
      return;
    }
    this.fen = chess.fen();
    this.onMove?.(move);
  }

  askPromotion(side, done) {
    this.closePromotion();
    const names = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
    const box = h('div', { class: 'promotion cg-wrap', role: 'dialog', 'aria-label': 'Choisir la promotion' },
      Object.entries(names).map(([letter, name]) => h('button', {
        class: 'promo-choice',
        'aria-label': name,
        onclick: () => { this.closePromotion(); done(letter); },
      }, h('piece', { class: `${name} ${color(side)}` }))));
    this.overlay.append(box);
  }

  closePromotion() { this.overlay.querySelector('.promotion')?.remove(); }

  destroy() {
    this.observer.disconnect();
    this.cg.destroy();
  }
}

export class EvalBar {
  constructor() {
    this.fill = h('div', { class: 'evalbar-white' });
    this.label = h('span', { class: 'evalbar-label' });
    this.el = h('div', { class: 'evalbar', 'aria-label': 'Évaluation' }, this.fill, this.label);
    this.set(50, '0.00', 'white');
  }

  set(winWhite, text, orientation) {
    const flipped = orientation === 'black';
    this.el.classList.toggle('flipped', flipped);
    this.fill.style.setProperty('--w', `${Math.max(2, Math.min(98, winWhite))}%`);
    const whiteAhead = winWhite >= 50;
    this.label.textContent = text.replace(/^[+−]/, '');
    this.label.className = `evalbar-label ${whiteAhead !== flipped ? 'at-end' : 'at-start'} ${whiteAhead ? 'on-white' : 'on-black'}`;
  }
}
