// Petits utilitaires partagés.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

const PREFIX = 'fianchetto:';
export const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch { /* stockage indisponible */ }
  },
};

export const defaultSettings = { strength: 'standard', theme: 'olive', sound: true, arrows: true };
// Les anciens noms de thèmes restent lisibles.
const OLD_THEMES = { sauge: 'olive', ocean: 'encre', bois: 'noyer', ardoise: 'pierre' };
export const settings = () => {
  const s = { ...defaultSettings, ...store.get('settings', {}) };
  s.theme = OLD_THEMES[s.theme] || s.theme;
  return s;
};
export function saveSettings(patch) {
  store.set('settings', { ...settings(), ...patch });
  document.documentElement.dataset.board = settings().theme;
}

export function toast(message) {
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  setTimeout(() => el.remove(), 3500);
}

// Notation française des pièces : Roi, Dame, Tour, Fou, Cavalier.
const FR = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' };
export const sanFr = (san) => san.replace(/[KQRBN]/g, (p) => FR[p]);

export function pvToSan(Chess, fen, pv, max = 8) {
  const chess = new Chess(fen);
  const out = [];
  for (const uci of pv.slice(0, max)) {
    try {
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      out.push(sanFr(m.san));
    } catch {
      break;
    }
  }
  return out;
}

export const numbered = (sans, fen) => {
  const parts = fen.split(' ');
  let n = Number(parts[5] || 1);
  let white = parts[1] === 'w';
  return sans.map((s, i) => {
    const prefix = white ? `${n}. ` : i === 0 ? `${n}… ` : '';
    if (!white) n += 1;
    white = !white;
    return prefix + s;
  }).join(' ');
};
