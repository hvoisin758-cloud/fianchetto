// Explication d'un coup à partir de la position (développement, centre, attaques, défenses).
import { Chess } from '../vendor/chessjs/chess.js';

const NAME = { p: 'le pion', n: 'le cavalier', b: 'le fou', r: 'la tour', q: 'la dame', k: 'le roi' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const CENTER = ['d4', 'd5', 'e4', 'e5'];
const FILES = 'abcdefgh';

export function explain(fenBefore, move) {
  if (move.san.startsWith('O-O')) return 'Le roi se met à l’abri et la tour entre en jeu.';
  const us = move.color;
  const them = us === 'w' ? 'b' : 'w';
  const after = new Chess(move.after);
  const before = new Chess(fenBefore);
  const facts = [];
  if (move.san.endsWith('#')) return 'Échec et mat.';
  if (move.captured) facts.push(`prend ${NAME[move.captured]} en ${move.to}`);
  if (move.san.endsWith('+')) facts.push('donne échec');
  if (move.promotion) facts.push('promeut le pion');

  const home = us === 'w' ? '1' : '8';
  if ((move.piece === 'n' || move.piece === 'b') && move.from[1] === home) facts.push(`développe ${NAME[move.piece]}`);
  if (move.piece === 'b' && ['g2', 'b2', 'g7', 'b7'].includes(move.to)) facts.push('installe le fou sur la grande diagonale');
  if (move.piece === 'p' && CENTER.includes(move.to) && !move.captured) facts.push('prend sa place au centre');

  // Pièces adverses visées par la pièce déplacée.
  const targets = [];
  const defended = [];
  for (const row of after.board()) {
    for (const cell of row) {
      if (!cell || cell.square === move.to) continue;
      if (cell.color === them && cell.type !== 'k' && after.attackers(cell.square, us).includes(move.to)) {
        const loose = !after.attackers(cell.square, them).length;
        if (loose || VALUE[cell.type] > VALUE[move.piece] || (cell.type === 'p' && CENTER.includes(cell.square))) targets.push(cell);
      }
      if (cell.color === us && cell.type !== 'k' && after.attackers(cell.square, us).includes(move.to)
        && after.attackers(cell.square, them).length && !before.attackers(cell.square, us).includes(move.from)) defended.push(cell);
    }
  }
  targets.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  defended.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  if (targets[0]) facts.push(`attaque ${NAME[targets[0].type]} ${targets[0].square}`);
  if (defended[0]) facts.push(`défend ${NAME[defended[0].type]} ${defended[0].square}`);

  if (move.piece === 'p' && !facts.length && ['g3', 'b3', 'g6', 'b6'].includes(move.to)) facts.push('prépare le fianchetto du fou');
  if (facts.length < 2) {
    const controlled = CENTER.filter((sq) => after.attackers(sq, us).includes(move.to) && sq !== move.to);
    if (controlled.length) facts.push(`contrôle ${controlled.join(' et ')}`);
  }
  if (!facts.length) {
    if (move.piece === 'p') {
      const file = FILES.indexOf(move.to[0]);
      facts.push(file >= 2 && file <= 5 ? 'soutient la structure centrale' : 'gagne de l’espace sur l’aile');
    } else facts.push(`améliore la place ${move.piece === 'q' ? 'de la dame' : move.piece === 'r' ? 'de la tour' : move.piece === 'k' ? 'du roi' : move.piece === 'b' ? 'du fou' : 'du cavalier'}`);
  }
  const text = facts.slice(0, 2).join(' et ');
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
