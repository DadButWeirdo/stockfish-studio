// Offline "backend": chess rules (chess.js), Stockfish worker and screenshot reader.
import { Chess } from 'chess.js';
import { Engine } from './engine.js';
import { readScreenshot } from './reader.js';

const engine = new Engine();
let game = new Chess();

export const warmup = () => engine.init().catch(() => {});
export const importScreenshot = readScreenshot;

// Keep one Chess instance with history (needed for repetition / 50-move draws).
function sync(fen) {
  if (game.fen() === fen) return game;
  for (let n = game.history().length; n > 0; n--) { game.undo(); if (game.fen() === fen) return game; }
  return (game = new Chess(fen));
}

function info(g) {
  const check = g.isCheck(), over = g.isGameOver();
  let king = null, result = null;
  if (check) for (const row of g.board()) for (const p of row) if (p && p.type === 'k' && p.color === g.turn()) king = p.square;
  if (over) {
    const why = g.isStalemate() ? 'stalemate' : g.isInsufficientMaterial() ? 'insufficient material'
      : g.isThreefoldRepetition() ? 'threefold repetition' : '50-move rule';
    result = g.isCheckmate() ? `${g.turn() === 'w' ? 'Black' : 'White'} wins (checkmate)` : `Draw (${why})`;
  }
  return {
    fen: g.fen(), turn: g.turn(), check, king, over, result,
    legal: g.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || '')),
  };
}

function castlingRights(placement) {
  const g = [];
  placement.split('/').forEach((row, ri) => {
    const line = []; let f = 0;
    for (const ch of row) { if (/\d/.test(ch)) f += +ch; else line[f++] = ch; }
    g[7 - ri] = line;
  });
  let s = '';
  if (g[0]?.[4] === 'K') { if (g[0][7] === 'R') s += 'K'; if (g[0][0] === 'R') s += 'Q'; }
  if (g[7]?.[4] === 'k') { if (g[7][7] === 'r') s += 'k'; if (g[7][0] === 'r') s += 'q'; }
  return s || '-';
}

const routes = {
  '/api/info': ({ fen }) => info(sync(fen)),

  '/api/validate': ({ placement, turn }) => {
    const problems = [], count = ch => [...placement].filter(c => c === ch).length;
    if (count('K') !== 1) problems.push('White needs exactly one king');
    if (count('k') !== 1) problems.push('Black needs exactly one king');
    const rows = placement.split('/');
    if (/[Pp]/.test(rows[0] + rows[7])) problems.push('Pawns cannot be on the first or last rank');
    const fen = `${placement} ${turn} ${castlingRights(placement)} - 0 1`;
    if (!problems.length) {
      try {
        const other = new Chess(`${placement} ${turn === 'w' ? 'b' : 'w'} - - 0 1`);
        if (other.isCheck()) problems.push("The side that isn't to move is in check");
        game = new Chess(fen);
      } catch (e) { problems.push(String(e.message || e)); }
    }
    return problems.length ? { ok: false, problems } : { ok: true, ...info(game) };
  },

  '/api/push': ({ fen, uci }) => {
    const g = sync(fen);
    const mv = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { san: mv.san, ...info(g) };
  },

  '/api/engine': async ({ fen, ms, skill }) => ({ uci: await engine.bestMove(fen, ms, skill) }),
};

export async function api(path, body) { return routes[path](body || {}); }
