// Catalogue des ouvertures et liste des variantes d'une famille.
import { h, sanFr, numbered } from '../util.js';
import { loadOpenings } from '../openings.js';
import { progress, levelOf, dueLines } from '../progress.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const familySlug = (key) => key.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '');

export function openingsView(root) {
  let alive = true;
  const page = h('div', { class: 'page catalogue' }, h('p', { class: 'muted' }, 'Chargement des ouvertures…'));
  root.append(page);

  loadOpenings().then((data) => {
    if (!alive) return;
    const list = h('div', { class: 'family-grid' });
    const search = h('input', { type: 'search', id: 'search', placeholder: 'Chercher : sicilienne, gambit, B20…', 'aria-label': 'Chercher une ouverture' });
    let filter = 'all';
    let limit = 60;
    const more = h('button', { class: 'btn', onclick: () => { limit += 60; draw(); } }, 'Voir plus');
    const filters = [['all', 'Toutes'], ['white', 'Avec les Blancs'], ['black', 'Avec les Noirs']]
      .map(([id, label]) => h('button', { class: 'tab', 'data-f': id, onclick: () => { filter = id; limit = 60; draw(); } }, label));

    function draw() {
      const q = plain(search.value.trim());
      const training = progress();
      const matches = data.families.filter((f) => (filter === 'all' || f.side === filter)
        && (!q || plain(f.fr).includes(q) || plain(f.key).includes(q)
          || f.lines.some((l) => plain(l.name).includes(q) || plain(l.eco) === q)));
      list.replaceChildren(...matches.slice(0, limit).map((f) => {
        const learned = f.lines.filter((l) => (levelOf(l, training) ?? 0) > 0).length;
        return h('a', { class: 'family card', href: `#ouverture-${familySlug(f.key)}` },
          h('span', { class: `pip ${f.side}` }),
          h('strong', {}, f.fr),
          h('small', { class: 'muted' }, `${f.lines.length} variante${f.lines.length > 1 ? 's' : ''}${learned ? ` · ${learned} apprise${learned > 1 ? 's' : ''}` : ''}`),
          h('small', { class: 'muted' }, numbered(f.lines[0].moves.slice(0, 6).map(sanFr), START)));
      }));
      more.hidden = matches.length <= limit;
      for (const b of filters) b.classList.toggle('active', b.dataset.f === filter);
    }

    search.addEventListener('input', () => { limit = 60; draw(); });
    const due = dueLines(data);
    page.replaceChildren(...[
      h('h1', {}, 'Ouvertures'),
      h('p', { class: 'muted' }, `${data.lines.length} variantes dans ${data.families.length} familles.`),
      due.length ? h('a', { class: 'btn primary big', href: '#revision' }, `Réviser ${due.length} variante${due.length > 1 ? 's' : ''} du jour`) : null,
      search, h('div', { class: 'tabs' }, filters), list, more,
    ].filter(Boolean));
    draw();
  });

  return () => { alive = false; };
}
