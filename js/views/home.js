// Accueil : dernière partie, statistiques, liste filtrable et comptes connectés.
import { h, store, toast } from '../util.js';
import { accounts, saveAccounts, refreshGames, fetchAccount, fromPgn, readPgn, SITES } from '../games.js';
import { loadOpenings } from '../openings.js';
import { miniBoard, segmented } from '../ui.js';
import { familyOf } from '../openings.js';
import { familySlug } from './openings.js';
import { saveAnalysis, openMistakes } from '../insights.js';
import { analyseGame } from '../engine.js';
import { buildReport } from '../analysis.js';
import { settings } from '../util.js';
import { icon } from '../icons.js';

const CADENCE = { ultraBullet: 'bullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'rapid', daily: 'daily', correspondence: 'daily' };
const LABEL = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapide', daily: 'Différé' };
const RESULT = { win: ['V', 'Victoire'], loss: ['D', 'Défaite'], draw: ['N', 'Nulle'] };

export function outcome(game) {
  if (game.result !== '1-0' && game.result !== '0-1') return 'draw';
  return (game.result === '1-0') === (game.me === 'white') ? 'win' : 'loss';
}

const when = (ms) => new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function openGame(game) {
  store.set('current', game);
  location.hash = `analyse-${game.id.replace(/[^a-zA-Z0-9]/g, '-')}`;
}

// Position finale et coups, calculés une seule fois par partie.
const cache = new Map();
function parsed(game) {
  if (!cache.has(game.id)) {
    try {
      const { history } = readPgn(game.pgn);
      cache.set(game.id, { fen: history.at(-1).after, history });
    } catch {
      cache.set(game.id, { fen: '8/8/8/8/8/8/8/8 w - - 0 1', history: [] });
    }
  }
  return cache.get(game.id);
}

export function homeView(root) {
  let alive = true;
  let limit = 20;
  let cadence = 'all';
  let openings = null;
  let adding = false;

  const header = h('div', { class: 'page-head' });
  const accountBox = h('div', { class: 'account-box' });
  const status = h('p', { class: 'muted small', role: 'status' });
  const top = h('div', {});
  const listSection = h('section', { class: 'section' });
  const work = h('section', { class: 'section' });
  const abort = new AbortController();
  let batch = null; // texte d'avancement pendant une analyse groupée
  const pgnBox = h('div', { class: 'pgn-box', hidden: true });

  function openingName(game) {
    if (!openings) return '';
    const { history } = parsed(game);
    let name = null;
    for (const move of history.slice(0, 30)) {
      if (!openings.inBook(move.after)) break;
      name = openings.nameAt(move.after) || name;
    }
    return name ? openings.displayName(name) : '';
  }

  // Analyse à la suite les dernières parties qui ne le sont pas encore.
  async function analyseBatch(games) {
    openings ||= await loadOpenings();
    for (const [n, game] of games.entries()) {
      const { history } = parsed(game);
      if (!history.length) continue;
      const strength = settings().strength;
      const fens = [history[0].before, ...history.map((m) => m.after)];
      const evals = await analyseGame(fens, strength, (done, total) => {
        batch = `Partie ${n + 1} sur ${games.length} · position ${done} sur ${total}`;
        const label = work.querySelector('.batch');
        if (label) label.textContent = batch;
      }, abort.signal);
      if (!alive || !evals) return;
      saveAnalysis(game, strength, history, evals, buildReport(history, evals, openings.inBook, { w: game.white.rating, b: game.black.rating }));
    }
    batch = null;
    draw();
  }

  // Erreurs à rejouer et résultats par ouverture.
  function workshop(games) {
    const analyses = store.get('analyses', {});
    const todo = games.slice(0, 10).filter((g) => !analyses[g.id]?.mistakes).slice(0, 5);
    const mistakes = openMistakes().length;
    const byOpening = new Map();
    if (openings) {
      for (const game of games.slice(0, 60)) {
        let line = null;
        for (const move of parsed(game).history.slice(0, 30)) {
          if (!openings.inBook(move.after)) break;
          line = openings.nameAt(move.after) || line;
        }
        if (!line) continue;
        const key = `${familyOf(line.name)}|${game.me}`;
        const entry = byOpening.get(key) || { family: openings.family(familyOf(line.name)), side: game.me, n: 0, win: 0, draw: 0, loss: 0 };
        entry.n += 1;
        entry[outcome(game)] += 1;
        byOpening.set(key, entry);
      }
    }
    const top = [...byOpening.values()].sort((a, b) => b.n - a.n).slice(0, 5);
    const pct = (e) => Math.round(((e.win + e.draw / 2) / e.n) * 100);
    return [
      h('div', { class: 'section-head' }, h('h2', {}, 'Progresser')),
      h('div', { class: 'panel today' },
        h('div', {},
          h('h3', {}, mistakes ? `${mistakes} erreur${mistakes > 1 ? 's' : ''} à rejouer` : 'Corrige tes erreurs'),
          h('p', { class: 'muted small batch' }, batch || (mistakes ? 'Des positions tirées de tes propres parties.' : 'Analyse tes parties : tes coups ratés deviennent des exercices.'))),
        h('div', { class: 'row' },
          mistakes ? h('a', { class: 'btn primary', href: '#erreurs' }, icon('retry'), 'M’entraîner') : null,
          todo.length && !batch ? h('button', { class: 'btn', onclick: () => { batch = 'Préparation…'; draw(); analyseBatch(todo); } }, icon('engine'), `Analyser ${todo.length} partie${todo.length > 1 ? 's' : ''}`) : null)),
      top.length ? h('div', { class: 'panel' }, top.map((e) => h('div', { class: 'opening-row' },
        h('div', { style: 'min-width:0' },
          h('strong', {}, e.family.fr),
          h('small', {}, `${e.side === 'white' ? 'Blancs' : 'Noirs'} · ${e.n} partie${e.n > 1 ? 's' : ''} · ${pct(e)}\u00a0%`)),
        h('div', { class: 'meter' },
          e.win ? h('i', { class: 'w', style: `width:${(e.win / e.n) * 100}%` }) : null,
          e.draw ? h('i', { class: 'd', style: `width:${(e.draw / e.n) * 100}%` }) : null,
          e.loss ? h('i', { class: 'l', style: `width:${(e.loss / e.n) * 100}%` }) : null),
        h('a', { class: 'btn small', href: `#ouverture-${familySlug(e.family.key)}` }, 'Travailler')))) : null,
    ].filter(Boolean);
  }

  function accountForm() {
    const site = h('select', { id: 'site', 'aria-label': 'Site' },
      Object.entries(SITES).map(([v, l]) => h('option', { value: v }, l)));
    const user = h('input', { id: 'user', placeholder: 'Ton pseudo', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Pseudo', required: true });
    const button = h('button', { class: 'btn primary', type: 'submit' }, 'Connecter');
    return h('form', {
      class: 'account-form',
      onsubmit: async (e) => {
        e.preventDefault();
        const name = user.value.trim();
        if (!name) return;
        button.disabled = true;
        button.textContent = 'Recherche…';
        try {
          await fetchAccount({ site: site.value, user: name }, 1);
          const others = accounts().filter((a) => !(a.site === site.value && a.user.toLowerCase() === name.toLowerCase()));
          saveAccounts([...others, { site: site.value, user: name }]);
          adding = false;
          if (!alive) return;
          draw();
          refresh();
        } catch (err) {
          toast(err instanceof TypeError ? 'Connexion impossible. Vérifie le réseau.' : err.message);
          button.disabled = false;
          button.textContent = 'Connecter';
        }
      },
    }, site, user, button);
  }

  const pgn = h('textarea', { id: 'pgn', rows: 6, placeholder: 'Colle ici le PGN d’une partie', 'aria-label': 'PGN' });
  pgnBox.append(pgn, h('div', { class: 'row' }, h('button', {
    class: 'btn primary', id: 'pgn-go', type: 'button',
    onclick: () => { try { openGame(fromPgn(pgn.value)); } catch { toast('PGN illisible'); } },
  }, 'Analyser ce PGN')));
  const pgnButton = () => h('button', {
    class: 'btn', type: 'button', id: 'pgn-toggle',
    onclick: () => { pgnBox.hidden = !pgnBox.hidden; if (!pgnBox.hidden) pgn.focus(); },
  }, icon('paste'), 'PGN');

  function drawHeader() {
    const list = accounts();
    header.replaceChildren(
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Tableau de bord'),
        h('h1', {}, list.length ? list[0].user : 'Fianchetto')),
      list.length ? h('div', { class: 'chips' },
        list.map((a) => h('span', { class: 'chip' }, `${SITES[a.site]} · ${a.user}`,
          h('button', {
            'aria-label': `Retirer ${a.user}`,
            onclick: () => {
              saveAccounts(accounts().filter((x) => !(x.site === a.site && x.user === a.user)));
              store.set('games', store.get('games', []).filter((g) => g.account !== `${a.site}:${a.user}`));
              draw();
            },
          }, icon('close')))),
        h('button', { class: 'btn small', onclick: () => { adding = !adding; draw(); } }, icon('plus'), 'Compte')) : null,
    );
    accountBox.replaceChildren(...(list.length && adding ? [accountForm()] : []));
  }

  function feature(game) {
    const o = outcome(game);
    const side = (color) => h('div', {},
      h('span', { class: `pip ${color}` }),
      h('strong', {}, game[color].name),
      game[color].rating ? h('small', { class: 'num' }, game[color].rating) : null);
    const name = openingName(game);
    return h('article', { class: 'feature panel' },
      miniBoard(parsed(game).fen, game.me),
      h('div', { class: 'feature-info' },
        h('p', { class: 'eyebrow' }, ['Dernière partie', RESULT[o][1], LABEL[CADENCE[game.timeClass]]].filter(Boolean).join('  ·  ')),
        h('div', { class: 'versus' }, side('white'), side('black')),
        h('p', { class: 'muted small' }, [when(game.date), SITES[game.site], name].filter(Boolean).join(' · '))),
      h('div', { class: 'feature-actions row' },
        h('button', { class: 'btn primary big', id: 'analyse-last', onclick: () => openGame(game) }, 'Analyser la partie')));
  }

  function stats(games) {
    const tally = { win: 0, draw: 0, loss: 0 };
    games.forEach((g) => { tally[outcome(g)] += 1; });
    const total = games.length || 1;
    const main = games.find((g) => g[g.me].rating);
    const pool = main ? games.filter((g) => g.site === main.site && CADENCE[g.timeClass] === CADENCE[main.timeClass] && g[g.me].rating) : [];
    const change = pool.length > 1 ? pool[0][pool[0].me].rating - pool.at(-1)[pool.at(-1).me].rating : 0;
    const analyses = store.get('analyses', {});
    const accs = games.map((g) => analyses[g.id]?.acc?.[g.me[0]]).filter((v) => v != null);
    const box = (label, value, ...extra) => h('div', { class: 'stat' }, h('span', { class: 'eyebrow' }, label), h('b', {}, value), ...extra);
    const part = (cls, n) => (n ? h('i', { class: cls, style: `width:${(n / total) * 100}%` }) : null);
    return h('div', { class: 'stats' },
      box('Score', `${Math.round(((tally.win + tally.draw / 2) / total) * 100)} %`,
        h('div', { class: 'meter' }, part('w', tally.win), part('d', tally.draw), part('l', tally.loss)),
        h('small', { class: 'num' }, `${tally.win} V · ${tally.draw} N · ${tally.loss} D`)),
      box('Classement', main ? main[main.me].rating : '—',
        h('small', {}, main ? `${LABEL[CADENCE[main.timeClass]] || main.timeClass} ${SITES[main.site]}` : '')),
      box('Évolution', pool.length > 1 ? `${change > 0 ? '+' : ''}${change}` : '—',
        h('small', {}, pool.length > 1 ? `sur ${pool.length} parties` : 'pas assez de parties')),
      box('Précision', accs.length ? (accs.reduce((a, b) => a + b, 0) / accs.length).toFixed(1) : '—',
        h('small', {}, accs.length ? `${accs.length} partie${accs.length > 1 ? 's' : ''} analysée${accs.length > 1 ? 's' : ''}` : 'aucune analyse')));
  }

  function row(game) {
    const o = outcome(game);
    const done = store.get('analyses', {})[game.id];
    const acc = done?.acc?.[game.me[0]];
    const player = (color) => [h('span', { class: `pip ${color}` }), h('span', {}, game[color].name), game[color].rating ? h('em', { class: 'num' }, game[color].rating) : null];
    const name = openingName(game);
    return h('button', { class: 'game-row', onclick: () => openGame(game) },
      miniBoard(parsed(game).fen, game.me),
      h('span', { style: 'min-width:0' },
        h('span', { class: 'line1' }, ...player('white')),
        h('span', { class: 'line1' }, ...player('black')),
        h('small', {}, [when(game.date), LABEL[CADENCE[game.timeClass]] || game.timeClass].join(' · '),
          acc != null ? ` · précision ${acc.toFixed(1)}` : ''),
        name ? h('small', { class: 'opening' }, name) : null),
      h('span', { class: `result ${o}`, title: RESULT[o][1] }, RESULT[o][0]));
  }

  function draw() {
    drawHeader();
    const list = accounts();
    const all = store.get('games', []);
    if (!list.length) {
      top.replaceChildren(h('div', { class: 'panel onboard' },
        h('h2', {}, 'Analyse tes parties, sans limite.'),
        h('p', { class: 'soft' }, 'Écris ton pseudo Chess.com ou Lichess. Aucun mot de passe : seules tes parties publiques sont lues.'),
        accountForm()));
      listSection.replaceChildren();
      work.replaceChildren();
      return;
    }
    const present = [...new Set(all.map((g) => CADENCE[g.timeClass]).filter(Boolean))];
    if (cadence !== 'all' && !present.includes(cadence)) cadence = 'all';
    const games = all.filter((g) => cadence === 'all' || CADENCE[g.timeClass] === cadence);
    top.replaceChildren(...(games.length ? [feature(games[0]), stats(games)] : []));
    work.replaceChildren(...(games.length ? workshop(games) : []));
    listSection.replaceChildren(
      h('div', { class: 'section-head' },
        h('h2', {}, 'Parties'),
        h('div', { class: 'row' },
          present.length > 1 ? segmented([['all', 'Toutes'], ...Object.entries(LABEL).filter(([k]) => present.includes(k))], cadence, (v) => { cadence = v; limit = 20; draw(); }, 'Cadence') : null,
          h('button', { class: 'btn small icon-only', title: 'Actualiser', 'aria-label': 'Actualiser', onclick: refresh }, icon('refresh')))),
      h('div', { class: 'panel' }, games.length ? games.slice(0, limit).map(row) : h('p', { class: 'empty' }, 'Aucune partie pour l’instant.')),
      games.length > limit ? h('p', { style: 'margin-top:10px' }, h('button', { class: 'btn', onclick: () => { limit += 20; draw(); } }, 'Voir plus')) : '',
    );
  }

  async function refresh() {
    if (!accounts().length) { status.textContent = ''; draw(); return; }
    status.textContent = 'Recherche de tes nouvelles parties…';
    const { errors } = await refreshGames();
    if (!alive) return;
    status.textContent = errors.join(' — ');
    draw();
  }

  root.append(h('div', { class: 'page home' },
    header, accountBox, status, top, work, listSection,
    h('section', { class: 'section' }, h('div', { class: 'row' }, pgnButton()), pgnBox),
  ));

  draw();
  refresh();
  loadOpenings().then((data) => { openings = data; if (alive) draw(); });
  const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
  document.addEventListener('visibilitychange', onVisible);
  return () => { alive = false; abort.abort(); document.removeEventListener('visibilitychange', onVisible); };
}
