// Accueil : dernières parties des comptes connectés et import.
import { h, store, toast } from '../util.js';
import { accounts, saveAccounts, refreshGames, fetchAccount, fromPgn, SITES } from '../games.js';

const TIME = { bullet: 'Bullet', ultraBullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapide', classical: 'Classique', daily: 'Différé', correspondence: 'Différé' };

export function outcome(game) {
  if (game.site === 'pgn') return { text: game.result, cls: 'draw' };
  if (game.result === '½-½') return { text: 'Nulle', cls: 'draw' };
  const won = (game.result === '1-0') === (game.me === 'white');
  return won ? { text: 'Victoire', cls: 'win' } : { text: 'Défaite', cls: 'loss' };
}

const when = (ms) => new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function openGame(game) {
  store.set('current', game);
  location.hash = `analyse-${game.id.replace(/[^a-zA-Z0-9]/g, '-')}`;
}

function gameRow(game) {
  const o = outcome(game);
  const done = store.get('analyses', {})[game.id];
  return h('button', { class: 'game-row', onclick: () => openGame(game) },
    h('span', { class: `result-dot ${o.cls}`, title: o.text }),
    h('span', { class: 'game-players' },
      h('strong', {}, `${game.white.name}`), game.white.rating ? ` (${game.white.rating})` : '',
      h('span', { class: 'vs' }, ' – '),
      h('strong', {}, `${game.black.name}`), game.black.rating ? ` (${game.black.rating})` : '',
      h('small', {}, [o.text, TIME[game.timeClass] || game.timeClass, SITES[game.site], when(game.date)].filter(Boolean).join(' · ')),
    ),
    h('span', { class: 'game-action' }, done ? 'Revoir' : 'Analyser'),
  );
}

function accountForm(onAdded) {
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
        const list = accounts().filter((a) => !(a.site === site.value && a.user.toLowerCase() === name.toLowerCase()));
        saveAccounts([...list, { site: site.value, user: name }]);
        user.value = '';
        button.disabled = false;
        button.textContent = 'Connecter';
        onAdded();
      } catch (err) {
        toast(err instanceof TypeError ? 'Connexion impossible. Vérifie le réseau.' : err.message);
        button.disabled = false;
        button.textContent = 'Connecter';
      }
    },
  }, site, user, button);
}

export function homeView(root) {
  let alive = true;
  let limit = 20;
  const list = h('div', { class: 'game-list' });
  const hero = h('section', { class: 'hero card' });
  const status = h('p', { class: 'muted', role: 'status' });
  const chips = h('div', { class: 'chips' });
  const more = h('button', { class: 'btn', hidden: true, onclick: () => { limit += 20; draw(); } }, 'Voir plus');

  function draw() {
    const games = store.get('games', []);
    const accs = accounts();
    chips.replaceChildren(...accs.map((a) => h('span', { class: 'chip' }, `${SITES[a.site]} · ${a.user}`,
      h('button', {
        'aria-label': `Retirer ${a.user}`,
        onclick: () => {
          saveAccounts(accounts().filter((x) => !(x.site === a.site && x.user === a.user)));
          store.set('games', store.get('games', []).filter((g) => g.account !== `${a.site}:${a.user}`));
          draw();
        },
      }, '×'))));
    const last = games[0];
    if (!accs.length) {
      hero.replaceChildren(
        h('h1', {}, 'Analyse tes parties, sans limite'),
        h('p', {}, 'Écris ton pseudo Chess.com ou Lichess. Aucun mot de passe : seules tes parties publiques sont lues.'),
      );
    } else if (last) {
      const o = outcome(last);
      hero.replaceChildren(
        h('p', { class: 'eyebrow' }, `Ta dernière partie · ${o.text} · ${when(last.date)}`),
        h('h1', {}, `${last.white.name} – ${last.black.name}`),
        h('button', { class: 'btn primary big', onclick: () => openGame(last) }, 'Analyser cette partie'),
      );
    } else {
      hero.replaceChildren(h('h1', {}, 'Aucune partie pour l’instant'));
    }
    list.replaceChildren(...games.slice(0, limit).map(gameRow));
    more.hidden = games.length <= limit;
  }

  async function refresh() {
    if (!accounts().length) { status.textContent = ''; draw(); return; }
    status.textContent = 'Recherche de tes nouvelles parties…';
    const { errors } = await refreshGames();
    if (!alive) return;
    status.textContent = errors.join(' — ');
    draw();
  }

  const pgn = h('textarea', { id: 'pgn', rows: 5, placeholder: 'Colle ici le PGN d’une partie', 'aria-label': 'PGN' });
  root.append(h('div', { class: 'page home' },
    hero,
    h('section', { class: 'card' },
      h('h2', {}, 'Mes comptes'), chips, accountForm(refresh)),
    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', {}, 'Mes parties'), h('button', { class: 'btn small', onclick: refresh }, 'Actualiser')),
      status, list, more),
    h('details', { class: 'card' },
      h('summary', {}, 'Analyser un PGN'), pgn,
      h('button', {
        class: 'btn primary',
        onclick: () => {
          try { openGame(fromPgn(pgn.value)); } catch { toast('PGN illisible'); }
        },
      }, 'Analyser')),
  ));

  draw();
  refresh();
  const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
  document.addEventListener('visibilitychange', onVisible);
  return () => { alive = false; document.removeEventListener('visibilitychange', onVisible); };
}
