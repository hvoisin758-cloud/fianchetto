# Fianchetto

Site statique (sans serveur, sans compte) pour analyser ses parties d’échecs et apprendre les ouvertures.

- Import des parties publiques Chess.com et Lichess à partir du pseudo, ou d’un PGN.
- Analyse avec Stockfish dans le navigateur : classement des coups, précision, niveau estimé, meilleurs coups, « Réessayer ».
- Catalogue des ouvertures, mode apprentissage, entraînement et révision espacée.
- Installable sur l’écran d’accueil, utilisable hors connexion.

Les classements et précisions sont calculés par Fianchetto : ils diffèrent de ceux des autres sites.

## Lancer en local

```sh
python3 -m http.server 8000
```

## Tests

```sh
node --test tests/*.test.mjs
```

## Régénérer la base d’ouvertures

```sh
git clone https://github.com/lichess-org/chess-openings /tmp/chess-openings
node tools/build-openings.mjs /tmp/chess-openings
```

## Licences

Code sous GPL-3.0 (voir `LICENSE`). Composants : Stockfish / stockfish.js (GPL-3.0), chessground (GPL-3.0-or-later, pièces « cburnett » de Colin M.L. Burnett), chess.js (BSD-2-Clause), base d’ouvertures lichess-org/chess-openings (CC0).

Projet indépendant, sans lien avec Chess.com ni Lichess.
