// Hiệu ứng vụ nổ nhiều lớp cho Destruction Sandbox:
//   Giai đoạn 1 (bom rơi): vệt khói + gió cắt do BombSystem sinh (onTrail → spawnTrail).
//   Giai đoạn 2 (kích nổ): lóe sáng → cầu lửa nhiều cụm gồ ghề → sóng xung kích
//     (vòng không khí + vòng bụi) → bụi tung tóe → mảnh vỡ văng theo vật lý +
//     tàn lửa (ember) rơi xiên → rung camera.
//   Giai đoạn 3 (sau nổ): đốm lửa cháy lay lắt quanh miệng hố → khói đen bốc
//     thành cột (nuclear: mây hình nấm) → tan dần tự nhiên; mảnh vỡ nằm lại đất.
// Toàn bộ dùng object pooling có giới hạn + LOD theo mức zoom — không cấp phát
// object mới trong frame, không quá tải hạt trên máy yếu.
import type { BombPalette } from "./bombs";

interface Debris {
  active: boolean;
  x: number; y: number;
  vx: number; vy: number;
  rot: number; vr: number;
  size: number;
  life: number; maxLife: number;
  shade: number;
  ember: boolean;          // tàn lửa sáng rực rồi tắt
}

interface SmokePuff {
  active: boolean;
  x: number; y: number;
  vx: number; vy: number;
  r: number; grow: number;
  life: number; maxLife: number;
  dark: number;            // 0..1 độ đen
  layer: number;           // 0 = thấp, 1 = cột cao, 2 = chỏm nấm
  delay: number;           // trễ trước khi xuất hiện (cột nấm)
  fireGlow: number;        // 0..1 ánh lửa dưới khói lúc mới sinh
}

interface DustPuff {
  active: boolean;
  x: number; y: number;
  dx: number; dy: number;  // hướng lan
  spd: number;
  r: number; grow: number;
  life: number; maxLife: number;
}

interface FirePatch {
  active: boolean;
  x: number; y: number;
  r: number;
  life: number; maxLife: number;
  seed: number;
}

interface Flash {
  x: number; y: number;
  t: number; dur: number;
  r: number;
  nuclear: boolean;
  palette: BombPalette;
  seed: number;
}

interface Ring {
  x: number; y: number;
  t: number; dur: number;
  rMax: number; w: number;
  dust: boolean;           // vòng bụi (mờ, rộng) hay vòng không khí (sáng, mỏng)
}

const POOL_DEBRIS = 340;
const POOL_SMOKE = 560;
const POOL_DUST = 96;
const POOL_FIRE = 44;

export class ExplosionEffects {
  private debris: Debris[] = [];
  private smoke: SmokePuff[] = [];
  private dust: DustPuff[] = [];
  private fires: FirePatch[] = [];
  private flashes: Flash[] = [];
  private rings: Ring[] = [];
  private debrisIdx = 0;
  private smokeIdx = 0;
  private dustIdx = 0;
  private fireIdx = 0;
  private frameCount = 0;
  private screenFlash = 0;
  // camera shake
  shakeAmp = 0;
  shakeX = 0;
  shakeY = 0;

  constructor() {
    for (let i = 0; i < POOL_DEBRIS; i++) {
      this.debris.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, size: 0, life: 0, maxLife: 1, shade: 0, ember: false });
    }
    for (let i = 0; i < POOL_SMOKE; i++) {
      this.smoke.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 1, grow: 0, life: 0, maxLife: 1, dark: 1, layer: 0, delay: 0, fireGlow: 0 });
    }
    for (let i = 0; i < POOL_DUST; i++) {
      this.dust.push({ active: false, x: 0, y: 0, dx: 0, dy: 0, spd: 0, r: 1, grow: 0, life: 0, maxLife: 1 });
    }
    for (let i = 0; i < POOL_FIRE; i++) {
      this.fires.push({ active: false, x: 0, y: 0, r: 1, life: 0, maxLife: 1, seed: 0 });
    }
  }

  private allocDebris(): Debris {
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
  private allocDust(): DustPuff {
    for (let k = 0; k < this.dust.length; k++) {
      const d = this.dust[this.dustIdx];
      this.dustIdx = (this.dustIdx + 1) % this.dust.length;
      if (!d.active) return d;
    }
    const d = this.dust[this.dustIdx];
    this.dustIdx = (this.dustIdx + 1) % this.dust.length;
    return d;
  }
  private allocFire(): FirePatch {
    for (let k = 0; k < this.fires.length; k++) {
      const f = this.fires[this.fireIdx];
      this.fireIdx = (this.fireIdx + 1) % this.fires.length;
      if (!f.active) return f;
    }
    const f = this.fires[this.fireIdx];
    this.fireIdx = (this.fireIdx + 1) % this.fires.length;
    return f;
  }

  // Vệt khói nhỏ khi bom đang rơi (được BombSystem gọi ~14 lần/giây/bom)
  spawnTrail(x: number, y: number, alt: number, palette: BombPalette) {
    const s = this.allocSmoke();
    s.active = true;
    s.x = x + (Math.random() - 0.5) * 1.4;
    s.y = y + (Math.random() - 0.5) * 1.4;
    s.vx = (Math.random() - 0.5) * 1.2;
    s.vy = (Math.random() - 0.5) * 1.2;
    s.r = 0.8 + Math.random() * 1.4;
    s.grow = 0.9 + Math.random() * 0.7;
    s.maxLife = 0.7 + Math.random() * 0.7;
    s.life = s.maxLife;
    s.dark = 0.45 + Math.random() * 0.2;   // khói gió màu xám nhạt
    s.layer = 0;
    s.delay = 0;
    s.fireGlow = alt > 0.85 ? 0.35 : 0;    // lóe nhỏ sát chạm đất
    void palette;
  }

  // Gọi khi bom nổ: sinh toàn bộ chuỗi hiệu ứng cho 1 vụ.
  // quality 0..1: LOD theo zoom/máy (giảm số hạt khi nhìn xa hoặc máy yếu).
  explode(x: number, y: number, cfg: {
    radius: number; debris: number; smoke: number; shake: number;
    nuclear: boolean; palette: BombPalette; quality?: number;
  }) {
    const q = Math.max(0.35, Math.min(1, cfg.quality ?? 1));
    const nDebris = Math.max(6, Math.round(cfg.debris * q));
    const nSmoke = Math.max(3, Math.round(cfg.smoke * q));
    const nDust = Math.max(6, Math.round((6 + cfg.radius * 0.1) * q));

    // 1. lóe sáng
    this.flashes.push({ x, y, t: 0, dur: cfg.nuclear ? 0.32 : 0.16, r: cfg.radius * 0.78, nuclear: cfg.nuclear, palette: cfg.palette, seed: Math.random() * 1000 });
    if (cfg.nuclear) this.screenFlash = 1;
    // 2. sóng xung kích: vòng không khí sáng + vòng bụi mờ theo sau
    this.rings.push({ x, y, t: 0, dur: 0.55, rMax: cfg.radius * 1.18, w: 3.2, dust: false });
    this.rings.push({ x, y, t: -0.08, dur: 0.9, rMax: cfg.radius * 0.9, w: 1.6, dust: false });
    this.rings.push({ x, y, t: -0.05, dur: 1.3, rMax: cfg.radius * 1.05, w: 8, dust: true });
    // 3. bụi lan dọc mặt đất (tung tóe nhanh, tan nhanh)
    for (let i = 0; i < nDust; i++) {
      const d = this.allocDust();
      const a = Math.random() * Math.PI * 2;
      d.active = true;
      d.x = x + Math.cos(a) * 2;
      d.y = y + Math.sin(a) * 2;
      d.dx = Math.cos(a);
      d.dy = Math.sin(a);
      d.spd = (10 + Math.random() * 26) * (0.5 + cfg.radius / 130);
      d.r = 1.6 + Math.random() * 3;
      d.grow = 3.5 + Math.random() * 5;
      d.maxLife = 0.7 + Math.random() * 0.8;
      d.life = d.maxLife;
    }
    // 4. mảnh vỡ: đa số mảnh tối + một phần tàn lửa (ember) có trọng lực
    for (let i = 0; i < nDebris; i++) {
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
      d.ember = Math.random() < (cfg.nuclear ? 0.38 : 0.2);
    }
    // 5. khói: cụm thấp quanh miệng nổ + cột bốc lên
    const wind = 0.6 + Math.random() * 1.2;
    for (let i = 0; i < nSmoke; i++) {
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
      s.layer = 0;
      s.delay = 0;
      s.fireGlow = 1;
    }
    // cột khói bốc lên (mọi loại bom, mạnh hơn khi nuclear)
    const colN = Math.max(3, Math.round((cfg.nuclear ? 14 : 4 + cfg.radius / 30) * q));
    for (let i = 0; i < colN; i++) {
      const s = this.allocSmoke();
      s.active = true;
      s.x = x + (Math.random() - 0.5) * cfg.radius * 0.3;
      s.y = y + (Math.random() - 0.5) * cfg.radius * 0.2;
      s.vx = (Math.random() - 0.5) * 2;
      s.vy = -(2.2 + Math.random() * 2.6) * (cfg.nuclear ? 1.8 : 1);
      s.r = (2.5 + Math.random() * 6) * (cfg.nuclear ? 2.2 : 1);
      s.grow = 1.6 + Math.random() * 2.2;
      s.maxLife = (cfg.nuclear ? 11 + Math.random() * 6 : 5 + Math.random() * 3);
      s.life = s.maxLife;
      s.dark = 0.85 + Math.random() * 0.15;
      s.layer = 1;
      s.delay = i * (cfg.nuclear ? 0.28 : 0.12);   // cột bốc dần từ dưới lên
      s.fireGlow = 0.8;
    }
    // nuclear: chỏm mây hình nấm — cụm lớn lan ngang khi cột đã lên cao
    if (cfg.nuclear) {
      for (let i = 0; i < 12; i++) {
        const s = this.allocSmoke();
        s.active = true;
        s.x = x + (Math.random() - 0.5) * 8;
        s.y = y + (Math.random() - 0.5) * 8;
        s.vx = (Math.random() - 0.5) * 9;
        s.vy = -7 - Math.random() * 3;             // bay lên rồi hãm → lan ngang
        s.r = 10 + Math.random() * 16;
        s.grow = 2.6 + Math.random() * 2.6;
        s.maxLife = 12 + Math.random() * 6;
        s.life = s.maxLife;
        s.dark = 0.88 + Math.random() * 0.12;
        s.layer = 2;
        s.delay = 0.9 + i * 0.3;                   // chỉ hình thành sau khi cột đã bốc
        s.fireGlow = 1;
      }
    }
    // 6. đốm lửa lay lắt quanh miệng hố (sau nổ)
    const nFire = Math.max(2, Math.round((2 + cfg.radius / 32) * q));
    for (let i = 0; i < nFire; i++) {
      const f = this.allocFire();
      const a = Math.random() * Math.PI * 2;
      const rr = Math.random() * cfg.radius * 0.3;
      f.active = true;
      f.x = x + Math.cos(a) * rr;
      f.y = y + Math.sin(a) * rr;
      f.r = 1.2 + Math.random() * (cfg.radius * 0.05);
      f.maxLife = 2.5 + Math.random() * 4.5;
      f.life = f.maxLife;
      f.seed = Math.random() * 1000;
    }
    // 7. rung camera
    this.shakeAmp = Math.max(this.shakeAmp, cfg.shake);
  }

  step(dt: number) {
    this.frameCount++;
    // shake decay + offset ngẫu nhiên (đổi mỗi 2 frame cho đỡ rùng rọng)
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
      // ember có trọng lực nhẹ (rơi xuống) — mảnh thường chỉ hãm dần
      if (d.ember) d.vy += 9 * dt;
      const damp = Math.exp(-dt * (d.ember ? 1.4 : 2.6));
      d.vx *= damp; d.vy *= damp;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vr * dt;
    }

    for (const s of this.smoke) {
      if (!s.active) continue;
      if (s.delay > 0) { s.delay -= dt; continue; }
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r += s.grow * dt;
      s.vx *= Math.exp(-dt * 0.35);
      s.vy *= Math.exp(-dt * (s.layer === 2 ? 0.5 : 0.22)); // chỏm nấm hãm nhanh → lan ngang
      if (s.layer === 2 && s.vy > -0.8) s.vx *= Math.exp(-dt * 0.25);
    }

    for (const d of this.dust) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) { d.active = false; continue; }
      d.x += d.dx * d.spd * dt;
      d.y += d.dy * d.spd * dt;
      d.spd *= Math.exp(-dt * 3.2);
      d.r += d.grow * dt;
    }

    for (const f of this.fires) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) { f.active = false; }
    }
  }

  // Vẽ lớp DƯỚI cùng (trên bản đồ, dưới NPC): mảnh vỡ + tàn lửa + đốm lửa
  drawGround(ctx: CanvasRenderingContext2D) {
    let drew = false;
    // mảnh vỡ nằm lại đất
    for (const d of this.debris) {
      if (!d.active) continue;
      if (!drew) { ctx.save(); drew = true; }
      const a = Math.min(1, (d.life / d.maxLife) * 2.2);
      ctx.globalAlpha = a;
      if (d.ember && d.life / d.maxLife > 0.25) {
        // tàn lửa: chấm cam sáng, tắt dần thành mảnh tối
        const k = d.life / d.maxLife;
        const g = Math.min(1, k * 3);
        ctx.fillStyle = `rgba(255,${Math.round(120 + 90 * g)},30,${(0.9 * g).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(60,40,26,${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = d.shade > 0.5 ? "#3a322a" : "#54483a";
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.fillRect(-d.size / 2, -d.size / 2, d.size, d.size * 0.7);
        ctx.restore();
      }
    }
    // đốm lửa lay lắt quanh hố (nhấp nháy theo seed + thời gian)
    for (const f of this.fires) {
      if (!f.active) continue;
      if (!drew) { ctx.save(); drew = true; }
      const k = f.life / f.maxLife;
      const flick = 0.55 + 0.45 * Math.sin(f.seed + this.frameCount * 0.31) * Math.sin(f.seed * 1.7 + this.frameCount * 0.13);
      const r = f.r * (0.75 + flick * 0.35) * (0.5 + k * 0.5);
      const a = Math.min(1, k * 2) * (0.35 + flick * 0.3);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, `rgba(255,170,60,${a.toFixed(3)})`);
      g.addColorStop(0.55, `rgba(230,80,25,${(a * 0.7).toFixed(3)})`);
      g.addColorStop(1, "rgba(120,30,8,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (drew) { ctx.globalAlpha = 1; ctx.restore(); }
  }

  // Vẽ lớp KHÔNG KHÍ: lóe sáng + cầu lửa nhiều cụm gồ ghề + sóng xung kích
  drawAir(ctx: CanvasRenderingContext2D) {
    if (!this.flashes.length && !this.rings.length) return;
    ctx.save();
    for (const f of this.flashes) {
      const k = Math.max(0, f.t / f.dur);
      const r = f.r * (0.4 + k * 0.9);
      const a = (1 - k) * (1 - k);
      const P = f.palette;
      // lóe trắng lõi
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, hexA(P.core, 0.97 * a));
      g.addColorStop(0.3, hexA(P.mid, 0.82 * a));
      g.addColorStop(0.65, hexA(P.outer, 0.58 * a));
      g.addColorStop(1, "rgba(120,40,10,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
      // cầu lửa gồ ghề: nhiều cụm lệch tâm xoay theo thời gian (tự nhiên, không phải hình tròn phẳng)
      const wob = 1 + Math.sin(f.seed) * 0.25;
      for (let i = 0; i < 7; i++) {
        const aa = (i / 7) * Math.PI * 2 + k * 2.8 + f.seed;
        const rr = r * (0.3 + ((i * 37 + Math.floor(f.seed)) % 5) * 0.045) * wob;
        ctx.fillStyle = hexA(P.mid, (0.55 - i * 0.04) * a);
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(aa) * r * 0.26, f.y + Math.sin(aa) * r * 0.26, rr, 0, Math.PI * 2);
        ctx.fill();
      }
      // lõi lửa trắng đặc (co nhanh)
      ctx.fillStyle = hexA(P.core, a * 0.9);
      ctx.beginPath();
      ctx.arc(f.x, f.y, r * (0.42 - k * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const rg of this.rings) {
      if (rg.t < 0) continue;
      const k = rg.t / rg.dur;
      const r = rg.rMax * Math.sqrt(k);
      const a = (1 - k) * 0.85;
      if (rg.dust) {
        // vòng bụi: dải mờ rộng lan theo mặt đất
        ctx.strokeStyle = `rgba(190,172,148,${(a * 0.3).toFixed(3)})`;
        ctx.lineWidth = rg.w * (1 - k) + 2;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, r * 0.8, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(255,240,220,${(a * 0.55).toFixed(3)})`;
        ctx.lineWidth = rg.w * (1 - k) + 0.4;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,190,120,${(a * 0.34).toFixed(3)})`;
        ctx.lineWidth = rg.w * (2.2 - k) + 1;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, r * 0.88, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Vẽ bụi + khói (lớp trên cùng). LOD: quality giảm alpha/chi tiết khi zoom xa.
  drawSmoke(ctx: CanvasRenderingContext2D, view: { x: number; y: number; w: number; h: number }, quality = 1) {
    if (quality < 0.5 && this.frameCount % 2 === 1) return; // LOD: skip frame khi chất lượng thấp
    let drew = false;
    // bụi tung tóe
    for (const d of this.dust) {
      if (!d.active) continue;
      if (d.x < view.x - d.r * 2 || d.x > view.x + view.w + d.r * 2 ||
          d.y < view.y - d.r * 2 || d.y > view.y + view.h + d.r * 2) continue;
      if (!drew) { ctx.save(); drew = true; }
      const k = d.life / d.maxLife;
      ctx.globalAlpha = k * 0.4;
      ctx.fillStyle = "rgb(146,132,112)";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // khói chính
    for (const s of this.smoke) {
      if (!s.active) continue;
      if (s.delay > 0) continue;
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
      // ánh lửa đỏ dưới khói lúc mới sinh
      if (s.fireGlow > 0 && k > 0.8) {
        ctx.globalAlpha = (k - 0.8) * 2.2 * s.fireGlow;
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
        g.addColorStop(0, "rgba(255,150,40,0.75)");
        g.addColorStop(1, "rgba(255,150,40,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // viền sáng phía trên chỏm nấm (ánh trời chiếu)
      if (s.layer === 2 && k > 0.3) {
        ctx.globalAlpha = a * 0.25;
        ctx.fillStyle = "rgb(120,116,110)";
        ctx.beginPath();
        ctx.arc(s.x - s.r * 0.18, s.y - s.r * 0.22, s.r * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (drew) { ctx.globalAlpha = 1; ctx.restore(); }
  }

  // Lóe trắng toàn màn hình (nuclear)
  drawScreenFlash(ctx: CanvasRenderingContext2D, wCss: number, hCss: number) {
    if (this.screenFlash <= 0) return;
    ctx.save();
    ctx.fillStyle = `rgba(255,252,240,${(this.screenFlash * 0.85).toFixed(3)})`;
    ctx.fillRect(0, 0, wCss, hCss);
    ctx.restore();
  }

  resetAll() {
    for (const d of this.debris) d.active = false;
    for (const s of this.smoke) s.active = false;
    for (const d of this.dust) d.active = false;
    for (const f of this.fires) f.active = false;
    this.flashes.length = 0;
    this.rings.length = 0;
    this.shakeAmp = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.screenFlash = 0;
  }
}

// helper: hex (#rrggbb) -> rgba() với alpha
function hexA(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
