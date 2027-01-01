// Rejouer les positions où l'on s'est trompé dans ses propres parties.
import { Chess } from '../../vendor/chessjs/chess.js';
import { h, sanFr } from '../util.js';
import { Board, EvalBar } from '../board.js';
import { Engine } from '../engine.js';
import { CLASSES, winPercent, formatEval } from '../analysis.js';
import { openMistakes, markSolved } from '../insights.js';
import { explain } from '../explain.js';
import { soundFor, playSound } from '../sound.js';
import { icon } from '../icons.js';

export function mistakesView(root) {
  const queue = openMistakes();
  if (!queue.length) {
    root.append(h('div', { class: 'page narrow' },
      h('h1', {}, 'Tes erreurs'),
      h('p', { class: 'soft section' }, 'Aucune position à retravailler. Analyse quelques parties : les coups ratés apparaîtront ici.'),
      h('p', { class: 'section' }, h('a', { class: 'btn primary', href: '#accueil' }, 'Voir mes parties'))));
    return () => {};
  }

  let alive = true;
  let index = 0;
  let solved = false;
  let shown = false;
  let feedback = null;
  let engine = null;
  let checking = false;
  const board = new Board({ onMove });
  const bar = new EvalBar();
  const coach = h('div', { class: 'lesson-coach panel', role: 'status' });
  const actions = h('div', { class: 'lesson-actions' });
  const title = h('h1', {}, 'Tes erreurs');
  const count = h('p', { class: 'eyebrow' });
  root.append(h('div', { class: 'page trainer lesson' },
    h('div', { class: 'board-col' },
      h('div', { class: 'trainer-head' }, count, title),
      h('div', { class: 'board-row' }, bar.el, board.el)),
    h('div', { class: 'side-col' }, coach, actions)));

  const current = () => queue[index];
  const best = () => {
    const m = current();
    return new Chess(m.fen).move({ from: m.best.slice(0, 2), to: m.best.slice(2, 4), promotion: m.best[4] });
  };

  function render() {
    const m = current();
    const side = m.fen.split(' ')[1] === 'w' ? 'white' : 'black';
    const solution = best();
    board.setOrientation(side);
    board.set(solved ? solution.after : m.fen, {
      lastMove: solved ? [solution.from, solution.to] : undefined,
      movable: solved || checking ? null : side,
      shapes: shown && !solved ? [{ orig: solution.from, dest: solution.to, brush: 'green' }] : [],
    });
    bar.set(winPercent(m.eval), formatEval(m.eval), board.orientation);
    count.textContent = `${index + 1} sur ${queue.length} · ${m.label}`;
    const cls = CLASSES[m.cls];
    coach.replaceChildren(...[
      h('p', { class: 'order' }, solved ? 'Bien trouvé.' : 'Trouve mieux.'),
      h('p', { class: 'why' }, solved
        ? `${sanFr(solution.san)}. ${explain(m.fen, solution)}`
        : `Les ${side === 'white' ? 'Blancs' : 'Noirs'} jouent. Dans la partie, tu avais joué ${sanFr(m.played)}.`),
      h('p', { class: 'coach-title' }, h('span', { class: 'icon', style: `background:${cls.color}` }, cls.icon), h('span', { class: 'text' }, `${sanFr(m.played)} · ${cls.label}`)),
      feedback && !solved ? h('p', { class: 'feedback no' }, feedback) : null,
    ].filter(Boolean));
    actions.replaceChildren(...[
      solved ? null : h('button', { class: 'btn', onclick: () => { shown = true; render(); } }, icon('hint'), 'Voir la solution'),
      h('button', { class: `btn ${solved ? 'primary big' : ''}`, onclick: next }, icon('next'), solved ? 'Position suivante' : 'Passer'),
    ].filter(Boolean));
  }

  function next() {
    index += 1;
    if (index >= queue.length) { location.hash = 'accueil'; return; }
    solved = false;
    shown = false;
    feedback = null;
    render();
  }

  async function onMove(move) {
    const m = current();
    soundFor(move);
    let good = move.from + move.to + (move.promotion || '') === m.best;
    if (!good) {
      // Un autre coup aussi fort est accepté.
      checking = true;
      feedback = 'Je vérifie…';
      render();
      engine ||= new Engine();
      const r = await engine.analyse(move.after, { depth: 13, movetime: 1200, multipv: 1 });
      if (!alive || current() !== m || !r) return;
      checking = false;
      const sign = move.color === 'w' ? 1 : -1;
      good = (sign * (winPercent(m.eval) - winPercent(r.eval))) / 100 <= 0.03;
    }
    if (good) {
      if (!shown) markSolved(m);
      solved = true;
    } else {
      feedback = `${sanFr(move.san)} n’est pas assez fort. Essaie encore.`;
      playSound('wrong');
    }
    render();
  }

  render();
  return () => { alive = false; engine?.quit(); board.destroy(); };
}
