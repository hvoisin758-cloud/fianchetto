// Répétition espacée (boîtes de Leitner) pour les variantes travaillées.
import { store } from './util.js';

const DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 86400000;
const key = (line) => line.moves.join(' ');

export const progress = () => store.get('training', {});
export const levelOf = (line, data = progress()) => data[key(line)]?.box ?? null;

export function record(line, clean, now = Date.now()) {
  const data = progress();
  const box = clean ? Math.min(DAYS.length - 1, (data[key(line)]?.box ?? 0) + 1) : 0;
  data[key(line)] = { box, due: now + DAYS[box] * DAY, side: data[key(line)]?.side };
  store.set('training', data);
  return box;
}

export function setSide(line, side) {
  const data = progress();
  if (data[key(line)]) { data[key(line)].side = side; store.set('training', data); }
}

export function dueLines(openings, now = Date.now()) {
  const data = progress();
  return openings.lines
    .filter((l) => data[key(l)] && data[key(l)].due <= now)
    .map((l) => ({ line: l, side: data[key(l)].side || 'white' }));
}
