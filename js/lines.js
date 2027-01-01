// Arbre d'une famille d'ouvertures : prolonge les lignes courtes et alimente le tirage au hasard.
import { Chess } from '../vendor/chessjs/chess.js';
import { epd } from './openings.js';
import { frPart, frList } from './names.js';

const trees = new Map();

export function familyTree(family) {
  if (!trees.has(family.key)) {
    const map = new Map();
    for (const line of family.lines) {
      const chess = new Chess();
      for (const san of line.moves) {
        const k = epd(chess.fen());
        chess.move(san);
        if (!map.has(k)) map.set(k, new Map());
        map.get(k).set(san, (map.get(k).get(san) || 0) + 1);
      }
    }
    trees.set(family.key, map);
  }
  return trees.get(family.key);
}

/** Prolonge une ligne avec la suite la plus étudiée de la base, jusqu'à `min` demi-coups. */
export function extend(family, moves, min = 12) {
  const tree = familyTree(family);
  const chess = new Chess();
  moves.forEach((san) => chess.move(san));
  const out = [...moves];
  while (out.length < min) {
    const next = [...(tree.get(epd(chess.fen()))?.entries() ?? [])].sort((a, b) => b[1] - a[1])[0];
    if (!next) break;
    chess.move(next[0]);
    out.push(next[0]);
  }
  return out;
}

/** Regroupe les lignes par variante principale. */
export function chapters(family) {
  const map = new Map();
  for (const line of family.lines) {
    const rest = line.name.includes(':') ? line.name.slice(line.name.indexOf(':') + 1).trim() : '';
    const title = rest.split(',')[0] || 'Ligne principale';
    if (!map.has(title)) map.set(title, []);
    const more = rest.split(',').slice(1).join(',').trim();
    map.get(title).push({ line, label: more ? frList(more) : frPart(title) });
  }
  return [...map.entries()].sort((a, b) => b[1].length - a[1].length).map(([title, items]) => ({ title: frPart(title), items }));
}
