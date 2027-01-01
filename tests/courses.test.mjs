import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chessjs/chess.js';
import { COURSES, sans } from '../js/courses.js';
import { explain } from '../js/explain.js';

test('chaque cours est une suite de coups légaux, commentée', () => {
  assert.equal(new Set(COURSES.map((c) => c.id)).size, COURSES.length);
  for (const course of COURSES) {
    const chess = new Chess();
    for (const [san, text] of course.moves) {
      let move;
      assert.doesNotThrow(() => { move = chess.move(san); }, `${course.id} : ${san}`);
      assert.equal(move.san, san, `${course.id} : notation de ${san}`);
      assert.ok(text.length > 4);
    }
    assert.ok(sans(course).length >= 10, course.id);
  }
});

test('les explications automatiques décrivent le coup', () => {
  const chess = new Chess();
  const say = (san) => { const before = chess.fen(); return explain(before, chess.move(san)); };
  assert.match(say('e4'), /centre/);
  say('e5');
  assert.match(say('Nf3'), /Développe le cavalier.*attaque le pion e5/);
  assert.match(say('Nc6'), /défend le pion e5/);
});
