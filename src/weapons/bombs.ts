// Hệ thống bom Destruction Sandbox: 5 loại bom với phạm vi/cường độ/hiệu ứng
// khác nhau, bom rơi từ trên cao xuống ĐÚNG điểm người chơi đã chọn trên bản đồ.
// Có dấu mục tiêu (mặt đất) + vệt khói khi rơi + tiếng rít tăng dần.
// Đây là cơ chế mô phỏng hư cấu trong game sandbox — không phản ánh thực tế.
import { WORLD_W, WORLD_H } from "../data";

export interface BombPalette {
  core: string;   // màu lõi lóe sáng
  mid: string;    // màu cầu lửa giữa
  outer: string;  // màu viền cầu lửa
}

export interface BombType {
  id: string;
  name: string;        // tên hiển thị (tiếng Việt)
  radius: number;      // bán kính vùng ảnh hưởng (m)
  lethal: number;      // bán kính sát thương chí mạng (m)
  crater: number;      // bán kính vết cháy/sẹo đất (m)
  power: number;       // mức phá hủy công trình 0..1
  fallTime: number;    // thời gian rơi (giây)
  shake: number;       // biên độ rung camera (px)
  debris: number;      // số mảnh vỡ
  smoke: number;       // số cụm khói
  nuclear: boolean;    // có cột khói hình nấm + lóe trắng toàn màn hình
  color: string;       // màu thân bom
  palette: BombPalette;
  whistle: number;     // cao độ tiếng rít (đa số loại khác nhau)
  desc: string;
}

export const BOMB_TYPES: BombType[] = [
  {
    id: "small", name: "Bom Nhỏ",
    radius: 26, lethal: 9, crater: 13, power: 0.25,
    fallTime: 1.0, shake: 7, debris: 14, smoke: 4, nuclear: false,
    color: "#8fa3b8",
    palette: { core: "#fff8ec", mid: "#ffd166", outer: "#ff8c3b" },
    whistle: 1500,
    desc: "Vùng nổ nhỏ — phá hủy thấp, phù hợp thử nghiệm.",
  },
  {
    id: "medium", name: "Bom Trung",
    radius: 44, lethal: 17, crater: 23, power: 0.45,
    fallTime: 1.2, shake: 12, debris: 24, smoke: 6, nuclear: false,
    color: "#c9a15a",
    palette: { core: "#fff3d6", mid: "#ffb347", outer: "#ff7043" },
    whistle: 1300,
    desc: "Vùng nổ trung bình, hủy hại một khu nhà nhỏ.",
  },
  {
    id: "heavy", name: "Bom Nặng",
    radius: 70, lethal: 29, crater: 40, power: 0.7,
    fallTime: 1.5, shake: 18, debris: 34, smoke: 9, nuclear: false,
    color: "#d96a3b",
    palette: { core: "#ffeecf", mid: "#ff9e2c", outer: "#e8542a" },
    whistle: 1100,
    desc: "Phá hủy lớn — san phẳng cả dãy nhà, sóng xung kích lan xa.",
  },
  {
    id: "massive", name: "Bom Siêu Lớn",
    radius: 105, lethal: 44, crater: 66, power: 0.9,
    fallTime: 1.9, shake: 26, debris: 44, smoke: 13, nuclear: false,
    color: "#b13a3a",
    palette: { core: "#ffe9bd", mid: "#ff8a1f", outer: "#d63c1a" },
    whistle: 900,
    desc: "Vùng phá hủy rất lớn — cả khu phố rung chuyển.",
  },
  {
    id: "nuclear", name: "Bom Hạt Nhân",
    radius: 250, lethal: 130, crater: 165, power: 1,
    fallTime: 2.8, shake: 44, debris: 60, smoke: 26, nuclear: true,
    color: "#f4e7b0",
    palette: { core: "#ffffff", mid: "#ffe28a", outer: "#ffb02e" },
    whistle: 620,
    desc: "Mô phỏng nổ hạt nhân — cột khói hình nấm, lóe trắng toàn màn hình.",
  },
];

export function bombByIdx(i: number): BombType {
  return BOMB_TYPES[Math.max(0, Math.min(BOMB_TYPES.length - 1, i))];
}

interface FallingBomb {
  active: boolean;
  x: number;           // vị trí ngang hiện tại (lệch nhẹ theo gió)
  y: number;
  tx: number;          // điểm mục tiêu trên mặt đất
  ty: number;
  vx: number;          // gió hãm dần
  vy: number;
  t: number;           // thời gian đã rơi
  type: BombType;
  spin: number;
  trailT: number;      // đồng hồ sinh vệt khói
}

const MAX_BOMBS = 8; // tối đa 8 bom rơi cùng lúc — trên hết thì từ chối thả

export class BombSystem {
  private pool: FallingBomb[] = [];
  onLand?: (x: number, y: number, type: BombType) => void;
  onRelease?: (x: number, y: number, type: BombType) => void; // phát tiếng rít lúc bắt đầu rơi
  onTrail?: (x: number, y: number, alt: number, type: BombType) => void; // vệt khói khi rơi

  constructor() {
    for (let i = 0; i < MAX_BOMBS; i++) {
      this.pool.push({ active: false, x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, t: 0, type: BOMB_TYPES[0], spin: 0, trailT: 0 });
    }
  }

  get activeCount(): number {
    let n = 0;
    for (const b of this.pool) if (b.active) n++;
    return n;
  }

  get flying(): readonly FallingBomb[] { return this.pool; }

  // Thả bom từ trên trời xuống điểm mục tiêu (tọa độ thế giới đã chuyển đổi
  // từ màn hình ở main.ts). Bom lệch nhẹ theo gió rồi hội tụ về mục tiêu.
  dropAtTarget(tx: number, ty: number, type: BombType): boolean {
    const b = this.alloc();
    if (!b) return false;
    b.tx = Math.max(4, Math.min(WORLD_W - 4, tx));
    b.ty = Math.max(4, Math.min(WORLD_H - 4, ty));
    b.x = b.tx + (Math.random() - 0.5) * 10;
    b.y = b.ty + (Math.random() - 0.5) * 10;
    b.vx = 0;
    b.vy = 0;
    b.t = 0;
    b.trailT = 0;
    b.type = type;
    b.spin = Math.random() * Math.PI * 2;
    this.onRelease?.(b.tx, b.ty, type);
    return true;
  }

  private alloc(): FallingBomb | null {
    for (const b of this.pool) if (!b.active) { b.active = true; return b; }
    return null;
  }

  step(dt: number) {
    for (const b of this.pool) {
      if (!b.active) continue;
      b.t += dt;
      // hội tụ về mục tiêu (gió hãm dần) — bom nổ ĐÚNG điểm đã chọn
      const k = 1 - Math.exp(-dt * 3.2);
      b.x += (b.tx - b.x) * k;
      b.y += (b.ty - b.y) * k;
      // vệt khói / gió cắt khi rơi
      b.trailT -= dt;
      if (b.trailT <= 0) {
        b.trailT = 0.07;
        this.onTrail?.(b.x, b.y, this.alt(b), b.type);
      }
      if (b.t >= b.type.fallTime) {
        b.active = false;
        // nổ tại điểm mục tiêu chính xác
        this.onLand?.(b.tx, b.ty, b.type);
      }
    }
  }

  // Cao độ 0..1 của bom đang rơi (1 = mới thả, 0 = chạm đất)
  private alt(b: FallingBomb): number {
    const k = 1 - b.t / b.type.fallTime;
    return Math.max(0, k);
  }

  draw(ctx: CanvasRenderingContext2D, camera: { sx(x: number): number; sy(y: number): number; zoom: number }, view: { x: number; y: number; w: number; h: number }) {
    const h = ctx.canvas.height / (window.devicePixelRatio || 1);
    const w = ctx.canvas.width / (window.devicePixelRatio || 1);
    for (const b of this.pool) {
      if (!b.active) continue;
      const px = camera.sx(b.tx);
      const py = camera.sy(b.ty);
      if (px < -80 || px > w + 80 || py < -80 || py > h + 80) continue;
      const z = camera.zoom;
      const alt = this.alt(b);
      const lift = alt * alt * (16 + b.type.radius * 0.2); // "độ cao" quy px màn hình

      // ---- dấu mục tiêu trên mặt đất ----
      // vòng bán kính vùng nổ (mờ, nét đứt) — người chơi thấy trước phạm vi
      const rr = b.type.radius * z;
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = Math.max(1, Math.min(2.2, z));
      ctx.strokeStyle = b.type.nuclear ? "rgba(255,176,46,0.5)" : "rgba(255,120,60,0.38)";
      ctx.beginPath();
      ctx.arc(px, py, Math.max(6, rr), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // vòng đồng hồ đếm ngược (tiến độ rơi)
      const prog = 1 - alt;
      ctx.save();
      ctx.lineWidth = Math.max(1.6, Math.min(3.4, z * 0.9));
      ctx.strokeStyle = "rgba(255,90,50,0.85)";
      ctx.beginPath();
      ctx.arc(px, py, Math.max(10, Math.min(26, 14 * z)), -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.stroke();
      // tâm ngắm nhấp nháy
      const pulse = 0.6 + 0.4 * Math.sin(b.t * 14);
      ctx.strokeStyle = `rgba(255,${Math.round(120 + 80 * pulse)},60,${0.6 + 0.3 * pulse})`;
      ctx.lineWidth = Math.max(1, z * 0.5);
      const cross = Math.max(7, Math.min(18, 8 * z));
      ctx.beginPath();
      ctx.moveTo(px - cross, py); ctx.lineTo(px - cross * 0.4, py);
      ctx.moveTo(px + cross * 0.4, py); ctx.lineTo(px + cross, py);
      ctx.moveTo(px, py - cross); ctx.lineTo(px, py - cross * 0.4);
      ctx.moveTo(px, py + cross * 0.4); ctx.lineTo(px, py + cross);
      ctx.stroke();
      ctx.restore();

      // ---- thân bom đang rơi ----
      const size = Math.max(3, Math.min(13, z * 0.9)) * (0.75 + alt * 0.5);
      // bóng đổ dưới đất (gần chạm thì rõ)
      ctx.fillStyle = `rgba(0,0,0,${(0.34 - alt * 0.2).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(px + (b.x - b.tx) * z, py + (b.y - b.ty) * z, size * 0.9, size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      // thân bom trên cao (offset lên trên = cảm giác đang rơi)
      const bx = px + (b.x - b.tx) * z;
      ctx.save();
      ctx.translate(bx, py - lift);
      ctx.rotate(b.spin + b.t * 7);
      ctx.fillStyle = b.type.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.42, size, 0, 0, Math.PI * 2);
      ctx.fill();
      // viền tối cho nổi khối
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.lineWidth = 1;
      ctx.stroke();
      // đuôi cánh
      ctx.fillStyle = "rgba(230,230,235,0.55)";
      ctx.fillRect(-size * 0.14, -size * 1.5, size * 0.28, size * 0.8);
      ctx.restore();
      // vệt gió cắt qua khi rơi
      if (alt > 0.15) {
        ctx.strokeStyle = `rgba(255,255,255,${(0.10 + alt * 0.16).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, size * 0.22);
        ctx.beginPath();
        ctx.moveTo(bx - size * 0.5, py - lift + size * 1.9);
        ctx.lineTo(bx + size * 0.3, py - lift - size * 1.6);
        ctx.stroke();
      }
      void view;
    }
  }

  clear() {
    for (const b of this.pool) b.active = false;
  }
}
