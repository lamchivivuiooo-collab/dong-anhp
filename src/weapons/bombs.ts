// Hệ thống bom: định nghĩa 5 loại bom + mô phỏng bom rơi từ phương tiện.
// Đây là cơ chế mô phỏng hư cấu trong game sandbox — không phản ánh thực tế.
import { WORLD_W, WORLD_H } from "../data";
import type { Vehicle } from "../vehicle/vehicle";

export interface BombType {
  id: string;
  name: string;        // tên hiển thị
  radius: number;      // bán kính vùng ảnh hưởng (m)
  lethal: number;      // bán kính sát thương chí mạng (m)
  crater: number;      // bán kính vết cháy/sẹo đất (m)
  power: number;       // mức phá hủy công trình 0..1
  fallTime: number;    // thời gian rơi (giây)
  shake: number;       // biên độ rung camera (px)
  debris: number;      // số mảnh vỡ
  smoke: number;       // số cụm khói
  nuclear: boolean;    // có cột khói hình nấm
  color: string;       // màu thân bom
  desc: string;
}

export const BOMB_TYPES: BombType[] = [
  {
    id: "small", name: "Small Bomb",
    radius: 26, lethal: 9, crater: 13, power: 0.25,
    fallTime: 0.95, shake: 7, debris: 14, smoke: 4, nuclear: false,
    color: "#8fa3b8", desc: "Vùng nổ nhỏ — phá hủy thấp, phù hợp thử nghiệm.",
  },
  {
    id: "medium", name: "Medium Bomb",
    radius: 44, lethal: 17, crater: 23, power: 0.45,
    fallTime: 1.15, shake: 12, debris: 24, smoke: 6, nuclear: false,
    color: "#c9a15a", desc: "Vùng nổ trung bình, hủy hại một khu nhà nhỏ.",
  },
  {
    id: "heavy", name: "Heavy Bomb",
    radius: 70, lethal: 29, crater: 40, power: 0.7,
    fallTime: 1.45, shake: 18, debris: 34, smoke: 9, nuclear: false,
    color: "#d96a3b", desc: "Phá hủy lớn — san phẳng cả dãy nhà.",
  },
  {
    id: "massive", name: "Massive Bomb",
    radius: 105, lethal: 44, crater: 66, power: 0.9,
    fallTime: 1.8, shake: 26, debris: 44, smoke: 13, nuclear: false,
    color: "#b13a3a", desc: "Vùng phá hủy rất lớn, sóng xung kích lan xa.",
  },
  {
    id: "nuclear", name: "Nuclear Simulation",
    radius: 250, lethal: 130, crater: 165, power: 1,
    fallTime: 2.6, shake: 44, debris: 60, smoke: 26, nuclear: true,
    color: "#f4e7b0", desc: "Mô phỏng nổ hạt nhân — cột khói hình nấm, ảnh hưởng cực lớn.",
  },
];

export function bombByIdx(i: number): BombType {
  return BOMB_TYPES[Math.max(0, Math.min(BOMB_TYPES.length - 1, i))];
}

interface FallingBomb {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;          // thời gian đã rơi
  type: BombType;
  spin: number;
}

const MAX_BOMBS = 8; // tối đa 8 bom rơi cùng lúc — trên hết thì từ chối thả

export class BombSystem {
  private pool: FallingBomb[] = [];
  onLand?: (x: number, y: number, type: BombType) => void;
  onRelease?: (type: BombType) => void; // để phát tiếng rít lúc bắt đầu rơi

  constructor() {
    for (let i = 0; i < MAX_BOMBS; i++) {
      this.pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, type: BOMB_TYPES[0], spin: 0 });
    }
  }

  get activeCount(): number {
    let n = 0;
    for (const b of this.pool) if (b.active) n++;
    return n;
  }

  // Thả bom từ phương tiện: xuất phát từ mũi xe, kế thừa vận tốc xe để
  // điểm rơi luôn TRƯỚC xe (không nổ ngay dưới xe khi đang di chuyển).
  dropFromVehicle(car: Vehicle, type: BombType): boolean {
    const b = this.alloc();
    if (!b) return false;
    const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
    const launch = car.spec.length / 2 + 2.2;
    b.x = car.x + cos * launch;
    b.y = car.y + sin * launch;
    // điểm rơi = vị trí bơm + vận tốc (kế thừa 55%) + đẩy tới tối thiểu 6 m
    b.vx = car.vx * 0.55 + cos * 5.5;
    b.vy = car.vy * 0.55 + sin * 5.5;
    b.t = 0;
    b.type = type;
    b.spin = Math.random() * Math.PI * 2;
    this.onRelease?.(type);
    return true;
  }

  // Thả bom vào vị trí mục tiêu (chọn bằng chuột/cảm ứng): bom rơi từ trên
  // trời xuống điểm đó, kéo theo chút gió ngẫu nhiên.
  dropAtTarget(tx: number, ty: number, type: BombType): boolean {
    const b = this.alloc();
    if (!b) return false;
    b.x = Math.max(4, Math.min(WORLD_W - 4, tx));
    b.y = Math.max(4, Math.min(WORLD_H - 4, ty));
    b.vx = (Math.random() - 0.5) * 3;
    b.vy = (Math.random() - 0.5) * 3;
    b.t = 0;
    b.type = type;
    b.spin = Math.random() * Math.PI * 2;
    this.onRelease?.(type);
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
      // gió hãm nhẹ để bom có cảm giác "rơi thẳng đứng dần"
      const damp = Math.exp(-dt * 0.5);
      b.vx *= damp; b.vy *= damp;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.t >= b.type.fallTime) {
        b.active = false;
        this.onLand?.(b.x, b.y, b.type);
      }
    }
  }

  // Cao độ 0..1 của bom đang rơi (1 = mới thả, 0 = chạm đất)
  private alt(b: FallingBomb): number {
    const k = 1 - b.t / b.type.fallTime;
    return Math.max(0, k);
  }

  draw(ctx: CanvasRenderingContext2D, camera: { sx(x: number): number; sy(y: number): number; zoom: number }) {
    const h = ctx.canvas.height / (window.devicePixelRatio || 1);
    for (const b of this.pool) {
      if (!b.active) continue;
      const px = camera.sx(b.x);
      const py = camera.sy(b.y);
      if (px < -60 || py > h + 60) continue;
      const z = camera.zoom;
      const alt = this.alt(b);
      const lift = alt * alt * (14 + b.type.radius * 0.16); // "độ cao" quy px màn hình
      const size = Math.max(3, Math.min(13, z * 0.9)) * (0.75 + alt * 0.5);
      // bóng đổ dưới đất
      ctx.fillStyle = `rgba(0,0,0,${0.34 - alt * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(px, py, size * 0.9, size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      // thân bom trên cao (offset lên trên = cảm giác đang rơi)
      ctx.save();
      ctx.translate(px - b.vx * 2.2, py - lift);
      ctx.rotate(b.spin + b.t * 9);
      ctx.fillStyle = b.type.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.42, size, 0, 0, Math.PI * 2);
      ctx.fill();
      // đuôi bom
      ctx.fillStyle = "rgba(230,230,235,0.5)";
      ctx.fillRect(-size * 0.14, -size * 1.5, size * 0.28, size * 0.8);
      ctx.restore();
      // vệt gió cắt qua khi rơi
      if (alt > 0.15) {
        ctx.strokeStyle = `rgba(255,255,255,${0.10 + alt * 0.14})`;
        ctx.lineWidth = Math.max(1, size * 0.22);
        ctx.beginPath();
        ctx.moveTo(px - b.vx * 4, py - lift + size * 1.6);
        ctx.lineTo(px - b.vx * 2.4, py - lift - size * 1.2);
        ctx.stroke();
      }
    }
  }

  clear() {
    for (const b of this.pool) b.active = false;
  }
}
