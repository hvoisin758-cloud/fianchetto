// Noms de variantes en français. Les noms propres restent tels quels.
const EXACT = {
  'Main Line': 'Ligne principale', 'Normal Variation': 'Variante normale', 'Two Knights Defense': 'Défense des deux cavaliers',
  'Two Knights Variation': 'Variante des deux cavaliers', 'Three Knights Variation': 'Variante des trois cavaliers',
  'Four Knights Variation': 'Variante des quatre cavaliers', "Bishop's Opening": 'Ouverture du fou', "Queen's Gambit": 'Gambit dame',
  "King's Gambit": 'Gambit du roi', 'Giuoco Piano': 'Giuoco piano', 'Giuoco Pianissimo': 'Giuoco pianissimo',
  "King's Knight Opening": 'Ouverture du cavalier roi', 'St. George Defense': 'Défense Saint-Georges',
  "King's Pawn Opening": 'Ouverture du pion roi', "Queen's Pawn Opening": 'Ouverture du pion dame',
};
// adjectif : [masculin, féminin]
const ADJ = {
  Classical: ['classique', 'classique'], Modern: ['moderne', 'moderne'], Closed: ['fermé', 'fermée'], Open: ['ouvert', 'ouverte'],
  Accepted: ['accepté', 'acceptée'], Declined: ['refusé', 'refusée'], Symmetrical: ['symétrique', 'symétrique'],
  Orthodox: ['orthodoxe', 'orthodoxe'], Accelerated: ['accéléré', 'accélérée'], Delayed: ['différé', 'différée'],
  Deferred: ['différé', 'différée'], Reversed: ['inversé', 'inversée'], Traditional: ['traditionnel', 'traditionnelle'],
  Quiet: ['tranquille', 'tranquille'], Double: ['double', 'double'], Indian: ['indien', 'indienne'], English: ['anglais', 'anglaise'],
  Spanish: ['espagnol', 'espagnole'], Sicilian: ['sicilien', 'sicilienne'], Scandinavian: ['scandinave', 'scandinave'],
  Yugoslav: ['yougoslave', 'yougoslave'], Portuguese: ['portugais', 'portugaise'], Old: ['ancien', 'ancienne'], New: ['nouveau', 'nouvelle'], Neo: ['néo', 'néo'],
};
const PHRASE = {
  Exchange: 'd’échange', Advance: 'd’avance', Dragon: 'du dragon', Fianchetto: 'du fianchetto', Wing: 'de l’aile',
  'Two Knights': 'des deux cavaliers', 'Three Knights': 'des trois cavaliers', 'Four Knights': 'des quatre cavaliers',
};
// [nom français, féminin ?]
const KIND = {
  Variation: ['Variante', true], Defense: ['Défense', true], Attack: ['Attaque', true], Gambit: ['Gambit', false],
  Countergambit: ['Contre-gambit', false], Counterattack: ['Contre-attaque', true], System: ['Système', false],
  Line: ['Ligne', true], Formation: ['Formation', true], Opening: ['Ouverture', true], Game: ['Partie', true],
};

export function frPart(part) {
  const text = part.trim();
  if (EXACT[text]) return EXACT[text];
  // Un adjectif seul (« Closed ») sous-entend « Variante ».
  if (ADJ[text]) return `Variante ${ADJ[text][1]}`;
  const words = text.split(' ');
  const states = [];
  while (words.length > 1 && (words.at(-1) === 'Accepted' || words.at(-1) === 'Declined' || words.at(-1) === 'Deferred')) states.unshift(words.pop());
  const kind = KIND[words.at(-1)];
  if (!kind) return text;
  words.pop();
  const [noun, feminine] = kind;
  const agree = (w) => ADJ[w][feminine ? 1 : 0];
  const tail = states.map(agree);
  let rest = words.join(' ');
  if (PHRASE[rest]) rest = PHRASE[rest];
  else {
    const adjectives = [];
    while (words.length && ADJ[words.at(-1)]) adjectives.push(agree(words.pop()));
    while (words.length && ADJ[words[0]]) adjectives.push(agree(words.shift()));
    rest = [...words, ...adjectives].join(' ');
  }
  return [noun, rest, ...tail].filter(Boolean).join(' ');
}

export const frList = (text) => text.split(',').map(frPart).join(', ');
