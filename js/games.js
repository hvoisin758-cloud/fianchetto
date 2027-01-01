// Récupération des parties publiques via les API officielles de Chess.com et Lichess (sans mot de passe).
import { Chess } from '../vendor/chessjs/chess.js';
import { store } from './util.js';

export const SITES = { chesscom: 'Chess.com', lichess: 'Lichess' };
export const accounts = () => store.get('accounts', []);
export const saveAccounts = (list) => store.set('accounts', list);

async function getJson(url, accept = 'application/json') {
  const res = await fetch(url, { headers: { Accept: accept }, cache: 'no-cache' });
  if (res.status === 404) throw new Error('Pseudo introuvable');
  if (res.status === 429) throw new Error('Trop de demandes : réessaie dans une minute');
  if (!res.ok) throw new Error(`Réponse ${res.status}`);
  return accept === 'application/x-ndjson'
    ? (await res.text()).split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : res.json();
}

const DRAW = '½-½';

export function fromChessCom(g, user) {
  const me = g.white.username.toLowerCase() === user.toLowerCase() ? 'white' : 'black';
  const result = g.white.result === 'win' ? '1-0' : g.black.result === 'win' ? '0-1' : DRAW;
  return {
    id: `chesscom:${g.url.split('/').pop()}`,
    site: 'chesscom',
    url: g.url,
    pgn: g.pgn,
    date: g.end_time * 1000,
    timeClass: g.time_class,
    white: { name: g.white.username, rating: g.white.rating },
    black: { name: g.black.username, rating: g.black.rating },
    result,
    accuracies: g.accuracies || null,
    me,
  };
}

export function fromLichess(g, user) {
  const name = (p) => p.user?.name ?? (p.aiLevel ? `Stockfish niveau ${p.aiLevel}` : 'Anonyme');
  const me = name(g.players.white).toLowerCase() === user.toLowerCase() ? 'white' : 'black';
  return {
    id: `lichess:${g.id}`,
    site: 'lichess',
    url: `https://lichess.org/${g.id}`,
    pgn: g.pgn,
    date: g.lastMoveAt || g.createdAt,
    timeClass: g.speed,
    white: { name: name(g.players.white), rating: g.players.white.rating },
    black: { name: name(g.players.black), rating: g.players.black.rating },
    result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : DRAW,
    accuracies: null,
    me,
  };
}

export async function fetchAccount({ site, user }, count = 30) {
  const u = encodeURIComponent(user.trim().toLowerCase());
  if (site === 'lichess') {
    const list = await getJson(
      `https://lichess.org/api/games/user/${u}?max=${count}&pgnInJson=true&sort=dateDesc`,
      'application/x-ndjson',
    );
    return list
      .filter((g) => (g.variant === 'standard' || g.variant === 'fromPosition') && g.pgn)
      .map((g) => fromLichess(g, user));
  }
  const { archives } = await getJson(`https://api.chess.com/pub/player/${u}/games/archives`);
  const games = [];
  // Un mois par archive : on remonte jusqu'à avoir assez de parties.
  for (const url of [...archives].reverse().slice(0, 6)) {
    const month = await getJson(url);
    games.push(...month.games.filter((g) => g.rules === 'chess' && g.pgn).map((g) => fromChessCom(g, user)));
    if (games.length >= count) break;
  }
  return games.sort((a, b) => b.date - a.date).slice(0, count);
}

export async function refreshGames() {
  const list = accounts();
  const previous = store.get('games', []);
  const errors = [];
  const results = await Promise.all(list.map(async (acc) => {
    try {
      return (await fetchAccount(acc)).map((g) => ({ ...g, account: `${acc.site}:${acc.user}` }));
    } catch (err) {
      const reason = err instanceof TypeError ? 'pas de connexion' : err.message;
      errors.push(`${SITES[acc.site]} (${acc.user}) : ${reason}`);
      return previous.filter((g) => g.account === `${acc.site}:${acc.user}`);
    }
  }));
  const games = [...new Map(results.flat().map((g) => [g.id, g])).values()].sort((a, b) => b.date - a.date);
  store.set('games', games);
  return { games, errors };
}

/** Lit un PGN et renvoie { headers, history, startFen }. */
export function readPgn(pgn) {
  const chess = new Chess();
  chess.loadPgn(pgn.trim());
  const history = chess.history({ verbose: true });
  if (!history.length) throw new Error('Aucun coup dans ce PGN');
  return { headers: chess.getHeaders(), history, startFen: history[0].before };
}

export function fromPgn(pgn) {
  const { headers } = readPgn(pgn);
  let hash = 0;
  for (const c of pgn.replace(/\s+/g, '')) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  const real = (v, d) => (v && v !== '?' ? v : d);
  return {
    id: `pgn:${(hash >>> 0).toString(36)}`,
    site: 'pgn',
    pgn: pgn.trim(),
    date: Date.now(),
    white: { name: real(headers.White, 'Blancs'), rating: Number(headers.WhiteElo) || undefined },
    black: { name: real(headers.Black, 'Noirs'), rating: Number(headers.BlackElo) || undefined },
    result: headers.Result === '1/2-1/2' ? DRAW : real(headers.Result, '*'),
    me: 'white',
  };
}
