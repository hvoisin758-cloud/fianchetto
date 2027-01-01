// Construit data/openings.json à partir de la base CC0 lichess-org/chess-openings.
// Usage : node tools/build-openings.mjs <dossier contenant a.tsv … e.tsv>
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from '../vendor/chessjs/chess.js';

const dir = process.argv[2];
const lines = [];
for (const letter of 'abcde') {
  const rows = readFileSync(`${dir}/${letter}.tsv`, 'utf8').trim().split('\n').slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t');
    const moves = pgn.replace(/\d+\./g, ' ').trim().split(/\s+/);
    lines.push([eco, name, moves.join(' ')]);
  }
}

const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');
const book = {};
lines.forEach(([, , moves], index) => {
  const chess = new Chess();
  const list = moves.split(' ');
  list.forEach((san, ply) => {
    chess.move(san);
    const key = epd(chess.fen());
    // La dernière position d'une ligne porte son nom ; les autres sont « théoriques ».
    if (ply === list.length - 1) book[key] = index;
    else if (!(key in book)) book[key] = -1;
  });
});

writeFileSync(new URL('../data/openings.json', import.meta.url), JSON.stringify(lines));
writeFileSync(new URL('../data/book.json', import.meta.url), JSON.stringify(book));
console.log(`${lines.length} lignes, ${Object.keys(book).length} positions théoriques`);
