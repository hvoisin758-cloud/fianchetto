// Leçon guidée : découvrir avec la flèche, répéter, vérifier, puis continuer contre Stockfish.
import { Chess } from '../../vendor/chessjs/chess.js';
import { h, sanFr, numbered } from '../util.js';
import { Board, EvalBar } from '../board.js';
import { Engine, terminal } from '../engine.js';
import { CLASSES, classifyMove, winPercent, formatEval } from '../analysis.js';
import { loadOpenings, epd } from '../openings.js';
import { record, markDay, dueLines, DAYS, levelOf } from '../progress.js';
import { courseById, sans, notes, COURSES } from '../courses.js';
import { explain } from '../explain.js';
import { familyTree, extend, chapters } from '../lines.js';
import { soundFor, playSound } from '../sound.js';
import { segmented } from '../ui.js';
import { icon } from '../icons.js';
import { familySlug } from './openings.js';

const START = new Chess().fen();
const STAGES = [['discover', 'Découvrir'], ['repeat', 'Répéter'], ['test', 'Vérifier']];
const LEVELS = { facile: { label: 'Facile', skill: 2, depth: 6 }, moyen: { label: 'Moyen', skill: 8, depth: 9 }, fort: { label: 'Fort', skill: 20, depth: 14 } };
const colorName = (side) => (side === 'white' ? 'Blancs' : 'Noirs');

/** Transforme l'adresse demandée en leçon(s). */
function queueFor(data, route) {
  if (route.review) {
    return dueLines().map((d) => ({ name: d.name, moves: d.moves, side: d.side, back: '#ouvertures', review: true }));
  }
  if (route.course) {
    const c = courseById(route.course);
    if (!c) return [];
    const next = COURSES[(COURSES.indexOf(c) + 1) % COURSES.length];
    return [{ name: c.title, idea: c.text, moves: sans(c), notes: notes(c), side: c.side, back: '#ouvertures', next: `#cours-${next.id}` }];
  }
  const family = data.families.find((f) => familySlug(f.key) === route.slug);
  if (!family) return [];
  const back = `#ouverture-${route.slug}`;
  if (route.random) return [{ name: family.fr, idea: family.idea, moves: [], side: family.side, back, random: family }];
  const line = data.lines[Number(route.line)];
  if (!line) return [];
  const order = chapters(family).flatMap((c) => c.items.map((i) => i.line));
  const after = order[(order.indexOf(line) + 1) % order.length];
  return [{
    name: data.displayName(line), idea: family.idea, moves: extend(family, line.moves), key: line.moves,
    side: family.side, back, next: `#ligne-${route.slug}-${after.id}`,
  }];
}

export function lessonView(root, route) {
  let alive = true;
  let cleanup = () => {};
  const page = h('div', { class: 'page trainer lesson' }, h('p', { class: 'muted' }, 'Chargement…'));
  root.append(page);

  loadOpenings().then((data) => {
    if (!alive) return;
    const queue = queueFor(data, route);
    if (!queue.length) {
      page.replaceChildren(h('div', {}, h('p', {}, route.review ? 'Rien à réviser aujourd’hui.' : 'Leçon introuvable.'),
        h('p', {}, h('a', { class: 'btn', href: '#ouvertures' }, 'Voir les ouvertures'))));
      return;
    }
    cleanup = run(page, data, queue);
  });

  return () => { alive = false; cleanup(); };
}

function run(page, data, queue) {
  let alive = true;
  let item;
  let moves; // coups chess.js de la ligne
  let side;
  let stage;
  let ply;
  let errors;
  let tries;
  let hint;
  let feedback;
  let done;
  let timer;
  // Partie libre contre Stockfish après la leçon.
  let spar = null;
  let opponent = null;
  let judge = null;
  let level = 'moyen';

  const board = new Board({ onMove: userMove });
  const bar = new EvalBar();
  bar.el.hidden = true;
  const title = h('h1', {});
  const back = h('a', { class: 'back' }, icon('back'), 'Retour');
  const track = h('i', {});
  const stages = h('div', { class: 'stages' });
  const coach = h('div', { class: 'lesson-coach panel', role: 'status' });
  const actions = h('div', { class: 'lesson-actions' });
  page.replaceChildren(
    h('div', { class: 'board-col' },
      h('div', { class: 'trainer-head' }, back, title, stages, h('div', { class: 'track' }, track)),
      h('div', { class: 'board-row' }, bar.el, board.el)),
    h('div', { class: 'side-col' }, coach, actions),
  );

  function load(next) {
    item = next;
    side = item.side;
    const chess = new Chess();
    moves = item.moves.map((san) => chess.move(san));
    back.href = item.back;
    board.setOrientation(side);
    start(item.review || item.random ? 'test' : 'discover');
  }

  function start(which) {
    clearTimeout(timer);
    leaveSpar();
    stage = which;
    ply = 0;
    errors = 0;
    tries = 0;
    hint = 0;
    done = false;
    feedback = null;
    if (item.random) moves = [];
    render();
    auto();
  }

  const fenNow = () => (ply === 0 ? START : moves[ply - 1].after);
  const mine = (fen) => (fen.split(' ')[1] === 'w') === (side === 'white');
  // Coups acceptés : la ligne, ou toute la théorie de la famille en mode hasard.
  const expected = () => {
    if (item.random) return [...(familyTree(item.random).get(epd(fenNow()))?.keys() ?? [])];
    return ply < moves.length ? [moves[ply].san] : [];
  };
  const noteFor = (i) => item.notes?.[i] ?? explain(moves[i].before, moves[i]);

  // Joue les coups adverses et détecte la fin de la ligne.
  function auto() {
    if (done || spar) return;
    const options = expected();
    if (!options.length) { finishStage(); return; }
    const fen = fenNow();
    if (mine(fen)) return;
    timer = setTimeout(() => {
      if (!alive) return;
      let move;
      if (item.random) {
        const entries = [...familyTree(item.random).get(epd(fen))];
        let roll = Math.random() * entries.reduce((a, [, n]) => a + n, 0);
        const [san] = entries.find(([, n]) => (roll -= n) < 0) || entries[0];
        move = new Chess(fen).move(san);
        moves = [...moves.slice(0, ply), move];
      } else move = moves[ply];
      ply += 1;
      soundFor(move);
      render();
      auto();
    }, stage === 'discover' ? 850 : 500);
  }

  function userMove(move) {
    if (spar) { sparMove(move); return; }
    if (!expected().includes(move.san)) {
      tries += 1;
      if (stage !== 'discover') errors += 1;
      feedback = { ok: false, text: stage === 'discover' ? `${sanFr(move.san)} n’est pas le coup de la leçon. Suis la flèche.` : `${sanFr(move.san)} n’est pas le bon coup. Réessaie.` };
      playSound('wrong');
      board.el.classList.remove('shake');
      requestAnimationFrame(() => board.el.classList.add('shake'));
      render();
      return;
    }
    if (item.random) moves = [...moves.slice(0, ply), move];
    ply += 1;
    tries = 0;
    hint = 0;
    feedback = { ok: true, text: `${sanFr(move.san)} : exact.` };
    soundFor(move);
    render();
    auto();
  }

  function finishStage() {
    done = true;
    if (stage === 'test') {
      markDay();
      const line = item.random ? data.nameAt(fenNow()) : { moves: item.key || item.moves };
      if (line) {
        const name = item.random ? data.displayName(line) : item.name;
        const box = record(line, errors === 0, { side, name });
        feedback = errors === 0
          ? { ok: true, text: `Ligne réussie sans erreur. Prochaine révision dans ${DAYS[box]} jour${DAYS[box] > 1 ? 's' : ''}.` }
          : { ok: false, text: `Terminé avec ${errors} erreur${errors > 1 ? 's' : ''}. Elle reviendra dans tes révisions.` };
      }
    }
    render();
    requestAnimationFrame(() => actions.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  function showHint() {
    hint += 1;
    if (stage === 'test' && hint === 1) errors += 1;
    render();
  }

  function shapes() {
    const san = expected()[0];
    if (done || !san || !mine(fenNow())) return [];
    const m = new Chess(fenNow()).move(san);
    const arrow = [{ orig: m.from, dest: m.to, brush: 'green' }];
    if (stage === 'discover') return arrow;
    if (hint >= 2 || tries >= (stage === 'repeat' ? 1 : 2)) return arrow;
    return hint === 1 ? [{ orig: m.from, brush: 'green' }] : [];
  }

  function render() {
    if (spar) { renderSpar(); return; }
    const fen = fenNow();
    const last = ply ? moves[ply - 1] : null;
    bar.el.hidden = true;
    board.set(fen, {
      lastMove: last ? [last.from, last.to] : undefined,
      movable: !done && mine(fen) ? side : null,
      shapes: shapes(),
    });
    title.textContent = item.name;
    const total = item.random ? 0 : moves.length;
    track.style.width = `${total ? (ply / total) * 100 : 0}%`;
    track.parentElement.hidden = !total;
    const current = STAGES.findIndex(([k]) => k === stage);
    stages.replaceChildren(...STAGES.map(([k, label], i) => h('span', { class: i === current ? 'on' : i < current ? 'done' : '' }, `${i + 1} · ${label}`)));
    stages.hidden = Boolean(item.random || item.review);
    renderCoach();
    renderActions();
  }

  function renderCoach() {
    const parts = [];
    const fen = fenNow();
    const lastTheirs = ply && mine(fen) ? moves[ply - 1] : null;
    if (done) {
      const heading = stage === 'discover' ? 'Tu as vu toute la ligne.' : stage === 'repeat' ? 'Répétition terminée.' : errors ? 'Presque.' : 'Maîtrisée.';
      parts.push(h('p', { class: 'order' }, heading),
        h('p', { class: 'why' }, stage === 'discover' ? 'Rejoue-la maintenant sans la flèche.' : stage === 'repeat' ? 'Dernière étape : de mémoire, sans aide.' : feedback?.text || 'Fin de la théorie connue.'),
        h('p', { class: 'movelist-inline' }, numbered(moves.slice(0, ply).map((m) => sanFr(m.san)), START)));
    } else if (mine(fen) && expected().length) {
      const san = expected()[0];
      if (stage === 'discover') {
        parts.push(h('p', { class: 'order' }, 'Joue', h('span', { class: 'chip-move' }, sanFr(san))),
          h('p', { class: 'why' }, noteFor(ply)));
      } else {
        const shown = hint >= 2 || tries >= (stage === 'repeat' ? 1 : 2);
        parts.push(h('p', { class: 'order' }, shown ? ['Le coup était', h('span', { class: 'chip-move' }, sanFr(san))] : 'À toi. Quel coup ?'),
          shown && !item.random ? h('p', { class: 'why' }, noteFor(ply)) : h('p', { class: 'why' }, `Tu joues les ${colorName(side)}.`));
      }
    } else {
      parts.push(h('p', { class: 'order' }, `Les ${colorName(side === 'white' ? 'black' : 'white')} jouent…`));
    }
    if (!done && feedback) parts.push(h('p', { class: `feedback ${feedback.ok ? 'ok' : 'no'}` }, feedback.text));
    if (!done && lastTheirs) {
      parts.push(h('p', { class: 'heard' }, h('strong', {}, `Ton adversaire a joué ${sanFr(lastTheirs.san)}. `), noteFor(ply - 1)));
    }
    if (ply === 0 && stage === 'discover' && item.idea) parts.push(h('p', { class: 'heard' }, h('strong', {}, 'Le plan. '), item.idea));
    coach.replaceChildren(...parts.filter(Boolean));
  }

  const button = (name, label, action, cls = '') => h('button', { class: `btn ${cls}`, onclick: action }, name ? icon(name) : null, label);

  function renderActions() {
    let list;
    if (!done) {
      list = [
        stage === 'discover' ? null : button('hint', 'Indice', showHint),
        button('retry', 'Recommencer', () => start(stage)),
        stage === 'discover' || item.random || item.review ? null : button(null, 'Revoir la flèche', () => start('discover'), 'ghost'),
      ];
    } else if (stage === 'discover') list = [button('next', 'Répéter sans aide', () => start('repeat'), 'primary big')];
    else if (stage === 'repeat') list = [button('next', 'Vérifier de mémoire', () => start('test'), 'primary big'), button('retry', 'Répéter encore', () => start('repeat'))];
    else {
      list = [
        queue.length > 1 ? button('next', `Suivante (${queue.length - 1})`, () => { queue.shift(); load(queue[0]); }, 'primary big')
          : item.next ? h('a', { class: 'btn primary big', href: item.next }, icon('next'), 'Ligne suivante')
            : h('a', { class: 'btn primary big', href: item.back }, icon('check'), 'Terminé'),
        button('engine', 'Continuer contre Stockfish', enterSpar, 'big'),
        button('retry', 'Refaire', () => start('test')),
      ];
    }
    actions.replaceChildren(...list.filter(Boolean));
  }

  // ---------- suite de la partie contre Stockfish ----------
  function leaveSpar() {
    spar = null;
    board.setBadge(null);
  }

  function enterSpar() {
    opponent ||= new Engine();
    judge ||= new Engine();
    opponent.option('Skill Level', LEVELS[level].skill);
    const start_ = fenNow();
    spar = { start: start_, fen: start_, history: [], busy: false, note: null, best: null, eval: null };
    evaluate(start_).then(() => reply());
    render();
  }

  async function assess(fen) {
    const chess = new Chess(fen);
    return chess.isGameOver() ? terminal(chess) : judge.analyse(fen, { depth: 13, movetime: 900, multipv: 2 });
  }

  async function evaluate(fen) {
    const game = spar;
    const result = await assess(fen);
    if (alive && spar === game && result) { spar.eval = result; render(); }
    return result;
  }

  // Coup de l'ordinateur lorsque c'est à lui de jouer.
  async function reply() {
    const game = spar;
    if (!game || mine(game.fen) || new Chess(game.fen).isGameOver()) return;
    game.busy = true;
    render();
    const result = await opponent.analyse(game.fen, { depth: LEVELS[level].depth, movetime: 1200, multipv: 1 });
    if (!alive || spar !== game || !result?.best) return;
    const chess = new Chess(game.fen);
    const u = result.best;
    const move = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    game.fen = move.after;
    game.history.push(move);
    game.busy = false;
    soundFor(move);
    render();
    evaluate(game.fen);
  }

  async function sparMove(move) {
    const game = spar;
    const before = game.eval;
    game.fen = move.after;
    game.history.push(move);
    game.busy = true;
    game.note = null;
    soundFor(move);
    render();
    const after = await assess(move.after);
    if (!alive || spar !== game || !after) return;
    if (before) {
      game.eval = after;
      const info = classifyMove({ fenBefore: move.before, move, before, after, inBook: data.inBook(move.after), previous: null, prevMove: game.history.at(-2) });
      const best = before.pv?.[0] && !info.isBest ? new Chess(move.before).move({ from: before.pv[0].slice(0, 2), to: before.pv[0].slice(2, 4), promotion: before.pv[0][4] }) : null;
      game.note = { move, cls: info.cls, best };
    }
    render();
    reply();
  }

  function renderSpar() {
    const last = spar.history.at(-1);
    const over = new Chess(spar.fen).isGameOver();
    bar.el.hidden = false;
    if (spar.eval) bar.set(winPercent(spar.eval.eval), formatEval(spar.eval.eval), board.orientation);
    const note = spar.note;
    board.set(spar.fen, {
      lastMove: last ? [last.from, last.to] : undefined,
      movable: !over && !spar.busy && mine(spar.fen) ? side : null,
      badge: note && note.move === last ? { square: note.move.to, cls: note.cls } : null,
    });
    stages.hidden = true;
    track.parentElement.hidden = true;
    const parts = [h('p', { class: 'order' }, over ? 'Partie terminée.' : spar.busy || !mine(spar.fen) ? 'Stockfish réfléchit…' : 'Continue la partie.')];
    if (note) {
      const cls = CLASSES[note.cls];
      parts.push(h('p', { class: 'coach-title' }, h('span', { class: 'icon', style: `background:${cls.color}` }, cls.icon), h('span', { class: 'text' }, `${sanFr(note.move.san)} · ${cls.label}`)));
      if (note.best && !['book', 'best', 'forced', 'excellent', 'great', 'brilliant'].includes(note.cls)) parts.push(h('p', { class: 'why' }, `Mieux : ${sanFr(note.best.san)}. ${explain(note.move.before, note.best)}`));
    } else parts.push(h('p', { class: 'why' }, 'La théorie est finie : applique le plan. Chacun de tes coups est noté.'));
    coach.replaceChildren(...parts);
    actions.replaceChildren(
      segmented(Object.entries(LEVELS).map(([k, v]) => [k, v.label]), level, (v) => { level = v; opponent.option('Skill Level', LEVELS[v].skill); }, 'Niveau de l’ordinateur'),
      button('retry', 'Recommencer d’ici', () => { spar = { ...spar, fen: spar.start, history: [], note: null, busy: false }; evaluate(spar.fen).then(() => reply()); render(); }),
      button('back', 'Retour à la leçon', () => { leaveSpar(); render(); }),
    );
  }

  load(queue[0]);
  return () => {
    alive = false;
    clearTimeout(timer);
    opponent?.quit();
    judge?.quit();
    board.destroy();
  };
}
