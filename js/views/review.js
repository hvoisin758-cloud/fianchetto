// Analyse : bilan de partie, navigation, variantes, moteur en direct et « Réessayer ».
import { Chess } from '../../vendor/chessjs/chess.js';
import { h, store, settings, saveSettings, sanFr, pvToSan, numbered, toast } from '../util.js';
import { Board, EvalBar } from '../board.js';
import { CLASSES, buildReport, classifyMove, winPercent, formatEval } from '../analysis.js';
import { Engine, analyseGame, STRENGTHS, terminal } from '../engine.js';
import { loadOpenings } from '../openings.js';
import { readPgn, SITES } from '../games.js';
import { soundFor, playSound } from '../sound.js';

const START = new Chess().fen();
const BAD = ['inaccuracy', 'miss', 'mistake', 'blunder'];
const SENTENCE = {
  brilliant: 'est un coup brillant : un sacrifice qui tient',
  great: 'est un coup très fort, le seul à ce niveau',
  best: 'est le meilleur coup',
  excellent: 'est excellent',
  good: 'est un bon coup',
  book: 'est un coup théorique',
  forced: 'est le seul coup possible',
  inaccuracy: 'est une imprécision',
  miss: 'laisse passer une occasion',
  mistake: 'est une erreur',
  blunder: 'est une gaffe',
};
const arrow = (uci, brush) => ({ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush });

function saveAnalysis(id, strength, evals) {
  const all = store.get('analyses', {});
  delete all[id];
  all[id] = { strength, evals };
  const keys = Object.keys(all);
  while (keys.length > 40) delete all[keys.shift()];
  while (!store.set('analyses', all) && keys.length > 1) delete all[keys.shift()];
}

export function reviewView(root, { isGame }) {
  const game = isGame ? store.get('current', null) : null;
  let history = [];
  let startFen = START;
  if (game) {
    try {
      const parsed = readPgn(game.pgn);
      history = parsed.history;
      startFen = parsed.startFen;
    } catch {
      toast('Cette partie n’a pas pu être lue');
    }
  }

  let alive = true;
  let ply = 0;
  let side = []; // variante explorée à partir de ply
  let report = null;
  let evals = null;
  let openings = null;
  let retry = null; // { index, done }
  let liveResult = null;
  let liveAbort = null;
  let liveOn = !game;
  let arrowsOn = settings().arrows;
  let tab = game ? 'bilan' : 'coups';
  const known = new Map(); // évaluations par position, pour classer les variantes
  const analysisAbort = new AbortController();
  const live = new Engine();

  const board = new Board({ onMove: userMove, orientation: game?.me || 'white' });
  const bar = new EvalBar();
  const topPlayer = h('div', { class: 'player' });
  const bottomPlayer = h('div', { class: 'player' });
  const coach = h('div', { class: 'coach card', role: 'status' });
  const engineBox = h('div', { class: 'engine-lines card' });
  const panel = h('div', { class: 'panel-body' });
  const progress = h('div', { class: 'progress card', hidden: true },
    h('span', {}, 'Analyse…'), h('progress', { max: 1, value: 0 }));

  const btn = (label, title, action) => h('button', { class: 'btn ctl', title, 'aria-label': title, onclick: action }, label);
  const engineBtn = btn('Moteur', 'Afficher les meilleurs coups en direct', () => { liveOn = !liveOn; render(); });
  const arrowBtn = btn('➚', 'Flèche du meilleur coup', () => { arrowsOn = !arrowsOn; saveSettings({ arrows: arrowsOn }); render(); });
  const controls = h('div', { class: 'controls' },
    btn('⏮', 'Début', () => go(0)),
    btn('◀', 'Coup précédent', () => step(-1)),
    btn('▶', 'Coup suivant', () => step(1)),
    btn('⏭', 'Fin', () => go(history.length)),
    btn('⇅', 'Retourner l’échiquier', () => { board.flip(); render(); }),
    arrowBtn, engineBtn);

  const tabs = [['bilan', 'Bilan'], ['coups', 'Coups'], ['theorie', 'Ouverture']]
    .filter(([id]) => game || id !== 'bilan')
    .map(([id, label]) => h('button', { class: 'tab', 'data-tab': id, onclick: () => { tab = id; renderPanel(); } }, label));

  root.append(h('div', { class: 'page review' },
    h('div', { class: 'board-col' },
      topPlayer,
      h('div', { class: 'board-row' }, bar.el, board.el),
      bottomPlayer, controls),
    h('div', { class: 'side-col' },
      progress, coach, engineBox,
      h('section', { class: 'card panel' }, h('div', { class: 'tabs' }, tabs), panel)),
  ));

  // ---------- navigation ----------
  const mainFen = (i) => (i === 0 ? startFen : history[i - 1].after);
  const currentFen = () => (side.length ? side.at(-1).after : mainFen(ply));
  const currentMove = () => (side.length ? side.at(-1) : history[ply - 1]);

  function go(i) {
    retry = null;
    side = [];
    ply = Math.max(0, Math.min(history.length, i));
    render();
  }

  function step(delta) {
    retry = null;
    if (side.length && delta < 0) side.pop();
    else if (side.length) return;
    else if (delta > 0 && ply < history.length) { ply += 1; soundFor(history[ply - 1]); }
    else if (delta < 0 && ply > 0) ply -= 1;
    render();
  }

  function userMove(move) {
    soundFor(move);
    if (retry) { checkRetry(move); return; }
    const next = !side.length && history[ply];
    if (next && next.from === move.from && next.to === move.to && next.promotion === move.promotion) ply += 1;
    else {
      side.push(move);
      if (!game) liveOn = true;
    }
    render();
  }

  // ---------- moteur en direct ----------
  function startLive() {
    liveAbort?.abort();
    liveAbort = new AbortController();
    const fen = currentFen();
    liveResult = null;
    const exploring = side.length || !game || retry;
    if (!liveOn && !exploring) return;
    const signal = liveAbort.signal;
    let commented = false;
    const update = (r) => {
      if (!alive || signal.aborted || !r) return;
      liveResult = { fen, ...r };
      known.set(fen, r);
      renderEngine();
      renderEval();
      renderArrows();
      // Classe le coup d’une variante dès que l’évaluation est assez fiable.
      if (side.length && !commented && r.depth >= 12) {
        commented = true;
        renderCoach();
      }
    };
    // La position précédente d'une variante doit être connue pour classer le coup joué.
    const previous = side.length ? side.at(-1).before : null;
    const first = previous && !known.has(previous)
      ? live.analyse(previous, { depth: 14, movetime: 900, multipv: 2, signal }).then((r) => { if (r && !signal.aborted) known.set(previous, r); })
      : Promise.resolve();
    first
      .then(() => live.analyse(fen, { depth: 20, movetime: 5000, multipv: 3, signal, onUpdate: update }))
      .then((r) => {
        update(r);
        if (alive && !signal.aborted && side.length) renderCoach();
      })
      .catch((err) => { if (alive) engineBox.textContent = err.message; });
  }

  const evalAt = () => {
    if (!side.length && evals) return evals[ply];
    const fen = currentFen();
    if (liveResult?.fen === fen) return liveResult;
    const chess = new Chess(fen);
    if (chess.isGameOver()) return terminal(chess);
    return known.get(fen) || null;
  };

  function variationClass() {
    const move = side.at(-1);
    const before = known.get(move.before);
    const after = known.get(move.after) || (new Chess(move.after).isGameOver() ? terminal(new Chess(move.after)) : null);
    if (!before || !after) return null;
    return classifyMove({
      fenBefore: move.before, move, before, after,
      inBook: Boolean(openings?.inBook(move.after)),
      previous: null,
      prevMove: side.at(-2) || history[ply - 1],
    });
  }

  function currentClass() {
    if (side.length) return variationClass();
    return report && ply > 0 ? report.moves[ply - 1] : null;
  }

  // ---------- Réessayer ----------
  function startRetry(index) {
    ply = index;
    side = [];
    retry = { index, message: 'Trouve le meilleur coup.', done: false };
    render();
  }

  async function checkRetry(move) {
    const { index } = retry;
    const before = evals[index];
    retry.message = 'Je vérifie…';
    renderCoach();
    const uci = move.from + move.to + (move.promotion || '');
    let good = uci === before.pv[0];
    if (!good) {
      liveAbort?.abort();
      const r = await live.analyse(move.after, { depth: 14, movetime: 1500, multipv: 1 });
      if (!alive || retry?.index !== index || !r) return;
      const sign = move.color === 'w' ? 1 : -1;
      good = (sign * (winPercent(before.eval) - winPercent(r.eval))) / 100 <= 0.03;
    }
    if (retry?.index !== index) return;
    if (good) {
      retry = { index, done: true, message: `Bravo, ${sanFr(move.san)} est un excellent choix.` };
      board.set(move.after, { lastMove: [move.from, move.to], movable: null, mark: 'best' });
    } else {
      retry.message = `${sanFr(move.san)} n’est pas le meilleur. Essaie encore.`;
      playSound('wrong');
      board.set(move.before, { movable: 'both' });
    }
    renderCoach();
  }

  // ---------- affichage ----------
  function renderPlayers() {
    const fen = currentFen();
    const count = (ch) => [...fen.split(' ')[0]].filter((c) => c === ch).length;
    const value = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    const diff = Object.entries(value).reduce((a, [p, v]) => a + v * (count(p.toUpperCase()) - count(p)), 0);
    const line = (color) => {
      const p = game ? game[color] : { name: color === 'white' ? 'Blancs' : 'Noirs' };
      const advantage = color === 'white' ? diff : -diff;
      const acc = report?.players[color[0]].accuracy;
      return [
        h('span', { class: `pip ${color}` }),
        h('strong', {}, p.name), p.rating ? h('span', { class: 'muted' }, `(${p.rating})`) : null,
        advantage > 0 ? h('span', { class: 'material' }, `+${advantage}`) : null,
        acc != null ? h('span', { class: 'acc' }, acc.toFixed(1)) : null,
      ].filter(Boolean);
    };
    const flipped = board.orientation === 'black';
    topPlayer.replaceChildren(...line(flipped ? 'white' : 'black'));
    bottomPlayer.replaceChildren(...line(flipped ? 'black' : 'white'));
  }

  function renderEval() {
    const ev = evalAt();
    if (ev) bar.set(winPercent(ev.eval), formatEval(ev.eval), board.orientation);
  }

  function renderArrows() {
    if (!arrowsOn || retry) { board.setShapes([]); return; }
    const ev = evalAt();
    const shapes = [];
    if (ev?.pv?.[0]) shapes.push(arrow(ev.pv[0], 'paleBlue'));
    board.setShapes(shapes);
  }

  function renderBoard() {
    const move = currentMove();
    const info = currentClass();
    board.set(currentFen(), {
      lastMove: move ? [move.from, move.to] : undefined,
      movable: retry?.done ? null : 'both',
      badge: info && !retry ? { square: move.to, cls: info.cls } : null,
      mark: info && !retry ? info.cls : null,
    });
    renderArrows();
    renderEval();
  }

  function renderEngine() {
    engineBtn.classList.toggle('active', liveOn);
    arrowBtn.classList.toggle('active', arrowsOn);
    const show = (liveOn || side.length || !game) && !retry;
    engineBox.hidden = !show;
    if (!show) return;
    const fen = currentFen();
    if (new Chess(fen).isGameOver()) { engineBox.replaceChildren(h('p', { class: 'muted' }, 'Partie terminée dans cette position.')); return; }
    if (liveResult?.fen !== fen) { engineBox.replaceChildren(h('p', { class: 'muted' }, 'Stockfish réfléchit…')); return; }
    engineBox.replaceChildren(
      h('div', { class: 'engine-head' }, h('span', {}, 'Meilleurs coups'), h('span', { class: 'muted' }, `profondeur ${liveResult.depth}`)),
      ...liveResult.lines.map((l) => h('button', {
        class: 'engine-line',
        title: 'Jouer ce coup',
        onclick: () => {
          const chess = new Chess(fen);
          const u = l.pv[0];
          userMove(chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }));
        },
      }, h('span', { class: `eval-chip ${winPercent(l.eval) >= 50 ? 'white' : 'black'}` }, formatEval(l.eval)),
      h('span', {}, numbered(pvToSan(Chess, fen, l.pv, 9), fen)))),
    );
  }

  function renderCoach() {
    const move = currentMove();
    const parts = [];
    if (retry) {
      parts.push(h('p', { class: 'coach-title' }, retry.message),
        h('div', { class: 'row' },
          !retry.done && h('button', {
            class: 'btn small',
            onclick: () => {
              const best = evals[retry.index].pv[0];
              board.setShapes([arrow(best, 'green')]);
            },
          }, 'Voir la solution'),
          h('button', { class: 'btn small primary', onclick: () => go(retry.index + 1) }, 'Revenir à la partie')));
    } else if (!move) {
      parts.push(h('p', { class: 'coach-title' }, game ? 'Début de la partie' : 'Échiquier libre'),
        h('p', { class: 'muted' }, game ? 'Avance avec ▶ ou les flèches du clavier.' : 'Joue les coups des deux camps : Stockfish commente en direct.'));
    } else {
      const info = currentClass();
      const before = side.length ? known.get(move.before) : evals?.[ply - 1];
      const san = sanFr(move.san);
      if (info) {
        const cls = CLASSES[info.cls];
        parts.push(h('p', { class: 'coach-title' },
          h('span', { class: 'icon', style: `background:${cls.color}` }, cls.icon),
          `${san} ${SENTENCE[info.cls]}`,
          evalAt() && h('span', { class: 'eval-chip' }, formatEval(evalAt().eval))));
        const best = before?.pv?.length ? pvToSan(Chess, move.before, before.pv, 7) : [];
        const uci = move.from + move.to + (move.promotion || '');
        if (best.length && before.pv[0] !== uci && !['book', 'forced'].includes(info.cls)) {
          parts.push(h('p', {}, 'Meilleur coup : ', h('strong', {}, best[0])),
            h('p', { class: 'muted line' }, numbered(best, move.before)));
        }
        const reply = evalAt()?.pv;
        if (BAD.includes(info.cls) && reply?.length) {
          parts.push(h('p', { class: 'muted line' }, `Suite adverse : ${numbered(pvToSan(Chess, currentFen(), reply, 6), currentFen())}`));
        }
        if (!side.length && BAD.includes(info.cls)) {
          parts.push(h('div', { class: 'row' }, h('button', { class: 'btn small primary', onclick: () => startRetry(ply - 1) }, '↺ Réessayer')));
        }
      } else {
        parts.push(h('p', { class: 'coach-title' }, san));
      }
      if (side.length) {
        parts.push(h('p', { class: 'muted' }, `Variante : ${numbered(side.map((m) => sanFr(m.san)), side[0].before)}`),
          game && h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => go(ply) }, 'Revenir à la partie')));
      }
    }
    const name = openingName();
    if (name) parts.push(h('p', { class: 'opening-name' }, name));
    coach.replaceChildren(...parts.filter(Boolean));
  }

  function openingName() {
    if (!openings) return '';
    const fens = [startFen, ...history.slice(0, ply).map((m) => m.after), ...side.map((m) => m.after)];
    for (let i = fens.length - 1; i >= 0; i -= 1) {
      const line = openings.nameAt(fens[i]);
      if (line) return `${line.eco} · ${openings.displayName(line)}`;
    }
    return '';
  }

  function graph() {
    const W = 320;
    const H = 90;
    const n = report.winsWhite.length - 1 || 1;
    const x = (i) => (i / n) * W;
    const y = (w) => H - (w / 100) * H;
    const points = report.winsWhite.map((w, i) => `${x(i).toFixed(1)},${y(w).toFixed(1)}`).join(' ');
    const dots = report.moves
      .map((m, i) => (['brilliant', 'great', 'miss', 'mistake', 'blunder'].includes(m.cls)
        ? `<circle cx="${x(i + 1)}" cy="${y(report.winsWhite[i + 1])}" r="3.2" fill="${CLASSES[m.cls].color}"/>` : ''))
      .join('');
    const el = h('div', { class: 'graph' });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Évolution de l’évaluation">
      <rect width="${W}" height="${H}" class="graph-bg"/>
      <polygon points="0,${H} ${points} ${W},${H}" class="graph-area"/>
      <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="graph-mid"/>
      <line x1="${x(ply)}" x2="${x(ply)}" y1="0" y2="${H}" class="graph-cursor"/>
      ${dots}</svg>`;
    el.addEventListener('click', (e) => {
      const r = el.getBoundingClientRect();
      go(Math.round(((e.clientX - r.left) / r.width) * n));
    });
    return el;
  }

  function summary() {
    if (!history.length) return [h('p', { class: 'muted' }, 'Aucun coup à analyser.')];
    if (!report) return [h('p', { class: 'muted' }, 'Le bilan apparaît dès que l’analyse est terminée.')];
    const { w, b } = report.players;
    const pct = (v) => (v == null ? '—' : v.toFixed(1));
    const row = (label, a, c, cls = '') => h('div', { class: `stat-row ${cls}` }, h('span', {}, a), h('span', { class: 'stat-label' }, label), h('span', {}, c));
    const jump = (color, cls) => () => {
      const hits = report.moves.map((m, i) => (m.color === color && m.cls === cls ? i + 1 : 0)).filter(Boolean);
      if (hits.length) go(hits.find((i) => i > ply) ?? hits[0]);
    };
    const strength = settings().strength;
    const cached = store.get('analyses', {})[game.id]?.strength;
    return [
      graph(),
      row('', game.white.name, game.black.name, 'head'),
      row('Précision', pct(w.accuracy), pct(b.accuracy), 'big'),
      row('Niveau estimé', w.rating ?? '—', b.rating ?? '—', 'big'),
      game.accuracies && row('Précision Chess.com', pct(game.accuracies.white), pct(game.accuracies.black)),
      ...Object.entries(CLASSES).map(([key, cls]) => row(
        h('span', {}, h('span', { class: 'icon', style: `background:${cls.color}` }, cls.icon), cls.label),
        h('button', { class: 'count', style: `color:${cls.color}`, onclick: jump('w', key) }, w.counts[key]),
        h('button', { class: 'count', style: `color:${cls.color}`, onclick: jump('b', key) }, b.counts[key]),
      )),
      row('Ouverture', pct(w.phases.opening), pct(b.phases.opening)),
      row('Milieu de jeu', pct(w.phases.middlegame), pct(b.phases.middlegame)),
      row('Finale', pct(w.phases.endgame), pct(b.phases.endgame)),
      h('p', { class: 'muted small' }, 'Calculs de Fianchetto avec Stockfish. Ils sont proches mais pas identiques à ceux de Chess.com ; le niveau estimé est indicatif.'),
      cached && cached !== strength && h('button', { class: 'btn small', onclick: () => analyse(true) }, `Réanalyser en mode ${STRENGTHS[strength].label}`),
      game.url && h('a', { class: 'muted small', href: game.url, target: '_blank', rel: 'noopener' }, `Voir sur ${SITES[game.site]}`),
    ].filter(Boolean);
  }

  function moveList() {
    const moves = side.length && !game ? side : history;
    if (!moves.length) return [h('p', { class: 'muted' }, 'Aucun coup pour l’instant.')];
    const rows = [];
    const offset = moves[0].color === 'b' ? 1 : 0;
    const first = Number(moves[0].before.split(' ')[5]);
    const cell = (i) => {
      const m = moves[i];
      if (!m) return h('span', {});
      const info = moves === history ? report?.moves[i] : null;
      const current = moves === history ? !side.length && ply === i + 1 : side.length === i + 1;
      return h('button', {
        class: `move ${current ? 'current' : ''}`,
        onclick: () => {
          if (moves === history) go(i + 1);
          else { side = side.slice(0, i + 1); render(); }
        },
      }, info && h('span', { class: 'icon', style: `background:${CLASSES[info.cls].color}` }, CLASSES[info.cls].icon), sanFr(m.san));
    };
    for (let i = -offset, n = first; i < moves.length; i += 2, n += 1) {
      rows.push(h('div', { class: 'move-row' }, h('span', { class: 'muted' }, `${n}.`), cell(i), cell(i + 1)));
    }
    return [h('div', { class: 'moves' }, rows)];
  }

  function theory() {
    if (!openings) return [h('p', { class: 'muted' }, 'Chargement…')];
    const list = openings.continuations(currentFen());
    return [
      h('p', { class: 'muted' }, list.length ? 'Coups théoriques dans cette position :' : 'Cette position sort de la théorie connue.'),
      ...list.map(({ move, line }) => h('button', {
        class: 'list-row',
        onclick: () => userMove(move),
      }, h('strong', {}, sanFr(move.san)), h('span', { class: 'muted' }, line ? openings.displayName(line) : ''))),
    ];
  }

  function renderPanel() {
    for (const t of tabs) t.classList.toggle('active', t.dataset.tab === tab);
    panel.replaceChildren(...(tab === 'bilan' ? summary() : tab === 'coups' ? moveList() : theory()));
    panel.querySelector('.move.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function render() {
    startLive();
    renderBoard();
    renderPlayers();
    renderCoach();
    renderEngine();
    renderPanel();
  }

  // ---------- analyse complète ----------
  function apply(list) {
    evals = list;
    report = buildReport(history, evals, (fen) => openings.inBook(fen), { w: game.white.rating, b: game.black.rating });
    history.forEach((m, i) => known.set(m.before, evals[i]));
    known.set(history.at(-1).after, evals.at(-1));
  }

  async function analyse(force = false) {
    if (!game || !history.length) return;
    const cached = store.get('analyses', {})[game.id];
    if (!force && cached?.evals?.length === history.length + 1) {
      apply(cached.evals);
      render();
      return;
    }
    const strength = settings().strength;
    progress.hidden = false;
    try {
      const fens = [startFen, ...history.map((m) => m.after)];
      const list = await analyseGame(fens, strength, (done, total) => {
        progress.querySelector('progress').value = done / total;
        progress.querySelector('span').textContent = `Analyse en mode ${STRENGTHS[strength].label} : position ${done} / ${total}`;
      }, analysisAbort.signal);
      if (!alive || !list) return;
      saveAnalysis(game.id, strength, list);
      apply(list);
      progress.hidden = true;
      render();
    } catch (err) {
      progress.querySelector('span').textContent = `Analyse impossible : ${err.message}`;
    }
  }

  const onKey = (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowUp') go(0);
    else if (e.key === 'ArrowDown') go(history.length);
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', onKey);

  render();
  loadOpenings().then((data) => {
    if (!alive) return;
    openings = data;
    render();
    analyse();
  });

  return () => {
    alive = false;
    analysisAbort.abort();
    liveAbort?.abort();
    live.quit();
    board.destroy();
    document.removeEventListener('keydown', onKey);
  };
}
