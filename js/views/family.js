// Page d'une ouverture : idée, cours essentiels et chapitres de variantes.
import { h, sanFr, numbered } from '../util.js';
import { loadOpenings } from '../openings.js';
import { progress, levelOf } from '../progress.js';
import { COURSES, sans } from '../courses.js';
import { chapters } from '../lines.js';
import { miniBoard, fenAfter, levelBar } from '../ui.js';
import { icon } from '../icons.js';
import { familySlug, courseCard } from './openings.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function familyView(root, { slug }) {
  let alive = true;
  const page = h('div', { class: 'page' }, h('p', { class: 'muted' }, 'Chargement…'));
  root.append(page);

  loadOpenings().then((data) => {
    if (!alive) return;
    const family = data.families.find((f) => familySlug(f.key) === slug);
    if (!family) { page.replaceChildren(h('p', {}, 'Ouverture introuvable.'), h('a', { href: '#ouvertures' }, 'Retour')); return; }
    const training = progress();
    const list = chapters(family);
    const order = list.flatMap((c) => c.items.map((i) => i.line));
    const learned = order.filter((l) => (levelOf(l, training) ?? 0) > 0).length;
    const next = order.find((l) => !((levelOf(l, training) ?? 0) > 0)) || order[0];
    const courses = COURSES.filter((c) => c.family === family.key);
    const course = courses.find((c) => !((levelOf({ moves: sans(c) }, training) ?? 0) > 0));
    const started = learned > 0 || courses.some((c) => (levelOf({ moves: sans(c) }, training) ?? 0) > 0);

    page.replaceChildren(...[
      h('a', { class: 'back', href: '#ouvertures' }, icon('back'), 'Ouvertures'),
      h('div', { class: 'family-hero' },
        miniBoard(fenAfter(family.lines[0].moves), family.side),
        h('div', {},
          h('p', { class: 'eyebrow' }, `${family.lines.length} variantes · ${learned} apprise${learned > 1 ? 's' : ''}`),
          h('h1', {}, family.fr),
          family.idea ? h('p', { class: 'soft small', style: 'margin-top:8px' }, family.idea) : null)),
      h('div', { class: 'row' },
        h('a', { class: 'btn primary big', href: course ? `#cours-${course.id}` : `#ligne-${slug}-${next.id}` }, icon('play'), started ? 'Apprendre la suite' : 'Commencer'),
        h('a', { class: 'btn big', href: `#hasard-${slug}` }, icon('shuffle'), 'Au hasard')),
      courses.length ? h('section', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', {}, 'Cours commentés')),
        h('div', { class: 'course-grid' }, courses.map((c) => courseCard(c, training)))) : null,
      h('section', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', {}, 'Toutes les variantes')),
        h('div', { class: 'panel' }, list.map((chapter, n) => {
          const done = chapter.items.filter((i) => (levelOf(i.line, training) ?? 0) > 0).length;
          const body = h('div', {});
          const fill = () => {
            if (body.childElementCount) return;
            body.append(...chapter.items.map(({ line, label }) => h('a', { class: 'list-row', href: `#ligne-${slug}-${line.id}` },
              h('strong', {}, label),
              h('span', { class: 'muted' }, numbered(line.moves.map(sanFr), START)),
              levelBar(levelOf(line, training)))));
          };
          const el = h('details', { class: 'chapter', open: n === 0, ontoggle: () => { if (el.open) fill(); } },
            h('summary', {}, h('span', {}, chapter.title), h('span', {}, `${done ? `${done}/` : ''}${chapter.items.length}`)),
            body);
          if (n === 0) fill();
          return el;
        }))),
    ].filter(Boolean));
  });

  return () => { alive = false; };
}
