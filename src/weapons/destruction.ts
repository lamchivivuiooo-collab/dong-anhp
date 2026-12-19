// Phá hủy thế giới: nhà (polygon "b" trong DATA.obstacles) bị HƯ HẠI hoặc
// PHÁ HỦY tùy khoảng cách + cường độ vụ nổ. Nhà gần tâm → thành đống đổ nát
// (rubble deterministic); nhà xa tâm → hư hại (lớp tối + vết nứt + khói).
// Vết cháy/sẹo đất vẽ vào canvas offscreen quy world-space (1 px = 1 m) —
// rẻ khi render (1 blit). Reset world khôi phục toàn bộ trạng thái mà KHÔNG
// đụng vào ảnh bản đồ gốc.
import { DATA, WORLD_W, WORLD_H } from "../data";
import type { BombType } from "./bombs";

interface Building {
  pts: number[][];
  bbox: [number, number, number, number];
  cx: number;
  cy: number;
  destroyed: boolean;
  damaged: boolean;
  // hình đổ nát sinh 1 lần (deterministic theo index) để không nhấp nháy
  rubblePts: number[][] | null;
  dots: { dx: number; dy: number; r: number }[] | null;
  cracks: { x1: number; y1: number; x2: number; y2: number }[] | null;
}

const GRID_CELL = 32; // m — grid tra cứu nhà theo vùng

export class DestructionWorld {
  private buildings: Building[] = [];
  private grid = new Map<number, number[]>(); // cellKey -> building idx
  private decal: HTMLCanvasElement;
  private dctx: CanvasRenderingContext2D;
  destroyedCount = 0;
  damagedCount = 0;
  onChange?: () => void; // báo HUD cập nhật số công trình bị phá hủy

  constructor() {
    // thu nhà từ obstacles (t === "b")
    const obs = DATA.obstacles;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (o.t !== "b" || o.pts.length < 3) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of o.pts) {
        if (p[0] < x0) x0 = p[0];
        if (p[1] < y0) y0 = p[1];
        if (p[0] > x1) x1 = p[0];
        if (p[1] > y1) y1 = p[1];
      }
      const b: Building = {
        pts: o.pts,
        bbox: [x0, y0, x1, y1],
        cx: (x0 + x1) / 2,
        cy: (y0 + y1) / 2,
        destroyed: false,
        damaged: false,
        rubblePts: null,
        dots: null,
        cracks: null,
      };
      const idx = this.buildings.length;
      this.buildings.push(b);
      // insert vào grid theo bbox
      const cx0 = Math.floor(x0 / GRID_CELL), cx1 = Math.floor(x1 / GRID_CELL);
      const cy0 = Math.floor(y0 / GRID_CELL), cy1 = Math.floor(y1 / GRID_CELL);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const k = cx * 8192 + cy;
          let arr = this.grid.get(k);
          if (!arr) { arr = []; this.grid.set(k, arr); }
          arr.push(idx);
        }
      }
    }

    // canvas vết cháy: 1 px = 1 m (847 × 1372 ≈ 1.2 M px — nhẹ)
    this.decal = document.createElement("canvas");
    this.decal.width = Math.ceil(WORLD_W);
    this.decal.height = Math.ceil(WORLD_H);
    this.dctx = this.decal.getContext("2d")!;
  }

  get totalBuildings(): number { return this.buildings.length; }

  private cellIndices(x: number, y: number, r: number, out: Set<number>) {
    const cx0 = Math.floor((x - r) / GRID_CELL), cx1 = Math.floor((x + r) / GRID_CELL);
    const cy0 = Math.floor((y - r) / GRID_CELL), cy1 = Math.floor((y + r) / GRID_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const arr = this.grid.get(cx * 8192 + cy);
        if (!arr) continue;
        for (const i of arr) out.add(i);
      }
    }
  }

  // Áp dụng một vụ nổ: nhà gần tâm bị phá hủy, xa tâm hơn bị hư hại.
  applyBlast(x: number, y: number, type: BombType) {
    const queryR = type.radius * 0.8 + 30;
    const cand = new Set<number>();
    this.cellIndices(x, y, queryR, cand);
    let changed = false;
    for (const i of cand) {
      const b = this.buildings[i];
      if (b.destroyed) continue;
      const d = Math.hypot(b.cx - x, b.cy - y);
      let hit = false;
      let dmg = false;
      if (type.nuclear) {
        hit = d < type.radius * 0.92;
        dmg = !hit && d < type.radius * 1.15;
      } else if (d < type.lethal) {
        hit = true;
      } else if (d < type.radius * 0.62 && type.power >= 0.45) {
        // vòng ngoài: xác suất theo khoảng cách + power
        const p = type.power * (1 - (d - type.lethal) / (type.radius * 0.62 - type.lethal));
        if (Math.random() < p) hit = true;
        else if (Math.random() < p * 0.7) dmg = true; // hư hại thay vì phá hủy
      } else if (d < type.radius * 0.8 && type.power < 0.45) {
        // bom nhỏ: nhà ở rìa chỉ nứt toác
        if (Math.random() < type.power) dmg = true;
      }
      if (hit) {
        b.destroyed = true;
        b.damaged = false;
        this.destroyedCount++;
        changed = true;
        this.makeRubble(i);
      } else if (dmg && !b.damaged) {
        b.damaged = true;
        this.damagedCount++;
        changed = true;
        this.makeCracks(i);
      }
    }
    if (changed) this.onChange?.();
  }

  // Sinh hình đổ nát deterministic cho 1 nhà (mảng điểm lệch quanh polygon)
  private makeRubble(i: number) {
    const b = this.buildings[i];
    const [x0, y0, x1, y1] = b.bbox;
    const cx = b.cx, cy = b.cy;
    const rx = Math.max(2.5, (x1 - x0) / 2), ry = Math.max(2.5, (y1 - y0) / 2);
    let seed = (i * 2654435761) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const n = 9;
    const pts: number[][] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rnd() * 0.5;
      const wob = 0.78 + rnd() * 0.5;
      pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]);
    }
    b.rubblePts = pts;
    const dots: { dx: number; dy: number; r: number }[] = [];
    const nd = Math.min(14, 4 + Math.round(rx * ry / 18));
    for (let k = 0; k < nd; k++) {
      dots.push({ dx: (rnd() - 0.5) * rx * 2.1, dy: (rnd() - 0.5) * ry * 2.1, r: 0.35 + rnd() * 0.75 });
    }
    b.dots = dots;
  }

  // Sinh vết nứt cho nhà hư hại (không đổ — chỉ tối màu + nứt)
  private makeCracks(i: number) {
    const b = this.buildings[i];
    const [x0, y0, x1, y1] = b.bbox;
    const rx = Math.max(1.5, (x1 - x0) / 2), ry = Math.max(1.5, (y1 - y0) / 2);
    let seed = (i * 97 + 13) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const cracks: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const n = 2 + Math.round(rnd() * 2);
    for (let k = 0; k < n; k++) {
      const x1c = b.cx + (rnd() - 0.5) * rx * 1.6;
      const y1c = b.cy + (rnd() - 0.5) * ry * 1.6;
      cracks.push({
        x1: x1c, y1: y1c,
        x2: x1c + (rnd() - 0.5) * rx, y2: y1c + (rnd() - 0.5) * ry,
      });
    }
    b.cracks = cracks;
  }

  // Vẽ vết cháy lên canvas sẹo đất (gọi 1 lần mỗi vụ nổ — không phải mỗi frame)
  scorch(x: number, y: number, crater: number, nuclear: boolean) {
    const c = this.dctx;
    const r = crater;
    const g = c.createRadialGradient(x, y, r * 0.12, x, y, r);
    g.addColorStop(0, "rgba(12,10,8,0.92)");
    g.addColorStop(0.55, "rgba(24,18,12,0.72)");
    g.addColorStop(1, "rgba(30,24,16,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    // mép loang lổ không đều
    const blobs = nuclear ? 12 : 6;
    for (let i = 0; i < blobs; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = r * (0.45 + Math.random() * 0.55);
      const bx = x + Math.cos(a) * r * 0.62;
      const by = y + Math.sin(a) * r * 0.62;
      const gg = c.createRadialGradient(bx, by, 1, bx, by, rr);
      gg.addColorStop(0, "rgba(14,11,8,0.6)");
      gg.addColorStop(1, "rgba(14,11,8,0)");
      c.fillStyle = gg;
      c.beginPath();
      c.arc(bx, by, rr, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Blit phần vết cháy đang nhìn thấy (1 drawImage / frame)
  drawScorch(ctx: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }) {
    const x0 = Math.max(0, Math.floor(view.x));
    const y0 = Math.max(0, Math.floor(view.y));
    const x1 = Math.min(this.decal.width, Math.ceil(view.x + view.w));
    const y1 = Math.min(this.decal.height, Math.ceil(view.y + view.h));
    if (x1 <= x0 || y1 <= y0) return;
    ctx.drawImage(this.decal, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  }

  private inView(b: Building, view: { x: number; y: number; w: number; h: number }, pad = 6): boolean {
    return !(b.bbox[2] < view.x - pad || b.bbox[0] > view.x + view.w + pad ||
             b.bbox[3] < view.y - pad || b.bbox[1] > view.y + view.h + pad);
  }

  // Vẽ đổ nát + nhà hư hại cho các công trình trong vùng nhìn
  drawRubble(ctx: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }) {
    let any = false;
    for (const b of this.buildings) {
      if (!b.destroyed && !b.damaged) continue;
      if (!this.inView(b, view)) continue;
      any = true;
      break;
    }
    if (!any) return;
    ctx.save();
    for (const b of this.buildings) {
      if (!this.inView(b, view)) continue;
      if (b.destroyed && b.rubblePts) {
        // thân đổ nát: đa giác tối
        ctx.fillStyle = "rgba(38,33,28,0.94)";
        ctx.beginPath();
        const P = b.rubblePts;
        ctx.moveTo(P[0][0], P[0][1]);
        for (let k = 1; k < P.length; k++) ctx.lineTo(P[k][0], P[k][1]);
        ctx.closePath();
        ctx.fill();
        // gờ bê tông nhạt
        ctx.strokeStyle = "rgba(90,82,72,0.5)";
        ctx.lineWidth = 0.5;
        ctx.stroke();
        // mảnh vụn rải quanh
        if (b.dots) {
          ctx.fillStyle = "rgba(58,50,42,0.85)";
          for (const d of b.dots) {
            ctx.beginPath();
            ctx.arc(b.cx + d.dx, b.cy + d.dy, d.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (b.damaged) {
        // nhà hư hại: phủ tối nhẹ + vết nứt
        ctx.fillStyle = "rgba(30,26,22,0.4)";
        ctx.beginPath();
        const P = b.pts;
        ctx.moveTo(P[0][0], P[0][1]);
        for (let k = 1; k < P.length; k++) ctx.lineTo(P[k][0], P[k][1]);
        ctx.closePath();
        ctx.fill();
        if (b.cracks) {
          ctx.strokeStyle = "rgba(16,13,10,0.85)";
          ctx.lineWidth = 0.28;
          for (const c of b.cracks) {
            ctx.beginPath();
            ctx.moveTo(c.x1, c.y1);
            ctx.lineTo(c.x2, c.y2);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  resetAll() {
    for (const b of this.buildings) {
      b.destroyed = false;
      b.damaged = false;
      b.rubblePts = null;
      b.dots = null;
      b.cracks = null;
    }
    this.destroyedCount = 0;
    this.damagedCount = 0;
    this.dctx.clearRect(0, 0, this.decal.width, this.decal.height);
    this.onChange?.();
  }
}
