// Collision + truy vấn mặt đường bằng spatial grid.
// Chỉ chặn: nhà (b), ao hồ (w), tường/hàng rào (l). Đường, ruộng, sân đi được.
import { DATA, WORLD_W, WORLD_H } from "../data";
import type { Vehicle } from "../vehicle/vehicle";

const CELL = 18; // mét

interface Seg { x1: number; y1: number; x2: number; y2: number; }
interface PolyObs { pts: number[][]; bbox: [number, number, number, number]; }
interface LineObs { seg: Seg; }

function polyBBox(pts: number[][]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    if (p[0] < x0) x0 = p[0];
    if (p[1] < y0) y0 = p[1];
    if (p[0] > x1) x1 = p[0];
    if (p[1] > y1) y1 = p[1];
  }
  return [x0, y0, x1, y1];
}

function pointInPoly(px: number, py: number, pts: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function closestOnSeg(px: number, py: number, s: Seg): [number, number] {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - s.x1) * dx + (py - s.y1) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return [s.x1 + t * dx, s.y1 + t * dy];
}

export class PhysicsWorld {
  private cells: Map<number, { polys: PolyObs[]; lines: LineObs[]; roads: { seg: Seg; w: number }[] }> = new Map();
  private roadGrid: Map<number, { seg: Seg; w: number }[]> = new Map();
  crashCallback?: (impactSpeed: number) => void;

  constructor() {
    this.build();
  }

  private key(cx: number, cy: number): number {
    return cx * 4096 + cy;
  }

  private cellAt(x: number, y: number) {
    return this.cells.get(this.key(Math.floor(x / CELL), Math.floor(y / CELL)));
  }

  private addToCells(bbox: [number, number, number, number], put: (cell: NonNullable<PhysicsWorld["cells"] extends Map<number, infer V> ? V : never>) => void) {
    const cx0 = Math.max(0, Math.floor(bbox[0] / CELL));
    const cy0 = Math.max(0, Math.floor(bbox[1] / CELL));
    const cx1 = Math.min(Math.ceil(WORLD_W / CELL), Math.floor(bbox[2] / CELL));
    const cy1 = Math.min(Math.ceil(WORLD_H / CELL), Math.floor(bbox[3] / CELL));
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const k = this.key(cx, cy);
        let cell = this.cells.get(k);
        if (!cell) {
          cell = { polys: [], lines: [], roads: [] };
          this.cells.set(k, cell);
        }
        put(cell);
      }
    }
  }

  private build() {
    for (const ob of DATA.obstacles) {
      const pts = ob.pts;
      if (ob.t === "l") {
        const bbox = polyBBox(pts);
        for (let i = 0; i < pts.length - 1; i++) {
          const seg: Seg = { x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1] };
          const b: [number, number, number, number] = [
            Math.min(seg.x1, seg.x2) - 0.5, Math.min(seg.y1, seg.y2) - 0.5,
            Math.max(seg.x1, seg.x2) + 0.5, Math.max(seg.y1, seg.y2) + 0.5,
          ];
          this.addToCells(b, (cell) => cell.lines.push({ seg }));
        }
        void bbox;
        continue;
      }
      const closed = pts.length > 2;
      const bbox = polyBBox(pts);
      const poly: PolyObs = { pts, bbox };
      this.addToCells(bbox, (cell) => cell.polys.push(poly));
    }
    // lưới đường cho mặt đường (grip)
    for (const r of DATA.roads) {
      const pts = r.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const seg: Seg = { x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1] };
        const b: [number, number, number, number] = [
          Math.min(seg.x1, seg.x2), Math.min(seg.y1, seg.y2),
          Math.max(seg.x1, seg.x2), Math.max(seg.y1, seg.y2),
        ];
        const item = { seg, w: r.w };
        this.addToCells(b, (cell) => cell.roads.push(item));
      }
    }
  }

  onRoadAt(x: number, y: number): boolean {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const cell = this.roadGridOrCells(cx + i, cy + j);
        if (!cell) continue;
        for (const r of cell.roads) {
          const [qx, qy] = closestOnSeg(x, y, r.seg);
          if (Math.hypot(x - qx, y - qy) < r.w / 2 + 1.4) return true;
        }
      }
    }
    return false;
  }

  private roadGridOrCells(cx: number, cy: number) {
    return this.cells.get(this.key(cx, cy));
  }

  // Trả về vector đẩy nếu xe (OBB) chạm vật cản; đẩy ra và phản xạ vận tốc.
  resolveVehicle(v: Vehicle) {
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    const hl = v.spec.length / 2;
    const hw = v.spec.width / 2;
    const corners = [
      [v.x + cos * hl - sin * hw, v.y + sin * hl + cos * hw],
      [v.x + cos * hl + sin * hw, v.y + sin * hl - cos * hw],
      [v.x - cos * hl - sin * hw, v.y - sin * hl + cos * hw],
      [v.x - cos * hl + sin * hw, v.y - sin * hl - cos * hw],
    ];
    let impact = 0;
    for (let iter = 0; iter < 3; iter++) {
      let pushX = 0, pushY = 0, pushed = false;
      for (const [px, py] of corners) {
        const cx = Math.floor(px / CELL), cy = Math.floor(py / CELL);
        const cell = this.cellAt(px, py);
        void cx; void cy;
        if (!cell) continue;
        // polygons
        for (const poly of cell.polys) {
          if (px < poly.bbox[0] - 0.4 || px > poly.bbox[2] + 0.4 || py < poly.bbox[1] - 0.4 || py > poly.bbox[3] + 0.4) continue;
          if (!pointInPoly(px, py, poly.pts)) continue;
          // tìm cạnh gần nhất; đẩy từ điểm trong đa giác về phía cạnh (ra ngoài)
          let bestD = Infinity, nx = 0, ny = 0;
          const P = poly.pts;
          for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
            const seg: Seg = { x1: P[j][0], y1: P[j][1], x2: P[i][0], y2: P[i][1] };
            const [qx, qy] = closestOnSeg(px, py, seg);
            const d = Math.hypot(px - qx, py - qy);
            if (d < bestD) {
              bestD = d;
              const len = Math.max(d, 1e-6);
              nx = (qx - px) / len; // hướng từ điểmInside -> biên (ra ngoài)
              ny = (qy - py) / len;
            }
          }
          const depth = Math.max(bestD, 0.02);
          pushX += nx * (depth + 0.02);
          pushY += ny * (depth + 0.02);
          pushed = true;
        }
        // lines (tường/rào)
        for (const lo of cell.lines) {
          const [qx, qy] = closestOnSeg(px, py, lo.seg);
          const d = Math.hypot(px - qx, py - qy);
          if (d < 0.55) {
            const len = Math.max(d, 1e-6);
            pushX += ((px - qx) / len) * (0.6 - d);
            pushY += ((py - qy) / len) * (0.6 - d);
            pushed = true;
          }
        }
      }
      if (!pushed) break;
      const plen = Math.hypot(pushX, pushY);
      if (plen < 1e-6) break;
      // áp dụng đúng độ sâu chồng lấn (tối đa 3m mỗi bước để ổn định)
      const move = Math.min(plen, 3.0) / plen;
      v.x += pushX * move;
      v.y += pushY * move;
      // phản xạ vận tốc theo pháp tuyến
      const vn = v.vx * pushX + v.vy * pushY;
      if (vn < 0) {
        v.vx -= pushX * vn * 1.25; // restitution ~0.25
        v.vy -= pushY * vn * 1.25;
        // ma sát tiếp xúc: giảm thành phần tiếp tuyến
        const tx = -pushY, ty = pushX;
        const vt = v.vx * tx + v.vy * ty;
        v.vx -= tx * vt * 0.14;
        v.vy -= ty * vt * 0.14;
        const imp = Math.abs(vn);
        if (imp > impact) impact = imp;
      }
      // cập nhật lại góc OBB sau đẩy
      const c2 = Math.cos(v.angle), s2 = Math.sin(v.angle);
      corners[0] = [v.x + c2 * hl - s2 * hw, v.y + s2 * hl + c2 * hw];
      corners[1] = [v.x + c2 * hl + s2 * hw, v.y + s2 * hl - c2 * hw];
      corners[2] = [v.x - c2 * hl - s2 * hw, v.y - s2 * hl + c2 * hw];
      corners[3] = [v.x - c2 * hl + s2 * hw, v.y - s2 * hl - c2 * hw];
    }
    if (impact > 0) {
      v.crashImpact = impact;
      this.crashCallback?.(impact);
    } else {
      v.crashImpact = 0;
    }
  }
}
