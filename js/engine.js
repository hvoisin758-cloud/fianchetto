// Stockfish (WebAssembly) dans des Web Workers : tout le calcul se fait sur l'appareil.
import { Chess } from '../vendor/chessjs/chess.js';

const ENGINE_URL = new URL('../vendor/stockfish/stockfish-19-lite-single.js', import.meta.url);

export const STRENGTHS = {
  rapide: { label: 'Rapide', depth: 12, movetime: 700 },
  standard: { label: 'Standard', depth: 16, movetime: 2000 },
  profond: { label: 'Profonde', depth: 20, movetime: 7000 },
};

export class Engine {
  constructor() {
    this.worker = new Worker(ENGINE_URL);
    this.listener = null;
    this.multipv = 0;
    this.queue = Promise.resolve();
    this.dead = false;
    this.worker.onmessage = (e) => this.listener?.(String(e.data));
    this.ready = new Promise((resolve, reject) => {
      this.fail = reject;
      this.worker.onerror = (e) => reject(new Error(e.message || 'Le moteur n’a pas pu démarrer'));
      this.listener = (line) => {
        if (line === 'uciok') {
          this.send('setoption name Hash value 16');
          this.send('isready');
        }
        if (line === 'readyok') resolve();
      };
      this.send('uci');
    });
  }

  send(cmd) { this.worker.postMessage(cmd); }

  /** Analyse une position ; renvoie { eval, second, pv, lines, depth } du point de vue des Blancs. */
  analyse(fen, { depth, movetime, multipv = 2, onUpdate, signal } = {}) {
    const run = async () => {
      await this.ready;
      if (this.dead || signal?.aborted) return null;
      const chess = new Chess(fen);
      if (chess.isGameOver()) return terminal(chess);
      if (this.multipv !== multipv) {
        this.send(`setoption name MultiPV value ${multipv}`);
        this.multipv = multipv;
      }
      const sign = chess.turn() === 'w' ? 1 : -1;
      const lines = [];
      return new Promise((resolve) => {
        let best = null;
        const snapshot = () => ({
          best: best || lines[0]?.pv?.[0] || null,
          eval: lines[0]?.eval ?? { cp: 0 },
          second: lines[1]?.eval ?? null,
          pv: lines[0]?.pv ?? [],
          depth: lines[0]?.depth ?? 0,
          lines: lines.filter(Boolean),
        });
        const abort = () => this.send('stop');
        signal?.addEventListener('abort', abort, { once: true });
        this.resolveCurrent = resolve;
        this.listener = (line) => {
          if (line.startsWith('info ') && line.includes(' pv ') && !/(lowerbound|upperbound)/.test(line)) {
            const score = line.match(/score (cp|mate) (-?\d+)/);
            if (!score) return;
            const n = Number(line.match(/multipv (\d+)/)?.[1] ?? 1) - 1;
            lines[n] = {
              eval: { [score[1]]: sign * Number(score[2]) },
              depth: Number(line.match(/ depth (\d+)/)?.[1] ?? 0),
              pv: line.split(' pv ')[1].trim().split(' '),
            };
            if (n === 0) onUpdate?.(snapshot());
          } else if (line.startsWith('bestmove')) {
            best = line.split(' ')[1];
            signal?.removeEventListener('abort', abort);
            this.listener = null;
            this.resolveCurrent = null;
            resolve(snapshot());
          }
        };
        this.send(`position fen ${fen}`);
        const limits = [depth && `depth ${depth}`, movetime && `movetime ${movetime}`].filter(Boolean).join(' ');
        this.send(`go ${limits || 'depth 16'}`);
      });
    };
    const task = this.queue.then(run);
    this.queue = task.catch(() => {});
    return task;
  }

  /** Réglage UCI (ex. « Skill Level ») appliqué avant les analyses suivantes. */
  option(name, value) {
    this.queue = this.queue.then(() => this.ready).then(() => this.send(`setoption name ${name} value ${value}`)).catch(() => {});
  }

  quit() {
    this.dead = true;
    this.resolveCurrent?.(null);
    this.worker.terminate();
  }
}

export function terminal(chess) {
  const ev = chess.isCheckmate() ? { mate: 0, winner: chess.turn() === 'w' ? 'b' : 'w' } : { cp: 0 };
  return { eval: ev, second: null, pv: [], depth: 0, lines: [] };
}

export function workerCount() {
  const cores = navigator.hardwareConcurrency || 4;
  const lowMemory = (navigator.deviceMemory || 8) <= 4;
  return Math.max(1, Math.min(lowMemory ? 2 : 4, cores - 1));
}

/** Analyse toutes les positions d'une partie avec plusieurs moteurs en parallèle. */
export async function analyseGame(fens, strength, onProgress, signal) {
  const { depth, movetime } = STRENGTHS[strength] || STRENGTHS.standard;
  const engines = Array.from({ length: Math.min(workerCount(), fens.length) }, () => new Engine());
  const results = new Array(fens.length);
  let next = 0;
  let done = 0;
  const stop = () => engines.forEach((e) => e.quit());
  signal?.addEventListener('abort', stop, { once: true });
  try {
    await Promise.all(engines.map(async (engine) => {
      while (next < fens.length && !signal?.aborted) {
        const i = next++;
        const r = await engine.analyse(fens[i], { depth, movetime, multipv: 2 });
        if (!r) return;
        results[i] = { eval: r.eval, second: r.second, pv: r.pv.slice(0, 10), depth: r.depth };
        onProgress?.(++done, fens.length);
      }
    }));
  } finally {
    signal?.removeEventListener('abort', stop);
    stop();
  }
  return signal?.aborted ? null : results;
}
