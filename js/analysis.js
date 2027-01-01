// Logique d'analyse : chances de gain, classement des coups, précision, niveau estimé.
// Module pur (sans DOM) pour pouvoir être testé avec Node.
import { Chess } from '../vendor/chessjs/chess.js';

export const CLASSES = {
  brilliant: { label: 'Brillant', icon: '!!', color: '#12b5c9' },
  great: { label: 'Très fort', icon: '!', color: '#4d8df6' },
  best: { label: 'Meilleur', icon: '★', color: '#43a047' },
  excellent: { label: 'Excellent', icon: '✓', color: '#7cb342' },
  good: { label: 'Bon', icon: '•', color: '#8d9f7a' },
  book: { label: 'Théorie', icon: '§', color: '#a1887f' },
  forced: { label: 'Forcé', icon: '→', color: '#90a4ae' },
  inaccuracy: { label: 'Imprécision', icon: '?!', color: '#f2b92b' },
  miss: { label: 'Occasion manquée', icon: '✕', color: '#ec6f5c' },
  mistake: { label: 'Erreur', icon: '?', color: '#ef8a24' },
  blunder: { label: 'Gaffe', icon: '??', color: '#d93636' },
};

// Évaluation toujours du point de vue des Blancs : { cp } ou { mate } (mate signé ; 0 = mat sur l'échiquier).
export function winPercent(ev) {
  if (ev.mate !== undefined) {
    if (ev.mate === 0) return ev.winner === 'w' ? 100 : 0;
    return ev.mate > 0 ? 100 : 0;
  }
  const cp = Math.max(-1000, Math.min(1000, ev.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function formatEval(ev) {
  if (!ev) return '';
  if (ev.mate !== undefined) {
    if (ev.mate === 0) return ev.winner === 'w' ? '1-0' : '0-1';
    return `${ev.mate > 0 ? '+' : '−'}M${Math.abs(ev.mate)}`;
  }
  const v = ev.cp / 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`;
}

export function moveAccuracy(winBefore, winAfter) {
  if (winAfter >= winBefore) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * (winBefore - winAfter)) - 3.1669 + 1;
  return Math.max(0, Math.min(100, raw));
}

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

// Gain matériel maximal qu'obtient le camp au trait en échangeant sur une case.
function exchange(chess, square, depth = 0) {
  if (depth > 10) return 0;
  const captures = chess.moves({ verbose: true }).filter((m) => m.to === square && m.captured);
  if (!captures.length) return 0;
  captures.sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  const m = captures[0];
  chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  const gain = VALUE[m.captured] - exchange(chess, square, depth + 1);
  chess.undo();
  return Math.max(0, gain);
}

// Le coup laisse-t-il une pièce (pas un simple pion) en prise avec perte de matériel ?
export function isSacrifice(fenBefore, move) {
  if (move.promotion) return false;
  const chess = new Chess(fenBefore);
  const played = chess.move({ from: move.from, to: move.to });
  const won = played.captured ? VALUE[played.captured] : 0;
  const targets = new Set(
    chess.moves({ verbose: true })
      .filter((m) => m.captured && m.captured !== 'p')
      .map((m) => m.to),
  );
  let worst = 0;
  for (const square of targets) worst = Math.max(worst, exchange(chess, square));
  return worst - won >= 2;
}

/**
 * Classe un coup.
 * ctx : { fenBefore, move, before (éval + best + second), after (éval), inBook, previous (classement précédent), prevMove }
 */
export function classifyMove(ctx) {
  const { fenBefore, move, before, after, inBook, previous, prevMove } = ctx;
  const mover = move.color;
  const pov = (ev) => (mover === 'w' ? winPercent(ev) : 100 - winPercent(ev));
  const winBefore = pov(before.eval);
  const winAfter = pov(after.eval);
  const uci = move.from + move.to + (move.promotion || '');
  const isBest = before.pv?.[0] === uci;
  const loss = isBest ? 0 : Math.max(0, winBefore - winAfter) / 100;
  const result = { winBefore, winAfter, loss, isBest, accuracy: isBest ? 100 : moveAccuracy(winBefore, winAfter) };
  const done = (cls) => ({ ...result, cls });

  if (inBook) return { ...result, cls: 'book', accuracy: 100, loss: 0 };
  if (new Chess(fenBefore).moves().length === 1) return { ...result, cls: 'forced', accuracy: 100, loss: 0 };

  const mates = move.san.endsWith('#');
  if (mates) return done('best');

  if (loss <= 0.02) {
    const secondWin = before.second ? pov(before.second) : null;
    if (winAfter >= 45 && (secondWin === null || secondWin < 97) && isSacrifice(fenBefore, move)) return done('brilliant');
    const recapture = prevMove && prevMove.captured && move.captured && prevMove.to === move.to;
    if (isBest && secondWin !== null && winBefore - secondWin >= 12 && !recapture && winAfter >= 20) return done('great');
    return done(isBest ? 'best' : 'excellent');
  }

  const missedMate = before.eval.mate !== undefined && before.eval.mate !== 0
    && (mover === 'w' ? before.eval.mate > 0 : before.eval.mate < 0)
    && after.eval.mate === undefined;
  const punishable = previous && ['mistake', 'blunder', 'miss'].includes(previous.cls);
  if ((missedMate && winAfter >= 50) || (punishable && loss > 0.1 && winAfter >= 40)) return done('miss');

  if (loss <= 0.05) return done('good');
  if (loss <= 0.1) return done('inaccuracy');
  if (loss <= 0.2) return done('mistake');
  return done('blunder');
}

// Précision d'une partie : moyenne de la moyenne pondérée (positions tendues) et de la moyenne harmonique.
// Le plancher de 10 par coup a été choisi en comparant avec les notes de Chess.com sur 24 parties.
export function gameAccuracy(moves, winsWhite, color) {
  const window = Math.max(2, Math.min(8, Math.floor(moves.length / 10)));
  const weights = moves.map((_, i) => {
    const slice = winsWhite.slice(Math.max(0, i + 2 - window), i + 2);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const std = Math.sqrt(slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length);
    return Math.max(0.5, Math.min(12, std));
  });
  const own = moves.map((m, i) => ({ acc: m.accuracy, w: weights[i], color: m.color })).filter((m) => m.color === color);
  if (!own.length) return null;
  const weighted = own.reduce((a, m) => a + m.acc * m.w, 0) / own.reduce((a, m) => a + m.w, 0);
  const harmonic = own.length / own.reduce((a, m) => a + 1 / Math.max(10, m.acc), 0);
  return (weighted + harmonic) / 2;
}

// Niveau estimé sur cette partie : indication calculée à partir de la perte moyenne en centipions.
export function estimateRating(acpl, playerRating) {
  const fromPlay = 3100 * Math.exp(-0.01 * acpl);
  const value = playerRating ? fromPlay * 0.5 + playerRating * 0.5 : fromPlay;
  return Math.round(Math.max(100, Math.min(3000, value)) / 50) * 50;
}

const toCp = (ev) => (ev.mate !== undefined
  ? ((ev.mate === 0 ? (ev.winner === 'w' ? 1 : -1) : Math.sign(ev.mate)) * 1000)
  : Math.max(-1000, Math.min(1000, ev.cp)));

export function phaseOf(fen, ply) {
  const board = fen.split(' ')[0];
  const material = [...board].reduce((a, c) => a + ({ n: 3, b: 3, r: 5, q: 9 }[c.toLowerCase()] || 0), 0);
  if (material <= 26) return 'endgame';
  return ply < 20 ? 'opening' : 'middlegame';
}

/**
 * Assemble le rapport complet.
 * history : coups verbeux de chess.js ; evals : une entrée par position (history.length + 1) ;
 * inBook(fen) : la position est-elle théorique ?
 */
export function buildReport(history, evals, inBook, ratings = {}) {
  const moves = [];
  let stillBook = true;
  history.forEach((move, i) => {
    stillBook = stillBook && inBook(move.after);
    const info = classifyMove({
      fenBefore: move.before,
      move,
      before: evals[i],
      after: evals[i + 1],
      inBook: stillBook,
      previous: moves[i - 1],
      prevMove: history[i - 1],
    });
    const sign = move.color === 'w' ? 1 : -1;
    const cpl = info.loss === 0 ? 0 : Math.max(0, sign * (toCp(evals[i].eval) - toCp(evals[i + 1].eval)));
    moves.push({ ...info, cpl, color: move.color, phase: phaseOf(move.before, i) });
  });

  const winsWhite = evals.map((e) => winPercent(e.eval));
  const players = {};
  for (const color of ['w', 'b']) {
    const own = moves.filter((m) => m.color === color);
    const counts = Object.fromEntries(Object.keys(CLASSES).map((k) => [k, own.filter((m) => m.cls === k).length]));
    const acpl = own.length ? own.reduce((a, m) => a + Math.min(500, m.cpl), 0) / own.length : 0;
    const phases = {};
    for (const p of ['opening', 'middlegame', 'endgame']) {
      const list = own.filter((m) => m.phase === p);
      phases[p] = list.length ? list.reduce((a, m) => a + m.accuracy, 0) / list.length : null;
    }
    players[color] = {
      accuracy: gameAccuracy(moves, winsWhite, color),
      acpl,
      rating: own.length >= 5 ? estimateRating(acpl, ratings[color]) : null,
      counts,
      phases,
    };
  }
  return { moves, winsWhite, players };
}
