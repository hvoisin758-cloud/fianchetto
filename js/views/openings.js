// Accueil des ouvertures : révisions, cours commentés et catalogue complet.
import { h, sanFr, numbered } from '../util.js';
import { loadOpenings } from '../openings.js';
import { progress, levelOf, dueLines, streak } from '../progress.js';
import { COURSES, sans } from '../courses.js';
import { miniBoard, fenAfter, segmented, levelBar } from '../ui.js';
import { icon } from '../icons.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const familySlug = (key) => key.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '');
const positions = new Map();
const positionOf = (id, moves) => {
  if (!positions.has(id)) positions.set(id, fenAfter(moves));
  return positions.get(id);
};

export function courseCard(c, training = progress()) {
  const level = levelOf({ moves: sans(c) }, training);
  return h('a', { class: 'course panel', href: `#cours-${c.id}` },
    miniBoard(positionOf(c.id, sans(c).slice(0, 7)), c.side),
    h('div', { style: 'min-width:0' },
      h('span', { class: 'eyebrow' }, `${c.side === 'white' ? 'Blancs' : 'Noirs'} · ${c.level}`),
      h('h3', {}, c.title),
      h('p', {}, c.text),
      h('div', { class: 'mastery' }, levelBar(level ?? 0), level === null ? 'À découvrir' : level === 0 ? 'À revoir' : `Maîtrise ${level}/5`)));
}

export function openingsView(root) {
  let alive = true;
  const page = h('div', { class: 'page catalogue' }, h('p', { class: 'muted' }, 'Chargement des ouvertures…'));
  root.append(page);

  loadOpenings().then((data) => {
    if (!alive) return;
    const training = progress();
    const list = h('div', { class: 'family-grid' });
    const search = h('input', { type: 'search', id: 'search', placeholder: 'Sicilienne, gambit, B20…', 'aria-label': 'Chercher une ouverture' });
    let filter = 'all';
    let limit = 24;
    let camp = 'white';
    const more = h('button', { class: 'btn', onclick: () => { limit += 30; draw(); } }, 'Voir plus');
    const courses = h('div', { class: 'course-grid' });
    const drawCourses = () => courses.replaceChildren(...COURSES.filter((c) => c.side === camp).map((c) => courseCard(c, training)));

    function draw() {
      const q = plain(search.value.trim());
      const matches = data.families.filter((f) => (filter === 'all' || f.side === filter)
        && (!q || plain(f.fr).includes(q) || plain(f.key).includes(q)
          || f.lines.some((l) => plain(l.name).includes(q) || plain(l.eco) === q)));
      list.replaceChildren(...matches.slice(0, limit).map((f) => {
        const learned = f.lines.filter((l) => (levelOf(l, training) ?? 0) > 0).length;
        return h('a', { class: 'family panel', href: `#ouverture-${familySlug(f.key)}` },
          miniBoard(positionOf(f.key, f.lines[0].moves), f.side),
          h('div', { style: 'min-width:0' },
            h('h3', {}, f.fr),
            h('small', {}, numbered(f.lines[0].moves.slice(0, 6).map(sanFr), START)),
            h('small', {}, `${f.lines.length} variante${f.lines.length > 1 ? 's' : ''}`),
            learned ? h('div', { class: 'track', title: `${learned} apprise(s)` }, h('i', { style: `width:${Math.max(4, (learned / f.lines.length) * 100)}%` })) : null));
      }));
      if (!matches.length) list.replaceChildren(h('p', { class: 'muted' }, 'Aucune ouverture trouvée.'));
      more.hidden = matches.length <= limit;
    }

    search.addEventListener('input', () => { limit = 24; draw(); });
    const due = dueLines().length;
    const days = streak();
    const nextCourse = COURSES.find((c) => !((levelOf({ moves: sans(c) }, training) ?? 0) > 0)) || COURSES[0];
    const started = Object.keys(training).length > 0;
    page.replaceChildren(
      h('div', { class: 'page-head' },
        h('div', {},
          h('p', { class: 'eyebrow' }, `${data.lines.length} variantes · ${data.families.length} familles`),
          h('h1', {}, 'Ouvertures'))),
      h('div', { class: 'panel today' },
        h('div', {},
          h('h3', {}, due ? `${due} ligne${due > 1 ? 's' : ''} à réviser` : 'Rien à réviser'),
          h('p', { class: 'muted small' }, days ? `Série en cours : ${days} jour${days > 1 ? 's' : ''}.` : 'Apprends une ligne : elle reviendra au bon moment pour ne pas l’oublier.')),
        due ? h('a', { class: 'btn primary', href: '#revision' }, icon('retry'), 'Réviser') : h('a', { class: 'btn', href: `#cours-${nextCourse.id}` }, icon('play'), started ? 'Leçon suivante' : 'Première leçon')),
      h('section', { class: 'section' },
        h('div', { class: 'section-head' },
          h('h2', {}, 'Cours commentés'),
          segmented([['white', 'Avec les Blancs'], ['black', 'Avec les Noirs']], camp, (v) => { camp = v; drawCourses(); }, 'Camp des cours')),
        courses),
      h('section', { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', {}, 'Toutes les ouvertures')),
        h('div', { class: 'toolbar' },
          h('label', { class: 'search' }, icon('search'), search),
          segmented([['all', 'Toutes'], ['white', 'Blancs'], ['black', 'Noirs']], filter, (v) => { filter = v; limit = 24; draw(); }, 'Camp')),
        list, more),
    );
    drawCourses();
    draw();
  });

  return () => { alive = false; };
}
