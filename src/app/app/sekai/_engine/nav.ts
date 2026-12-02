import type { Rect, V2 } from "./layout";

// Walking: the ground as a grid of small cells, those under furniture and walls (grown by the learner's own width)
// blocked. A path is found cell by cell (A*), then straightened wherever a straight line is free.

const SQRT2 = Math.SQRT2;

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private readonly blocked: Uint8Array;

  constructor(
    private readonly bounds: Rect,
    private readonly cell: number,
    obstacles: Rect[],
    radius: number,
  ) {
    this.cols = Math.ceil((bounds.x1 - bounds.x0) / cell);
    this.rows = Math.ceil((bounds.z1 - bounds.z0) / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const p = this.center(c, r);
        if (obstacles.some((o) => p.x > o.x0 - radius && p.x < o.x1 + radius && p.z > o.z0 - radius && p.z < o.z1 + radius)) {
          this.blocked[r * this.cols + c] = 1;
        }
      }
    }
  }

  private center(c: number, r: number): V2 {
    return { x: this.bounds.x0 + (c + 0.5) * this.cell, z: this.bounds.z0 + (r + 0.5) * this.cell };
  }

  private cellOf(p: V2): [number, number] {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor((p.x - this.bounds.x0) / this.cell)));
    const r = Math.min(this.rows - 1, Math.max(0, Math.floor((p.z - this.bounds.z0) / this.cell)));
    return [c, r];
  }

  free(p: V2): boolean {
    if (p.x < this.bounds.x0 || p.x > this.bounds.x1 || p.z < this.bounds.z0 || p.z > this.bounds.z1) return false;
    const [c, r] = this.cellOf(p);
    return !this.blocked[r * this.cols + c];
  }

  /** The free place nearest to `p` (itself when it is free), searched outward cell by cell. */
  nearestFree(p: V2): V2 | null {
    if (this.free(p)) return p;
    const [c0, r0] = this.cellOf(p);
    for (let ring = 1; ring < Math.max(this.cols, this.rows); ring++) {
      let best: V2 | null = null;
      let bestD = Infinity;
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = c0 + dc;
          const r = r0 + dr;
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || this.blocked[r * this.cols + c]) continue;
          const q = this.center(c, r);
          const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = q;
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Whether the straight line from a to b crosses no blocked cell. */
  lineFree(a: V2, b: V2): boolean {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(len / (this.cell * 0.5)));
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      if (!this.free({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k })) return false;
    }
    return true;
  }

  /** A way from `from` to `to` (both should be free), as the points to walk through after `from`; null when none. */
  path(from: V2, to: V2): V2[] | null {
    if (this.lineFree(from, to)) return [to];
    const [sc, sr] = this.cellOf(from);
    const [gc, gr] = this.cellOf(to);
    const n = this.cols * this.rows;
    const g = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const start = sr * this.cols + sc;
    const goal = gr * this.cols + gc;
    const h = (i: number) => {
      const dc = Math.abs((i % this.cols) - gc);
      const dr = Math.abs(Math.floor(i / this.cols) - gr);
      return Math.max(dc, dr) + (SQRT2 - 1) * Math.min(dc, dr);
    };
    const heap = new MinHeap();
    g[start] = 0;
    heap.push(start, h(start));
    while (heap.size > 0) {
      const cur = heap.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cc = cur % this.cols;
      const cr = Math.floor(cur / this.cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const c = cc + dc;
          const r = cr + dr;
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
          const i = r * this.cols + c;
          // The goal may be a blocked cell (a free point near furniture); every other step must be free, and a
          // diagonal step may not cut a corner.
          if ((this.blocked[i] && i !== goal) || closed[i]) continue;
          if (dr && dc && (this.blocked[cr * this.cols + c] || this.blocked[r * this.cols + cc])) continue;
          const ng = g[cur] + (dr && dc ? SQRT2 : 1);
          if (ng < g[i]) {
            g[i] = ng;
            came[i] = cur;
            heap.push(i, ng + h(i));
          }
        }
      }
    }
    if (came[goal] === -1 && goal !== start) return null;
    const cells: V2[] = [];
    for (let i = goal; i !== start && i !== -1; i = came[i]) cells.push(this.center(i % this.cols, Math.floor(i / this.cols)));
    cells.reverse();
    cells[cells.length - 1] = to;
    // Straighten: from each point, go to the farthest one still in a straight line.
    const out: V2[] = [];
    let at = from;
    let i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !this.lineFree(at, cells[j])) j--;
      out.push(cells[j]);
      at = cells[j];
      i = j + 1;
    }
    return out;
  }
}

class MinHeap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, key: number) {
    this.items.push(item);
    this.keys.push(key);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.items[0];
    const lastItem = this.items.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.keys[0] = lastKey;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.keys[l] < this.keys[m]) m = l;
        if (r < this.items.length && this.keys[r] < this.keys[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
  }
}
