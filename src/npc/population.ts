// Hệ thống dân số mô phỏng: NPC đi bộ dọc theo các tuyến đường (ưu tiên khu
// có nhà gần đó), phản ứng với vụ nổ (chạy hoảng loạn / thiệt mạng theo khoảng
// cách), thống kê TOTAL/ALIVE/DEAD cập nhật realtime — mỗi NPC chỉ đếm chết
// đúng 1 lần, không hồi sinh cho tới khi RESET WORLD.
// Hiệu năng: cập nhật LOD theo khoảng cách camera + cull vẽ theo viewport.
import { DATA, WORLD_W, WORLD_H } from "../data";
import type { BombType } from "../weapons/bombs";

export interface PopStats { total: number; alive: number; dead: number; }

type NpcState = "walk" | "panic" | "return";

interface Npc {
  x: number;
  y: number;
  hx: number; hy: number;      // vị trí "nhà" (patrol quanh đây)
  roadIdx: number;
  segIdx: number;
  segT: number;
  dir: 1 | -1;
  offX: number; offY: number;  // lệch ngang đường (đi vỉa hè)
  speed: number;
  state: NpcState;
  panicT: number;
  pdx: number; pdy: number;    // hướng bỏ chạy
  alive: boolean;
  phase: number;               // pha bước chân
  shirt: number;               // index bảng màu áo
}

interface RoadSpawn { roadIdx: number; segLen: number[]; total: number; }

const SHIRTS = ["#d8d3c8", "#b7c4d6", "#c9b7d6", "#d6c4b7", "#a8b8a0", "#d6b7b7", "#8fa3b8"];

export class PopulationSystem {
  npcs: Npc[] = [];
  stats: PopStats = { total: 0, alive: 0, dead: 0 };
  explosionsWitnessed = 0;
  private frame = 0;
  // grid bbox nhà để chọn khu vực sinh NPC thực tế (khu dân cư)
  private bldGrid = new Map<number, number[][]>(); // coarse 64m cells: [x0,y0,x1,y1]

  constructor() {
    for (const o of DATA.obstacles) {
      if (o.t !== "b" || o.pts.length < 3) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of o.pts) {
        if (p[0] < x0) x0 = p[0];
        if (p[1] < y0) y0 = p[1];
        if (p[0] > x1) x1 = p[0];
        if (p[1] > y1) y1 = p[1];
      }
      const k = Math.floor(x0 / 64) * 8192 + Math.floor(y0 / 64);
      let arr = this.bldGrid.get(k);
      if (!arr) { arr = []; this.bldGrid.set(k, arr); }
      arr.push([x0, y0, x1, y1]);
    }
  }

  private nearBuilding(x: number, y: number, r = 30): boolean {
    const cx = Math.floor(x / 64), cy = Math.floor(y / 64);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const arr = this.bldGrid.get((cx + i) * 8192 + (cy + j));
        if (!arr) continue;
        for (const b of arr) {
          if (x > b[0] - r && x < b[2] + r && y > b[1] - r && y < b[3] + r) return true;
        }
      }
    }
    return false;
  }

  // Sinh dân số dọc đường. totalCount nên là bội của 2 (nam/nữ không cần phân biệt).
  spawn(totalCount: number) {
    this.npcs.length = 0;
    this.stats = { total: totalCount, alive: totalCount, dead: 0 };
    this.explosionsWitnessed = 0;
    // dựng bảng segment để rải dân theo chiều dài đường
    const spawns: RoadSpawn[] = [];
    for (let ri = 0; ri < DATA.roads.length; ri++) {
      const r = DATA.roads[ri];
      if (r.w < 3.2) continue;
      const segLen: number[] = [];
      let total = 0;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const l = Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
        segLen.push(l);
        total += l;
      }
      if (total > 8) spawns.push({ roadIdx: ri, segLen, total });
    }
    if (!spawns.length) return;
    const sumLen = spawns.reduce((s, r) => s + r.total, 0);

    let attempts = 0;
    let placed = 0;
    while (placed < totalCount && attempts < totalCount * 8) {
      attempts++;
      // chọn đường theo trọng số chiều dài
      let pick = Math.random() * sumLen;
      let sp = spawns[spawns.length - 1];
      for (const cand of spawns) {
        if (pick < cand.total) { sp = cand; break; }
        pick -= cand.total;
      }
      const road = DATA.roads[sp.roadIdx];
      // chọn điểm theo chiều dài
      let d = Math.random() * sp.total;
      let seg = 0;
      while (seg < sp.segLen.length - 1 && d > sp.segLen[seg]) { d -= sp.segLen[seg]; seg++; }
      const t = sp.segLen[seg] > 0 ? d / sp.segLen[seg] : 0;
      const [ax, ay] = road.pts[seg];
      const [bx, by] = road.pts[seg + 1];
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      // 75% phải gần nhà (khu dân cư), 25% rải tự do
      if (attempts % 10 < 7.5 && !this.nearBuilding(px, py)) continue;
      // sinh cụm đông 1-3 người quanh điểm chọn (chợ, phố...)
      const crowd = 1 + ((Math.random() * 3) | 0);
      for (let ci = 0; ci < crowd && placed < totalCount; ci++) {
        const tJ = Math.max(0, Math.min(1, t + (Math.random() - 0.5) * 0.04));
        const cx2 = ax + (bx - ax) * tJ;
        const cy2 = ay + (by - ay) * tJ;
        const dx = bx - ax, dy = by - ay;
        const len = Math.max(1e-6, Math.hypot(dx, dy));
        const side = Math.random() < 0.5 ? 1 : -1;
        const off = road.w * 0.32 * side * (0.4 + Math.random() * 0.6);
        const nx = (-dy / len) * off, ny = (dx / len) * off;
        const x = Math.max(2, Math.min(WORLD_W - 2, cx2 + nx));
        const y = Math.max(2, Math.min(WORLD_H - 2, cy2 + ny));
        this.npcs.push({
          x, y,
          hx: x, hy: y,
          roadIdx: sp.roadIdx,
          segIdx: seg,
          segT: tJ,
          dir: Math.random() < 0.5 ? 1 : -1,
          offX: nx, offY: ny,
          speed: 0.85 + Math.random() * 0.85,
          state: "walk",
          panicT: 0,
          pdx: 0, pdy: 0,
          alive: true,
          phase: Math.random() * Math.PI * 2,
          shirt: (Math.random() * SHIRTS.length) | 0,
        });
        placed++;
      }
    }
    this.stats.total = placed;
    this.stats.alive = placed;
  }

  // Cảnh báo khu vực sắp bị nổ (bom vừa được thả): NPC trong bán kính bỏ chạy
  // ngay từ khi bom còn trên trời — tạo cảm giác mô phỏng sống động.
  panicNear(x: number, y: number, radius: number) {
    for (const n of this.npcs) {
      if (!n.alive || n.state === "panic") continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d > radius) continue;
      const inv = Math.max(d, 1);
      n.state = "panic";
      n.panicT = 3.5 + Math.random() * 3;
      n.pdx = (n.x - x) / inv + (Math.random() - 0.5) * 0.3;
      n.pdy = (n.y - y) / inv + (Math.random() - 0.5) * 0.3;
      n.speed = 3.6 + Math.random() * 1.6;
    }
  }

  // Áp dụng một vụ nổ lên dân số: chết theo khoảng cách, sống sót thì hoảng loạn
  applyBlast(x: number, y: number, type: BombType) {
    this.explosionsWitnessed++;
    const lethal = type.lethal;
    const midR = type.radius * 0.55;
    const outerR = type.radius;
    for (const n of this.npcs) {
      if (!n.alive) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d > outerR) continue;
      if (d < lethal || (d < midR && Math.random() < 0.5)) {
        this.kill(n);
        continue;
      }
      // sống sót: bỏ chạy khỏi tâm nổ
      const inv = Math.max(d, 1);
      n.state = "panic";
      n.panicT = 3.5 + Math.random() * 3;
      n.pdx = (n.x - x) / inv;
      n.pdy = (n.y - y) / inv;
      n.speed = 3.6 + Math.random() * 1.6;
    }
  }

  private kill(n: Npc) {
    n.alive = false;
    n.state = "walk";
    this.stats.alive--;
    this.stats.dead++;
  }

  step(dt: number, camX: number, camY: number) {
    this.frame++;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!n.alive) continue;
      // LOD: gần -> mỗi frame; trung -> mỗi 8 frame; xa -> mỗi 24 frame
      const adx = Math.abs(n.x - camX), ady = Math.abs(n.y - camY);
      let dtN = 0;
      if (adx < 130 && ady < 130) dtN = dt;
      else if (adx < 420 && ady < 420) { if ((this.frame + i) % 8 !== 0) continue; dtN = dt * 8; }
      else { if ((this.frame + i) % 24 !== 0) continue; dtN = dt * 24; }

      if (n.state === "panic") {
        n.panicT -= dtN;
        n.x += n.pdx * n.speed * dtN;
        n.y += n.pdy * n.speed * dtN;
        n.phase += dtN * 10;
        if (n.panicT <= 0) { n.state = "return"; n.speed = 0.9 + Math.random() * 0.6; }
      } else if (n.state === "return") {
        const dx = n.hx - n.x, dy = n.hy - n.y;
        const d = Math.hypot(dx, dy);
        if (d < 1.2) { n.state = "walk"; }
        else {
          n.x += (dx / d) * n.speed * dtN;
          n.y += (dy / d) * n.speed * dtN;
          n.phase += dtN * 6;
        }
      } else {
        // đi tuần dọc theo polyline của đường, tới đầu thì quay lại
        const road = DATA.roads[n.roadIdx];
        const segLen = Math.hypot(road.pts[n.segIdx + 1][0] - road.pts[n.segIdx][0],
                                  road.pts[n.segIdx + 1][1] - road.pts[n.segIdx][1]);
        n.segT += (n.dir * n.speed * dtN) / Math.max(segLen, 1e-6);
        if (n.segT > 1) {
          if (n.segIdx < road.pts.length - 2) { n.segIdx++; n.segT -= 1; }
          else { n.dir = -1; n.segT = 1; }
        } else if (n.segT < 0) {
          if (n.segIdx > 0) { n.segIdx--; n.segT += 1; }
          else { n.dir = 1; n.segT = 0; }
        }
        const [ax, ay] = road.pts[n.segIdx];
        const [bx, by] = road.pts[n.segIdx + 1];
        n.x = ax + (bx - ax) * n.segT + n.offX;
        n.y = ay + (by - ay) * n.segT + n.offY;
        n.phase += dtN * 5;
      }
      // giữ trong thế giới
      if (n.x < 2) n.x = 2; else if (n.x > WORLD_W - 2) n.x = WORLD_W - 2;
      if (n.y < 2) n.y = 2; else if (n.y > WORLD_H - 2) n.y = WORLD_H - 2;
    }
  }

  draw(ctx: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }, zoom: number) {
    const x1 = view.x + view.w, y1 = view.y + view.h;
    const simple = zoom < 1.15; // toàn cảnh: chấm đơn cho nhẹ
    ctx.save();
    for (const n of this.npcs) {
      if (n.x < view.x - 2 || n.x > x1 + 2 || n.y < view.y - 2 || n.y > y1 + 2) continue;
      if (!n.alive) {
        // người đã chết: dấu gạch nằm yên — chỉ vẽ khi đủ zoom
        if (simple) continue;
        ctx.strokeStyle = "rgba(70,66,62,0.9)";
        ctx.lineWidth = 0.22;
        ctx.beginPath();
        ctx.moveTo(n.x - 0.55, n.y - 0.55);
        ctx.lineTo(n.x + 0.55, n.y + 0.55);
        ctx.moveTo(n.x + 0.55, n.y - 0.55);
        ctx.lineTo(n.x - 0.55, n.y + 0.55);
        ctx.stroke();
        continue;
      }
      const bob = Math.sin(n.phase) * 0.08;
      if (simple) {
        ctx.fillStyle = SHIRTS[n.shirt];
        ctx.beginPath();
        ctx.arc(n.x, n.y, 1.1, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      // thân + đầu, hơi nhún khi bước
      ctx.fillStyle = SHIRTS[n.shirt];
      ctx.beginPath();
      ctx.ellipse(n.x, n.y + bob, 0.42, 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c9a68a";
      ctx.beginPath();
      ctx.arc(n.x, n.y - 0.5 + bob, 0.26, 0, Math.PI * 2);
      ctx.fill();
      // bóng nhỏ
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath();
      ctx.ellipse(n.x + 0.15, n.y + 0.5, 0.4, 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  resetAll() {
    // khôi phục toàn bộ dân số về trạng thái ban đầu (không respawn vị trí mới)
    for (const n of this.npcs) {
      n.alive = true;
      n.state = "walk";
      n.panicT = 0;
      n.x = n.hx; n.y = n.hy;
      n.speed = 0.85 + Math.random() * 0.85;
    }
    this.stats.alive = this.stats.total;
    this.stats.dead = 0;
    this.explosionsWitnessed = 0;
  }
}
