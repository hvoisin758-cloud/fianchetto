import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chessjs/chess.js';
import { winPercent, moveAccuracy, classifyMove, isSacrifice, formatEval, buildReport } from '../js/analysis.js';

const play = (sans, fen) => {
  const chess = new Chess(fen);
  sans.split(' ').forEach((s) => chess.move(s));
  return chess.history({ verbose: true });
};
const cp = (v) => ({ cp: v });
const ctx = (move, best, after, extra = {}) => ({
  fenBefore: move.before,
  move,
  before: { eval: cp(best), second: cp(best - 30), pv: ['a2a3'] },
  after: { eval: cp(after) },
  inBook: false,
  ...extra,
});

test('chances de gain et précision', () => {
  assert.equal(winPercent(cp(0)), 50);
  assert.ok(winPercent(cp(300)) > 70);
  assert.equal(winPercent({ mate: -3 }), 0);
  assert.equal(winPercent({ mate: 0, winner: 'w' }), 100);
  assert.equal(moveAccuracy(50, 60), 100);
  assert.ok(moveAccuracy(80, 30) < 15);
  assert.equal(formatEval(cp(-125)), '−1.25');
  assert.equal(formatEval({ mate: 2 }), '+M2');
});

test('gaffe, bon coup, théorie, point de vue des Noirs', () => {
  const [w, b] = play('e4 e5');
  assert.equal(classifyMove(ctx(w, 30, -400)).cls, 'blunder');
  assert.equal(classifyMove(ctx(w, 30, 25)).cls, 'excellent');
  assert.equal(classifyMove(ctx(w, 30, -10)).cls, 'good');
  assert.equal(classifyMove(ctx(w, 30, -400, { inBook: true })).cls, 'book');
  // Pour les Noirs, une évaluation qui monte est mauvaise.
  assert.equal(classifyMove(ctx(b, 0, 500)).cls, 'blunder');
});

test('occasion manquée après une erreur adverse', () => {
  const [w] = play('e4');
  assert.equal(classifyMove(ctx(w, 400, 20, { previous: { cls: 'blunder' } })).cls, 'miss');
});

test('sacrifice détecté, échange égal ignoré', () => {
  // Fxf7+ donne le fou contre un pion.
  const italian = play('e4 e5 Bc4 Nc6 Nf3 Nf6 Bxf7+');
  const sac = italian.at(-1);
  assert.equal(isSacrifice(sac.before, sac), true);
  const exchange = play('e4 d5 exd5').at(-1);
  assert.equal(isSacrifice(exchange.before, exchange), false);
  const quiet = play('e4 e5 Nf3').at(-1);
  assert.equal(isSacrifice(quiet.before, quiet), false);
});

test('rapport complet avec mat', () => {
  const history = play('f3 e5 g4 Qh4#');
  const e = (v, uci) => ({ eval: cp(v), second: cp(v), pv: [uci] });
  const evals = [e(20, 'e2e4'), e(-80, 'e7e5'), e(-60, 'd2d4'), { eval: { mate: -1 }, pv: ['d8h4'] }, { eval: { mate: 0, winner: 'b' }, pv: [] }];
  const report = buildReport(history, evals, () => false);
  assert.equal(report.moves[2].cls, 'blunder');
  assert.equal(report.moves[3].cls, 'best');
  assert.ok(report.players.b.accuracy > report.players.w.accuracy);
});
