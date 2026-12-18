// Hệ thống tile đa mức zoom: chọn mức theo zoom, lazy-load, cache ImageBitmap
// với LRU, giải phóng khi quá nhiều.
import { DATA, WORLD_W, WORLD_H } from "../data";
import type { TileRec } from "../data";

const MAX_CACHE = 42;
const MAX_CONCURRENT = 4;

interface Entry extends TileRec {
  key: string;
  bmp: ImageBitmap | null;
  failed: boolean;
  lastUse: number;
}

export class TileSystem {
  private cache = new Map<string, Entry>();
  private pending = new Set<string>();
  private queue: Entry[] = [];
  private inFlight = 0;
  onLoad?: (loaded: number, total: number) => void;
  private initialTotal = 0;
  private initialLoaded = 0;

  constructor() {
    this.initialTotal = Math.min(DATA.tiles.length, 9);
  }

  get levels(): { id: number; s: number; pxPerM: number }[] {
    return DATA.levels.map((l) => ({ id: l.id, s: l.s, pxPerM: 1 / l.s }));
  }

  // chọn mức zoom: mức nhỏ nhất có px/m >= zdev/1.5, nếu không -> mức lớn nhất
  pickLevel(zdev: number): number {
    const ls = this.levels;
    for (const l of ls) {
      if (l.pxPerM >= zdev / 1.45) return l.id;
    }
    return ls[ls.length - 1].id;
  }

  private tilesFor(level: number): Entry[] {
    const out: Entry[] = [];
    for (const t of DATA.tiles) {
      if (t.l !== level) continue;
      const key = `${t.l}_${t.x}_${t.y}`;
      let e = this.cache.get(key);
      if (!e) {
        e = { ...t, key, bmp: null, failed: false, lastUse: 0 };
        this.cache.set(key, e);
      }
      out.push(e);
    }
    return out;
  }

  // trả về các tile có bitmap sẵn + đẩy queue tải
  visibleTiles(level: number, view: { x: number; y: number; w: number; h: number }): Entry[] {
    const s = DATA.levels.find((l) => l.id === level)!.s;
    const tp = DATA.tile * s; // kích thước tile theo mét
    const out: Entry[] = [];
    const now = performance.now();
    const tiles = this.tilesFor(level);
    const need: Entry[] = [];
    for (const e of tiles) {
      const x0 = e.x * tp;
      const y0 = e.y * tp;
      const x1 = x0 + (e.w * s);
      const y1 = y0 + (e.h * s);
      if (x1 < view.x - 4 || x0 > view.x + view.w + 4 || y1 < view.y - 4 || y0 > view.y + view.h + 4) continue;
      need.push(e);
    }
    for (const e of need) {
      e.lastUse = now;
      if (e.bmp || e.failed) {
        out.push(e);
      } else if (!this.pending.has(e.key)) {
        this.pending.add(e.key);
        this.queue.push(e);
      }
    }
    // nếu đang màn hình loading, đếm các tile cần thiết ban đầu
    if (this.onLoad && this.initialLoaded < this.initialTotal) {
      const ready = need.filter((e) => e.bmp || e.failed).length;
      const total = Math.min(this.initialTotal, need.length || this.initialTotal);
      if (ready > this.initialLoaded) this.initialLoaded = ready;
      this.onLoad(Math.min(this.initialLoaded, total), total);
    }
    this.pump();
    this.evict(now);
    return out;
  }

  // đợi tới khi đủ tile gần spawn để vào game mượt
  async preloadAround(x: number, y: number, levels: number[]): Promise<void> {
    const s0 = DATA.levels.find((l) => l.id === 2)!.s;
    const view = { x: x - 120, y: y - 120, w: 240, h: 240 };
    for (const lv of levels) {
      void s0;
      const tiles = this.tilesFor(lv);
      const s = DATA.levels.find((l) => l.id === lv)!.s;
      const tp = DATA.tile * s;
      const need = tiles.filter((e) => {
        const x0 = e.x * tp, y0 = e.y * tp;
        const x1 = x0 + e.w * s, y1 = y0 + e.h * s;
        return x1 > view.x && x0 < view.x + view.w && y1 > view.y && y0 < view.y + view.h;
      });
      await Promise.all(need.map((e) => this.ensure(e)));
    }
  }

  private ensure(e: Entry): Promise<void> {
    if (e.bmp || e.failed) return Promise.resolve();
    if (this.pending.has(e.key)) {
      return new Promise((res) => {
        const iv = setInterval(() => {
          if (e.bmp || e.failed) { clearInterval(iv); res(); }
        }, 60);
      });
    }
    this.pending.add(e.key);
    this.queue.push(e);
    this.pump();
    return new Promise((res) => {
      const iv = setInterval(() => {
        if (e.bmp || e.failed) { clearInterval(iv); res(); }
      }, 60);
    });
  }

  private pump() {
    while (this.inFlight < MAX_CONCURRENT && this.queue.length > 0) {
      const e = this.queue.shift()!;
      if (e.bmp || e.failed) { this.pending.delete(e.key); continue; }
      this.inFlight++;
      fetch(`./${e.file}`, { cache: "force-cache" })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.blob();
        })
        .then((b) => createImageBitmap(b))
        .then((bmp) => {
          e.bmp = bmp;
          this.pending.delete(e.key);
          this.inFlight--;
          this.pump();
        })
        .catch(() => {
          // retry một lần bằng Image thay vì ImageBitmap (phổ biến hơn)
          const img = new Image();
          img.onload = () => {
            const c = document.createElement("canvas");
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            c.getContext("2d")!.drawImage(img, 0, 0);
            e.bmp = null;
            (e as Entry & { canvas?: HTMLCanvasElement }).canvas = c;
            this.pending.delete(e.key);
            this.inFlight--;
            this.pump();
          };
          img.onerror = () => {
            e.failed = true;
            this.pending.delete(e.key);
            this.inFlight--;
            this.pump();
          };
          img.src = `./${e.file}`;
        });
    }
  }

  sourceOf(e: Entry): ImageBitmap | HTMLCanvasElement | null {
    if (e.bmp) return e.bmp;
    const c = (e as Entry & { canvas?: HTMLCanvasElement }).canvas;
    return c ?? null;
  }

  private evict(now: number) {
    if (this.cache.size <= MAX_CACHE) return;
    const arr = [...this.cache.values()].sort((a, b) => a.lastUse - b.lastUse);
    for (const e of arr) {
      if (this.cache.size <= MAX_CACHE) break;
      if (e.bmp) {
        e.bmp.close?.();
        e.bmp = null;
        e.failed = false;
        this.cache.delete(e.key);
      }
    }
  }

  get coverageWorld(): { w: number; h: number } {
    return { w: WORLD_W, h: WORLD_H };
  }
}
