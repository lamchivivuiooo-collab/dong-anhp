// Vật lý xe top-down (CHỈ CÒN DÀNH CHO THAM KHẢO — gameplay v1.2 không dùng xe;
// module này không được import trong main.ts nên không nằm trong bản build).
export interface ControlState {
  gas: number;        // 0..1
  brake: number;      // 0..1 (phanh / lùi)
  steer: number;      // -1 trái .. +1 phải
  handbrake: number;  // 0..1
  boost: boolean;
}

export interface VehicleSpec {
  length: number;      // m
  width: number;       // m
  vMax: number;        // m/s
  vMaxRev: number;
  accel: number;       // m/s^2
  brakeDecel: number;
  gripNormal: number;  // hệ số triệt vận tốc ngang (1/s)
  gripHand: number;
  steerRate: number;   // rad/s tối đa
  name: string;
}

export const SEDAN: VehicleSpec = {
  length: 4.3,
  width: 1.82,
  vMax: 26.5,          // ~95 km/h
  vMaxRev: 7.5,
  accel: 6.0,
  brakeDecel: 11.5,
  gripNormal: 6.2,
  gripHand: 1.7,
  steerRate: 2.35,
  name: "Sedan",
};

export class Vehicle {
  x = 0;
  y = 0;
  angle = 0;           // rad, 0 = hướng đông
  vx = 0;
  vy = 0;
  angVel = 0;
  spec: VehicleSpec;
  crashImpact = 0;     // tốc độ va chạm gần nhất (để sound/HUD đọc)
  onRoad = true;
  skidding = 0;        // 0..1 mức trượt (cho âm thanh + vết phanh)

  constructor(spec: VehicleSpec = SEDAN) {
    this.spec = spec;
  }

  get speedKmh(): number {
    return Math.hypot(this.vx, this.vy) * 3.6;
  }

  get forwardSpeed(): number {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }

  get lateralSpeed(): number {
    return -this.vx * Math.sin(this.angle) + this.vy * Math.cos(this.angle);
  }

  reset(x: number, y: number, angle: number) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.angVel = 0;
    this.skidding = 0;
    this.crashImpact = 0;
  }

  step(dt: number, c: ControlState) {
    const s = this.spec;
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    let vLong = this.vx * cos + this.vy * sin;      // theo chiều mũi xe
    let vLat = -this.vx * sin + this.vy * cos;      // ngang (dương = phải)

    const surface = this.onRoad ? 1 : 0.62;         // ngoài đường bám kém hơn
    const boostMul = c.boost ? 1.45 : 1;

    // --- động cơ / phanh ---
    if (c.gas > 0) {
      if (vLong >= -0.4) {
        const room = Math.max(0, 1 - vLong / (s.vMax * boostMul));
        vLong += c.gas * s.accel * boostMul * surface * (0.35 + 0.65 * room) * dt;
      } else {
        vLong += s.brakeDecel * dt; // đang lùi mà tăng => phanh
      }
    }
    if (c.brake > 0) {
      if (vLong > 0.4) {
        vLong -= c.brake * s.brakeDecel * surface * dt;
        if (vLong < 0) vLong = 0;
      } else {
        vLong -= c.brake * s.accel * 0.62 * surface * dt; // lùi
        if (vLong < -s.vMaxRev) vLong = -s.vMaxRev;
      }
    }

    // lực cản lăn + gió
    vLong -= vLong * (0.28 + (this.onRoad ? 0 : 0.85)) * dt;
    vLong -= vLong * Math.abs(vLong) * 0.0042 * dt;
    if (Math.abs(vLong) < 0.05 && c.gas === 0 && c.brake === 0) vLong = 0;
    if (vLong > s.vMax * boostMul) vLong = s.vMax * boostMul;

    // --- bám đường ngang ---
    const grip = (c.handbrake > 0.5 ? s.gripHand : s.gripNormal) * (this.onRoad ? 1 : 0.55);
    const latBefore = vLat;
    vLat *= Math.exp(-grip * dt);

    // --- đánh lái ---
    const speedFactor = Math.min(Math.abs(vLong) / 5.5, 1.25);
    const highSpeedDamp = 1 / (1 + Math.abs(vLong) * 0.028);
    let targetAngVel = c.steer * s.steerRate * speedFactor * highSpeedDamp * Math.sign(vLong || 1);
    if (c.handbrake > 0.5 && Math.abs(vLong) > 3) {
      // phanh tay + lái => xoay mạnh hơn (drift)
      targetAngVel += c.steer * 1.15 * Math.sign(vLong);
    }
    this.angVel += (targetAngVel - this.angVel) * Math.min(1, dt * 9);
    this.angle += this.angVel * dt * Math.min(1, Math.abs(vLong) / 1.4);

    // quán tính trượt ngang khi cua nhanh: giới hạn lực bám -> vLat còn sót lại
    if (Math.abs(latBefore) > 2.5 && grip > 3) {
      const excess = Math.abs(latBefore) - 2.5;
      vLat += Math.sign(latBefore) * excess * 0.16; // trượt nhẹ
    }

    this.skidding = Math.min(1, Math.abs(vLat) / 6 + (c.handbrake > 0.5 && Math.abs(vLong) > 3 ? 0.4 : 0));

    // tổng hợp lại vận tốc theo hướng mới
    const c2 = Math.cos(this.angle);
    const s2 = Math.sin(this.angle);
    this.vx = c2 * vLong - s2 * vLat;
    this.vy = s2 * vLong + c2 * vLat;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }
}
