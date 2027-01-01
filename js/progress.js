// Répétition espacée (boîtes de Leitner) et série de jours travaillés.
import { store } from './util.js';

export const DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 86400000;
const key = (line) => line.moves.join(' ');

export const progress = () => store.get('training', {});
export const levelOf = (line, data = progress()) => data[key(line)]?.box ?? null;

export function record(line, clean, { side, name } = {}, now = Date.now()) {
  const data = progress();
  const box = clean ? Math.min(DAYS.length - 1, (data[key(line)]?.box ?? 0) + 1) : 0;
  data[key(line)] = { box, due: now + DAYS[box] * DAY, side, name };
  store.set('training', data);
  return box;
}

export function dueLines(now = Date.now()) {
  return Object.entries(progress())
    .filter(([, v]) => v.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([moves, v]) => ({ moves: moves.split(' '), side: v.side || 'white', name: v.name || 'Variante' }));
}

const dayKey = (ms) => new Date(ms).toLocaleDateString('sv-SE');
export function markDay(now = Date.now()) {
  const days = store.get('days', []);
  if (!days.includes(dayKey(now))) store.set('days', [...days, dayKey(now)].slice(-400));
}
export function streak(now = Date.now()) {
  const days = new Set(store.get('days', []));
  let t = days.has(dayKey(now)) ? now : now - DAY;
  let n = 0;
  while (days.has(dayKey(t))) { n += 1; t -= DAY; }
  return n;
}
