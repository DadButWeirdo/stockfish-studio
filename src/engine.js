// Stockfish (WebAssembly) running in a Web Worker, driven over the UCI protocol.
export class Engine {
  constructor() { this.worker = null; this.waiters = []; this.ready = null; this.chain = Promise.resolve(); }

  init() {
    this.ready ??= (async () => {
      this.status('loading', 'Engine loading…');
      const m = await (await fetch(new URL('engine/manifest.json', document.baseURI))).json();
      this.worker = new Worker(new URL('engine/' + m.js, document.baseURI));
      this.worker.onmessage = e => this.onLine(String(e.data));
      this.worker.onerror = e => this.status('error', 'Engine error: ' + (e.message || 'failed to start'));
      await this.cmd('uci', l => l === 'uciok');
      this.send('setoption name Hash value 32');
      await this.cmd('isready', l => l === 'readyok');
      this.status('ready', 'Stockfish ready');
    })().catch(e => { this.ready = null; this.status('error', 'Engine unavailable'); throw e; });
    return this.ready;
  }

  status(state, text) { window.dispatchEvent(new CustomEvent('engine', { detail: { state, text } })); }
  send(line) { this.worker.postMessage(line); }
  onLine(line) { this.waiters = this.waiters.filter(w => !(w.test(line) && (w.resolve(line), true))); }
  wait(test) { return new Promise(resolve => this.waiters.push({ test, resolve })); }
  cmd(line, test) { const p = this.wait(test); this.send(line); return p; }

  /** Best move (UCI string) for a FEN. Requests are queued so searches never overlap. */
  bestMove(fen, ms, skill) {
    const run = async () => {
      await this.init();
      this.send(`setoption name Skill Level value ${Math.max(0, Math.min(20, skill | 0))}`);
      await this.cmd('isready', l => l === 'readyok');
      this.send(`position fen ${fen}`);
      const line = await this.cmd(`go movetime ${Math.max(50, ms | 0)}`, l => l.startsWith('bestmove'));
      const mv = line.split(' ')[1];
      if (!mv || mv === '(none)') throw new Error('Engine found no legal move');
      return mv;
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => {});
    return p;
  }
}
