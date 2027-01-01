// Ce que l'on retient d'une analyse : précision, erreurs à retravailler, ouvertures jouées.
import { store } from './util.js';

const BAD = ['mistake', 'blunder', 'miss'];

export function saveAnalysis(game, strength, history, evals, report) {
  const me = game.me[0];
  const mistakes = report.moves
    .map((m, i) => (m.color === me && BAD.includes(m.cls) && evals[i].pv?.[0]
      ? { fen: history[i].before, played: history[i].san, best: evals[i].pv[0], eval: evals[i].eval, cls: m.cls } : null))
    .filter(Boolean);
  const all = store.get('analyses', {});
  delete all[game.id];
  all[game.id] = {
    strength, evals, mistakes,
    acc: { w: report.players.w.accuracy, b: report.players.b.accuracy },
    label: `${game.white.name} – ${game.black.name}`,
  };
  const keys = Object.keys(all);
  while (keys.length > 40) delete all[keys.shift()];
  while (!store.set('analyses', all) && keys.length > 1) delete all[keys.shift()];
}

const solvedKey = (m) => `${m.fen} ${m.played}`;
export function openMistakes() {
  const solved = new Set(store.get('solved', []));
  return Object.values(store.get('analyses', {})).reverse()
    .flatMap((a) => (a.mistakes || []).map((m) => ({ ...m, label: a.label })))
    .filter((m) => !solved.has(solvedKey(m)));
}
export function markSolved(mistake) {
  store.set('solved', [...new Set([...store.get('solved', []), solvedKey(mistake)])].slice(-600));
}
