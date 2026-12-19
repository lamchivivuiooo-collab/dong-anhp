// Hiệu ứng vụ nổ nhiều lớp: lóe sáng -> cầu lửa -> sóng xung kích -> mảnh vỡ
// -> khói đen bốc lên (nuclear: cột khói hình nấm). Tất cả dùng object pooling,
// có giới hạn số hạt và tự dọn dẹp — không cấp phát object mới trong frame.
// Camera shake + lóe sáng toàn màn hình cho Nuclear Simulation.

interface Debris {
  active: boolean;
  x: number; y: number;
  vx: number; vy: number;
  rot: number; vr: number;
  size: number;
  life: number; maxLife: number;
  shade: number;
}

interface SmokePuff {
  active: boolean;
  x: number; y: number;
  vx: number; vy: number;   // gió + bay lên (vy âm = trôi về "trên" map)
  r: number; grow: number;
  life: number; maxLife: number;
  dark: number;             // 0..1 độ đen
  layer: number;            // 0 = thấp, 1 = cao (nuclear)
}

interface Flash { x: number; y: number; t: number; dur: number; r: number; nuclear: boolean; }
interface Ring  { x: number; y: number; t: number; dur: number; rMax: number; w: number; }

export class ExplosionEffects {
  private debris: Debris[] = [];
  private smoke: SmokePuff[] = [];
  private flashes: Flash[] = [];
  private rings: Ring[] = [];
  private debrisIdx = 0;
  private smokeIdx = 0;
  private frameCount = 0;
  private screenFlash = 0;      // 0..1 lóe trắng toàn màn hình (nuclear)
  // camera shake
  shakeAmp = 0;
  shakeX = 0;
  shakeY = 0;

  onDebrisLand?: (x: number, y: number) => void;

  constructor() {
    // pools tĩnh — không tạo/hủy object trong game loop
    for (let i = 0; i < 260; i++) {
      this.debris.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, size: 0, life: 0, maxLife: 1, shade: 0 });
    }
    for (let i = 0; i < 420; i++) {
      this.smoke.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 1, grow: 0, life: 0, maxLife: 1, dark: 1, layer: 0 });
    }
  }

  private allocDebris(): Debris {
    // vòng qua pool lấy slot inactive, nếu đầy thì ghi đè slot cũ nhất
    for (let k = 0; k < this.debris.length; k++) {
      const d = this.debris[this.debrisIdx];
      this.debrisIdx = (this.debrisIdx + 1) % this.debris.length;
      if (!d.active) return d;
    }
    const d = this.debris[this.debrisIdx];
    this.debrisIdx = (this.debrisIdx + 1) % this.debris.length;
    return d;
  }

  private allocSmoke(): SmokePuff {
    for (let k = 0; k < this.smoke.length; k++) {
      const s = this.smoke[this.smokeIdx];
      this.smokeIdx = (this.smokeIdx + 1) % this.smoke.length;
      if (!s.active) return s;
    }
    const s = this.smoke[this.smokeIdx];
    this.smokeIdx = (this.smokeIdx + 1) % this.smoke.length;
    return s;
  }

  // Gọi khi bom nổ: sinh toàn bộ chuỗi hiệu ứng cho 1 vụ
  explode(x: number, y: number, cfg: {
    radius: number; debris: number; smoke: number; shake: number; nuclear: boolean;
  }) {
    // 1. lóe sáng
    this.flashes.push({ x, y, t: 0, dur: cfg.nuclear ? 0.3 : 0.16, r: cfg.radius * 0.75, nuclear: cfg.nuclear });
    if (cfg.nuclear) this.screenFlash = 1;
    // 2. sóng xung kích: 2 vòng
    this.rings.push({ x, y, t: 0, dur: 0.55, rMax: cfg.radius * 1.15, w: 3.2 });
    this.rings.push({ x, y, t: -0.08, dur: 0.8, rMax: cfg.radius * 0.8, w: 1.6 });
    // 3. mảnh vỡ
    for (let i = 0; i < cfg.debris; i++) {
      const d = this.allocDebris();
      const a = Math.random() * Math.PI * 2;
      const sp = (18 + Math.random() * 46) * (0.5 + cfg.radius / 120);
      d.active = true;
      d.x = x; d.y = y;
      d.vx = Math.cos(a) * sp;
      d.vy = Math.sin(a) * sp;
      d.rot = Math.random() * Math.PI * 2;
      d.vr = (Math.random() - 0.5) * 14;
      d.size = 0.25 + Math.random() * 0.6;
      d.maxLife = 1.6 + Math.random() * 2.4;
      d.life = d.maxLife;
      d.shade = Math.random();
    }
    // 4. khói: cụm thấp + cột (nuclear có cột cao kéo dài)
    const wind = 0.6 + Math.random() * 1.2;
    for (let i = 0; i < cfg.smoke; i++) {
      const s = this.allocSmoke();
      const a = Math.random() * Math.PI * 2;
      const rr = Math.random() * cfg.radius * 0.4;
      s.active = true;
      s.x = x + Math.cos(a) * rr;
      s.y = y + Math.sin(a) * rr;
      s.vx = Math.cos(a) * 1.5 + wind;
      s.vy = Math.sin(a) * 1.5 - 1.4 - Math.random() * 1.6;
      s.r = 3 + Math.random() * (cfg.radius * 0.16);
      s.grow = (cfg.radius * 0.035) * (0.7 + Math.random() * 0.8);
      s.maxLife = cfg.nuclear ? 9 + Math.random() * 5 : 4 + Math.random() * 3;
      s.life = s.maxLife;
      s.dark = 0.75 + Math.random() * 0.25;
      s.layer = cfg.nuclear && i < cfg.smoke * 0.45 ? 1 : 0;
    }
    // nuclear: cột nấm — chuỗi cụm lớn bốc thẳng đứng theo thời gian (spawn rải)
    if (cfg.nuclear) {
      for (let i = 0; i < 14; i++) {
        const s = this.allocSmoke();
        s.active = true;
        s.x = x + (Math.random() - 0.5) * 10;
        s.y = y + (Math.random() - 0.5) * 10;
        s.vx = (Math.random() - 0.5) * 2;
        s.vy = -6 - Math.random() * 5;
        s.r = 8 + Math.random() * 14;
        s.grow = 2.4 + Math.random() * 2.4;
        s.maxLife = 11 + Math.random() * 6;
        s.life = s.maxLife * 0.999;
        s.dark = 0.9;
        s.layer = 1;
        // trễ bằng life dương giả: đặt maxLife lớn, life = maxLife - delay
        s.life = s.maxLife - i * 0.35;
      }
    }
    // 5. rung camera
    this.shakeAmp = Math.max(this.shakeAmp, cfg.shake);
  }

  step(dt: number) {
    this.frameCount++;
    // shake decay + offset ngẫu nhiên (chỉ đổi mỗi 2 frame cho đỡ rùng rọng)
    this.shakeAmp *= Math.exp(-dt * 3.6);
    if (this.shakeAmp < 0.15) this.shakeAmp = 0;
    if (this.frameCount % 2 === 0) {
      const a = Math.random() * Math.PI * 2;
      this.shakeX = Math.cos(a) * this.shakeAmp;
      this.shakeY = Math.sin(a) * this.shakeAmp;
    }
    if (this.screenFlash > 0) this.screenFlash = Math.max(0, this.screenFlash - dt * 2.2);

    for (const f of this.flashes) f.t += dt;
    while (this.flashes.length && this.flashes[0].t > this.flashes[0].dur) this.flashes.shift();

    for (const r of this.rings) r.t += dt;
    while (this.rings.length && this.rings[0].t > this.rings[0].dur) this.rings.shift();

    for (const d of this.debris) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) { d.active = false; continue; }
      const damp = Math.exp(-dt * 2.6);
      d.vx *= damp; d.vy *= damp;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vr * dt;
    }

    for (const s of this.smoke) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r += s.grow * dt;
      s.vx *= Math.exp(-dt * 0.35);
      s.vy *= Math.exp(-dt * 0.22);
    }
  }

  // Vẽ các lớp DƯỚI xe: cầu lửa sát mặt đất + mảnh vỡ
  drawGround(ctx: CanvasRenderingContext2D) {
    // mảnh vỡ
    let drew = false;
    for (const d of this.debris) {
      if (!d.active) continue;
      if (!drew) { ctx.save(); drew = true; }
      const a = Math.min(1, d.life / d.maxLife * 2.2);
      ctx.globalAlpha = a;
      ctx.fillStyle = d.shade > 0.5 ? "#3a322a" : "#54483a";
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillRect(-d.size / 2, -d.size / 2, d.size, d.size * 0.7);
      ctx.restore();
    }
    if (drew) ctx.restore();
  }

  // Vẽ lớp KHÔNG KHÍ (trên xe): lóe sáng, cầu lửa, sóng xung kích
  drawAir(ctx: CanvasRenderingContext2D) {
    if (!this.flashes.length && !this.rings.length) return;
    ctx.save();
    for (const f of this.flashes) {
      const k = Math.max(0, f.t / f.dur);
      const r = f.r * (0.4 + k * 0.85);
      const a = (1 - k) * (1 - k);
      // lóe trắng lõi
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, `rgba(255,255,240,${0.95 * a})`);
      g.addColorStop(0.3, `rgba(255,214,120,${0.8 * a})`);
      g.addColorStop(0.65, `rgba(255,120,40,${0.55 * a})`);
      g.addColorStop(1, "rgba(120,40,10,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
      // cầu lửa viền gồ ghề (vài cụm tròn lệch tâm)
      for (let i = 0; i < 5; i++) {
        const aa = (i / 5) * Math.PI * 2 + k * 2.4;
        const rr = r * 0.42 * (0.7 + (i % 3) * 0.18);
        ctx.fillStyle = `rgba(${230 - i * 18},${110 + i * 12},30,${0.5 * a})`;
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(aa) * r * 0.24, f.y + Math.sin(aa) * r * 0.24, rr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const rg of this.rings) {
      if (rg.t < 0) continue;
      const k = rg.t / rg.dur;
      const r = rg.rMax * Math.sqrt(k);
      const a = (1 - k) * 0.85;
      ctx.strokeStyle = `rgba(255,240,220,${a * 0.55})`;
      ctx.lineWidth = rg.w * (1 - k) + 0.4;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, r, 0, Math.PI * 2);
      ctx.stroke();
      // vòng bụi mờ theo sau
      ctx.strokeStyle = `rgba(200,180,150,${a * 0.3})`;
      ctx.lineWidth = rg.w * (2.4 - k) + 1;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, r * 0.86, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Vẽ khói (lớp trên cùng, phủ cả xe lẫn nhà) — culled theo viewport ước lượng
  drawSmoke(ctx: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }) {
    let drew = false;
    for (const s of this.smoke) {
      if (!s.active) continue;
      if (s.x < view.x - s.r * 2 || s.x > view.x + view.w + s.r * 2 ||
          s.y < view.y - s.r * 2 || s.y > view.y + view.h + s.r * 2) continue;
      if (!drew) { ctx.save(); drew = true; }
      const k = s.life / s.maxLife; // 1 -> 0
      const a = Math.min(1, k * 1.6) * 0.62;
      const dark = Math.round(18 + (1 - s.dark) * 60);
      ctx.globalAlpha = a;
      ctx.fillStyle = `rgb(${dark},${dark - 4},${dark - 8})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      // lõi sáng hơn chút khi mới sinh (lửa còn đỏ dưới khói)
      if (k > 0.82) {
        ctx.globalAlpha = (k - 0.82) * 2.4;
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
        g.addColorStop(0, "rgba(255,150,40,0.75)");
        g.addColorStop(1, "rgba(255,150,40,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (drew) { ctx.globalAlpha = 1; ctx.restore(); }
  }

  // Lóe trắng toàn màn hình (nuclear)
  drawScreenFlash(ctx: CanvasRenderingContext2D, wCss: number, hCss: number) {
    if (this.screenFlash <= 0) return;
    ctx.save();
    ctx.fillStyle = `rgba(255,252,240,${this.screenFlash * 0.85})`;
    ctx.fillRect(0, 0, wCss, hCss);
    ctx.restore();
  }

  resetAll() {
    for (const d of this.debris) d.active = false;
    for (const s of this.smoke) s.active = false;
    this.flashes.length = 0;
    this.rings.length = 0;
    this.shakeAmp = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.screenFlash = 0;
  }
}
