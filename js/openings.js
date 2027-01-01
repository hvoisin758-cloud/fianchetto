// Base d'ouvertures (CC0, lichess-org/chess-openings) + noms français et idées clés rédigées pour Fianchetto.
import { frList, frPart } from './names.js';
import { Chess } from '../vendor/chessjs/chess.js';

export const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');

// Familles : nom français, côté qui la choisit, ordre de popularité et idées clés.
export const GUIDE = {
  'Italian Game': ['Partie italienne', 'white', 'Développer vite et viser f7 avec le fou en c4. Les Blancs préparent c3 puis d4, ou jouent tranquillement d3 avant de réorganiser le cavalier vers g3.'],
  'Ruy Lopez': ['Partie espagnole', 'white', 'Le fou en b5 met la pression sur le défenseur du pion e5. La lutte est longue : les Blancs construisent le centre avec c3 et d4, les Noirs gagnent de l’espace à l’aile dame.'],
  'Sicilian Defense': ['Défense sicilienne', 'black', 'Les Noirs répondent à e4 par c5 pour contrôler d4 sans symétrie. Ils obtiennent la colonne c et l’aile dame ; les Blancs ont de l’avance de développement et attaquent souvent à l’aile roi.'],
  'French Defense': ['Défense française', 'black', 'e6 puis d5 : un centre solide. Le fou de cases blanches est le problème des Noirs, la rupture c5 leur principale arme.'],
  'Caro-Kann Defense': ['Défense Caro-Kann', 'black', 'c6 prépare d5 sans enfermer le fou de c8. Structure saine et peu de faiblesses, parfait pour jouer des finales.'],
  'Scandinavian Defense': ['Défense scandinave', 'black', 'd5 dès le premier coup. Les Noirs reprennent avec la dame ou avec le cavalier et acceptent de perdre un peu de temps pour une position claire.'],
  'Pirc Defense': ['Défense Pirc', 'black', 'Laisser les Blancs occuper le centre, fianchetter en g7, puis le frapper avec e5 ou c5.'],
  'Modern Defense': ['Défense moderne', 'black', 'g6 et Fg7 avant même de sortir le cavalier roi : très souple, le centre blanc sera attaqué plus tard.'],
  'Alekhine Defense': ['Défense Alekhine', 'black', 'Le cavalier en f6 invite les pions blancs à avancer, pour ensuite miner ce grand centre avec d6 et c5.'],
  'Queen\'s Gambit': ['Gambit dame', 'white', 'c4 attaque le pion d5. Le « gambit » n’en est pas vraiment un : le pion se récupère, et les Blancs visent un centre plus fort.'],
  'Queen\'s Gambit Declined': ['Gambit dame refusé', 'black', 'Les Noirs tiennent d5 avec e6. Position très solide ; ils cherchent à se libérer avec c5 ou e5.'],
  'Queen\'s Gambit Accepted': ['Gambit dame accepté', 'black', 'Les Noirs prennent en c4 et rendent le pion pour frapper le centre avec c5.'],
  'Slav Defense': ['Défense slave', 'black', 'c6 soutient d5 en gardant le fou de c8 libre. L’une des réponses les plus fiables contre d4.'],
  'Semi-Slav Defense': ['Défense semi-slave', 'black', 'c6 et e6 ensemble : solide au départ, explosif quand les Noirs jouent dxc4 puis b5.'],
  'King\'s Indian Defense': ['Défense est-indienne', 'black', 'Céder le centre puis le contre-attaquer avec e5 ou c5. Souvent, les Noirs lancent une attaque de pions sur le roi adverse.'],
  'Nimzo-Indian Defense': ['Défense nimzo-indienne', 'black', 'Fb4 cloue le cavalier c3 et contrôle e4. Les Noirs donnent volontiers la paire de fous contre des pions doublés.'],
  'Queen\'s Indian Defense': ['Défense ouest-indienne', 'black', 'Fianchetto à l’aile dame pour contrôler e4 à distance.'],
  'Grünfeld Defense': ['Défense Grünfeld', 'black', 'Les Noirs laissent un grand centre blanc puis l’assiègent avec Fg7 et c5.'],
  'English Opening': ['Ouverture anglaise', 'white', 'c4 contrôle d5 depuis le flanc. Très flexible : on peut revenir dans des schémas en d4 ou jouer une sicilienne avec un temps de plus.'],
  'Zukertort Opening': ['Ouverture Zukertort', 'white', 'Cf3 d’abord : on attend de voir la réponse avant de choisir sa structure.'],
  'Réti Opening': ['Ouverture Réti', 'white', 'Cf3 et c4 : attaquer le centre noir avec les pièces et les pions de flanc avant de l’occuper.'],
  'Vienna Game': ['Partie viennoise', 'white', 'Cc3 avant Cf3, pour garder la poussée f4 en réserve.'],
  'King\'s Gambit': ['Gambit roi', 'white', 'f4 sacrifie un pion pour le centre et l’attaque. Jeu très tactique, le roi blanc est exposé aussi.'],
  'King\'s Gambit Accepted': ['Gambit roi accepté', 'black', 'Les Noirs prennent le pion : à eux de le garder ou de le rendre au bon moment.'],
  'Scotch Game': ['Partie écossaise', 'white', 'd4 dès le troisième coup : le centre s’ouvre tôt et les pièces sortent facilement.'],
  'Four Knights Game': ['Partie des quatre cavaliers', 'white', 'Développement symétrique et sûr, idéal pour apprendre les principes.'],
  'Russian Game': ['Défense russe (Petroff)', 'black', 'Cf6 contre-attaque e4 au lieu de défendre e5. Réputée très solide.'],
  'Philidor Defense': ['Défense Philidor', 'black', 'd6 soutient e5. Compacte mais un peu passive.'],
  'London System': ['Système de Londres', 'white', 'd4, Ff4, e3, c3 : le même schéma contre presque tout, avec une case e5 bien tenue.'],
  'Queen\'s Pawn Game': ['Partie du pion dame', 'white', 'Les débuts en d4 qui n’entrent pas (encore) dans le gambit dame ou les défenses indiennes, dont plusieurs systèmes de Londres.'],
  'Indian Defense': ['Défense indienne', 'black', 'Cf6 contre d4 : le point de départ de toutes les défenses « indiennes ».'],
  'Dutch Defense': ['Défense hollandaise', 'black', 'f5 prend le contrôle de e4 et annonce des ambitions à l’aile roi.'],
  'Benoni Defense': ['Défense Benoni', 'black', 'c5 contre d4 : les Noirs acceptent moins d’espace contre une majorité de pions à l’aile dame.'],
  'Benko Gambit': ['Gambit Benko', 'black', 'b5 donne un pion pour deux colonnes ouvertes à l’aile dame et une pression durable.'],
  'Trompowsky Attack': ['Attaque Trompowsky', 'white', 'Fg5 au deuxième coup pour sortir des sentiers battus.'],
  'Catalan Opening': ['Ouverture catalane', 'white', 'Gambit dame avec le fou en g2, qui pèse sur toute la grande diagonale.'],
  'Bird Opening': ['Ouverture Bird', 'white', 'f4 : une hollandaise avec un temps de plus.'],
  'Nimzo-Larsen Attack': ['Attaque Nimzo-Larsen', 'white', 'b3 et Fb2 : pression sur e5 depuis le flanc.'],
  'King\'s Pawn Game': ['Partie du pion roi', 'white', 'Les débuts en e4 e5 moins classiques.'],
  'Bishop\'s Opening': ['Début du fou', 'white', 'Fc4 immédiat, avec souvent une transposition vers l’italienne.'],
  'Center Game': ['Partie du centre', 'white', 'd4 tout de suite ; la dame sort tôt après exd4.'],
  'Danish Gambit': ['Gambit danois', 'white', 'Deux pions offerts pour deux fous braqués sur le roi noir.'],
  'Ponziani Opening': ['Ouverture Ponziani', 'white', 'c3 prépare d4 dès le troisième coup.'],
  'Elephant Gambit': ['Gambit éléphant', 'black', 'd5 contre-attaque immédiatement, au prix d’un pion.'],
  'Latvian Gambit': ['Gambit letton', 'black', 'f5 au deuxième coup : très risqué, très tactique.'],
  'Owen Defense': ['Défense Owen', 'black', 'b6 et Fb7 pour viser e4.'],
  'Old Indian Defense': ['Défense vieille indienne', 'black', 'd6 et e5 sans fianchetto : solide et un peu étroit.'],
  'Tarrasch Defense': ['Défense Tarrasch', 'black', 'c5 accepte un pion isolé en échange d’une grande activité.'],
  'Hungarian Opening': ['Ouverture hongroise', 'white', 'g3 : le fianchetto d’abord, le centre ensuite.'],
  'Van\'t Kruijs Opening': ['Ouverture Van’t Kruijs', 'white', 'e3 modeste, qui transpose souvent.'],
};

const ORDER = Object.keys(GUIDE);
export const familyOf = (name) => name.split(':')[0].replace(/,.*$/, '').trim();

let promise;
export function loadOpenings() {
  promise ||= Promise.all([
    fetch(new URL('../data/openings.json', import.meta.url)).then((r) => r.json()),
    fetch(new URL('../data/book.json', import.meta.url)).then((r) => r.json()),
  ]).then(([rows, book]) => {
    const lines = rows.map(([eco, name, moves], id) => ({ id, eco, name, moves: moves.split(' ') }));
    const families = new Map();
    for (const line of lines) {
      const key = familyOf(line.name);
      if (!families.has(key)) {
        const guide = GUIDE[key];
        families.set(key, {
          key, fr: guide?.[0] ?? frPart(key), side: guide?.[1] ?? (line.moves.length % 2 ? 'white' : 'black'),
          idea: guide?.[2] ?? '', rank: ORDER.indexOf(key), lines: [],
        });
      }
      families.get(key).lines.push(line);
    }
    for (const f of families.values()) f.lines.sort((a, b) => a.moves.length - b.moves.length);
    const sorted = [...families.values()].sort((a, b) => {
      if (a.rank >= 0 && b.rank >= 0) return a.rank - b.rank;
      if (a.rank >= 0 || b.rank >= 0) return a.rank >= 0 ? -1 : 1;
      return b.lines.length - a.lines.length || a.key.localeCompare(b.key);
    });

    const inBook = (fen) => epd(fen) in book;
    const nameAt = (fen) => {
      const i = book[epd(fen)];
      return i === undefined || i < 0 ? null : lines[i];
    };
    // Coups théoriques disponibles depuis une position.
    const continuations = (fen) => {
      const chess = new Chess(fen);
      return chess.moves({ verbose: true })
        .filter((m) => inBook(m.after))
        .map((m) => ({ move: m, line: nameAt(m.after) }));
    };
    const displayName = (line) => {
      const key = familyOf(line.name);
      const colon = line.name.indexOf(':');
      return colon < 0 ? line.name.replace(key, families.get(key).fr)
        : `${line.name.slice(0, colon).replace(key, families.get(key).fr)} : ${frList(line.name.slice(colon + 1))}`;
    };
    return { lines, families: sorted, family: (k) => families.get(k), inBook, nameAt, continuations, displayName };
  });
  return promise;
}
