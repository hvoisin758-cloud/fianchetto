// Apprendre une variante pas à pas, puis la rejouer de mémoire.
import { Chess } from '../../vendor/chessjs/chess.js';
import { h, sanFr, numbered } from '../util.js';
import { Board } from '../board.js';
import { loadOpenings, epd } from '../openings.js';
import { record, setSide, levelOf, dueLines } from '../progress.js';
import { soundFor, playSound } from '../sound.js';
import { familySlug } from './openings.js';

const START = new Chess().fen();

function movesOf(line) {
  const chess = new Chess();
  return line.moves.map((san) => chess.move(san));
}

/** mode : { family } pour une famille, { review: true } pour la révision du jour. */
export function trainerView(root, { slug, review }) {
  let alive = true;
  let cleanup = () => {};
  const page = h('div', { class: 'page trainer' }, h('p', { class: 'muted' }, 'Chargement…'));
  root.append(page);

  loadOpenings().then((data) => {
    if (!alive) return;
    const family = review ? null : data.families.find((f) => familySlug(f.key) === slug);
    const queue = review ? dueLines(data) : null;
    if (!review && !family) { page.replaceChildren(h('p', {}, 'Ouverture introuvable.'), h('a', { href: '#ouvertures' }, 'Retour')); return; }

    let mode = review ? 'play' : 'learn';
    let line = review ? queue[0]?.line : family.lines[0];
    let side = review ? queue[0]?.side : family.side;
    let moves = line ? movesOf(line) : [];
    let ply = 0;
    let errors = 0;
    let random = false;
    let message = '';
    let finished = false;
    let timer;
    // Pour le mode « au hasard » : tous les coups de la famille, par position.
    let tree = null;

    const board = new Board({ onMove: userMove, orientation: side });
    const title = h('h1', {});
    const info = h('div', { class: 'coach card', role: 'status' });
    const controls = h('div', { class: 'controls' });
    const variations = h('div', { class: 'variation-list' });
    const search = h('input', { type: 'search', id: 'vsearch', placeholder: 'Filtrer les variantes', 'aria-label': 'Filtrer les variantes' });
    search.addEventListener('input', () => drawList());

    function buildTree() {
      const map = new Map();
      for (const l of family.lines) {
        const chess = new Chess();
        for (const san of l.moves) {
          const key = epd(chess.fen());
          chess.move(san);
          if (!map.has(key)) map.set(key, new Map());
          const node = map.get(key);
          node.set(san, (node.get(san) || 0) + 1);
        }
      }
      return map;
    }

    const fenNow = () => (ply === 0 ? START : moves[ply - 1].after);
    const myTurn = (fen) => (fen.split(' ')[1] === 'w') === (side === 'white');
    const options = () => (random
      ? [...(tree.get(epd(fenNow()))?.keys() ?? [])]
      : ply < moves.length ? [moves[ply].san] : []);

    function start(newMode) {
      clearTimeout(timer);
      mode = newMode;
      ply = 0;
      errors = 0;
      finished = false;
      message = '';
      if (random) moves = [];
      board.setOrientation(side);
      render();
      if (mode === 'play') opponent();
    }

    function select(l) {
      random = false;
      line = l;
      moves = movesOf(l);
      start(mode);
    }

    function finish() {
      finished = true;
      const done = random ? data.nameAt(fenNow()) : line;
      if (done) {
        const box = record(done, errors === 0);
        setSide(done, side);
        message = errors === 0
          ? `Variante réussie sans erreur. Niveau ${box}/5.`
          : `Terminé avec ${errors} erreur${errors > 1 ? 's' : ''}. Refais-la pour la mémoriser.`;
      } else message = 'Fin de la théorie connue.';
      render();
    }

    function opponent() {
      const fen = fenNow();
      if (!options().length) { finish(); return; }
      if (myTurn(fen)) return;
      timer = setTimeout(() => {
        if (!alive) return;
        let move;
        if (random) {
          const entries = [...tree.get(epd(fen))];
          let roll = Math.random() * entries.reduce((a, [, n]) => a + n, 0);
          const [san] = entries.find(([, n]) => (roll -= n) < 0) || entries[0];
          move = new Chess(fen).move(san);
          moves = [...moves.slice(0, ply), move];
        } else move = moves[ply];
        ply += 1;
        soundFor(move);
        render();
        opponent();
      }, 450);
    }

    function userMove(move) {
      if (!options().includes(move.san)) {
        errors += 1;
        playSound('wrong');
        message = `${sanFr(move.san)} n’est pas le coup de la théorie. Réessaie.`;
        render();
        return;
      }
      moves = random ? [...moves.slice(0, ply), move] : moves;
      ply += 1;
      message = 'Bien joué !';
      soundFor(move);
      render();
      opponent();
    }

    function hint() {
      const san = options()[0];
      if (!san) return;
      errors += 1;
      const m = new Chess(fenNow()).move(san);
      board.setShapes([{ orig: m.from, dest: m.to, brush: 'green' }]);
    }

    function nextDue() {
      queue.shift();
      if (!queue.length) { location.hash = 'ouvertures'; return; }
      line = queue[0].line;
      side = queue[0].side;
      moves = movesOf(line);
      start('play');
    }

    function drawList() {
      if (review) return;
      const q = search.value.trim().toLowerCase();
      const shown = family.lines.filter((l) => !q || data.displayName(l).toLowerCase().includes(q) || l.name.toLowerCase().includes(q));
      variations.replaceChildren(...shown.map((l) => {
        const level = levelOf(l);
        return h('button', { class: `list-row ${l === line && !random ? 'current' : ''}`, onclick: () => { select(l); window.scrollTo({ top: 0, behavior: 'smooth' }); } },
          h('strong', {}, data.displayName(l).replace(`${family.fr} : `, '')),
          h('span', { class: 'muted' }, numbered(l.moves.map(sanFr), START)),
          level !== null ? h('span', { class: `level l${level}` }, `${level}/5`) : null);
      }));
    }

    function render() {
      const fen = fenNow();
      const last = ply ? moves[ply - 1] : null;
      const next = mode === 'learn' && ply < moves.length ? moves[ply] : null;
      board.set(fen, {
        lastMove: last ? [last.from, last.to] : undefined,
        movable: mode === 'play' && !finished && myTurn(fen) ? side : null,
        shapes: next ? [{ orig: next.from, dest: next.to, brush: 'green' }] : [],
      });

      const name = data.nameAt(fen);
      title.textContent = review ? 'Révision du jour' : family.fr;
      info.replaceChildren(...[
        h('p', { class: 'coach-title' }, random && !name ? family.fr : data.displayName(random ? name : line)),
        mode === 'learn' && ply === 0 && family?.idea ? h('p', {}, family.idea) : null,
        mode === 'learn'
          ? h('p', { class: 'muted' }, next ? `Coup suivant : ${sanFr(next.san)}` : 'Fin de la variante. Passe à l’entraînement !')
          : h('p', { class: finished ? 'good-text' : 'muted' }, message || `À toi de jouer avec les ${side === 'white' ? 'Blancs' : 'Noirs'}.`),
        ply ? h('p', { class: 'muted line' }, numbered(moves.slice(0, ply).map((m) => sanFr(m.san)), START)) : null,
        review ? h('p', { class: 'muted' }, `${queue.length} à réviser`) : null,
      ].filter(Boolean));

      const b = (label, action, cls = '') => h('button', { class: `btn ${cls}`, onclick: action }, label);
      controls.replaceChildren(...(mode === 'learn' ? [
        b('◀', () => { ply = Math.max(0, ply - 1); render(); }, 'ctl'),
        b('▶', () => { if (ply < moves.length) { ply += 1; soundFor(moves[ply - 1]); render(); } }, 'ctl'),
        b('⇅', () => { side = side === 'white' ? 'black' : 'white'; board.setOrientation(side); render(); }, 'ctl'),
        b('S’entraîner', () => start('play'), 'primary'),
      ] : [
        !finished && b('Indice', hint),
        b(finished && review ? 'Suivante' : 'Recommencer', () => (finished && review ? nextDue() : start('play')), finished ? 'primary' : ''),
        !review && b('Revoir la ligne', () => { if (random) { random = false; moves = movesOf(line); } start('learn'); }),
        !review && b(`Jouer les ${side === 'white' ? 'Noirs' : 'Blancs'}`, () => { side = side === 'white' ? 'black' : 'white'; start('play'); }),
      ]).filter(Boolean));
      drawList();
    }

    if (review && !line) {
      board.destroy();
      page.replaceChildren(h('p', {}, 'Rien à réviser aujourd’hui.'), h('a', { class: 'btn', href: '#ouvertures' }, 'Voir les ouvertures'));
      return;
    }

    page.replaceChildren(
      h('div', { class: 'board-col' },
        h('a', { class: 'back', href: '#ouvertures' }, '‹ Toutes les ouvertures'),
        title, h('div', { class: 'board-row' }, board.el), controls),
      h('div', { class: 'side-col' },
        info,
        review ? null : h('section', { class: 'card' },
          h('button', {
            class: 'btn primary',
            onclick: () => { tree ||= buildTree(); random = true; start('play'); window.scrollTo({ top: 0, behavior: 'smooth' }); },
          }, 'Entraînement au hasard sur toute l’ouverture'),
          search, variations),
      ),
    );
    start(mode);
    cleanup = () => { clearTimeout(timer); board.destroy(); };
  });

  return () => { alive = false; cleanup(); };
}
