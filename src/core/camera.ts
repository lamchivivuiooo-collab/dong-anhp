// Camera tự do kiểu mô phỏng từ trên cao (bỏ camera bám xe).
// - Pan: kéo một ngón / chuột trái giữ kéo / phím WASD-mũi tên, có quán tính
//   nhẹ sau khi thả tay → chuyển động mượt, không giật.
// - Zoom: pinch hai ngón (neo theo điểm giữa hai ngón), con lăn chuột (neo
//   theo con trỏ), nút +/−.
// - Giới hạn: luôn nằm trong thế giới, không cho đi ra ngoài bản đồ.
import { WORLD_W, WORLD_H } from "../data";

const MIN_Z = 0.5;    // CSS px trên mét (toàn cảnh xa nhất)
const MAX_Z = 6.0;    // gần nhất

export class Camera {
  x = 0;                 // tâm camera (world m) — vị trí thực
  y = 0;
  zoom = 1;
  targetZoom = 1;        // zoom được làm mượt tới
  private vw = 1;
  private vh = 1;
  // quán tính pan (world m/s)
  private vx = 0;
  private vy = 0;
  // trạng thái pinch
  private pinchDist = 0;
  private pinchMid = { x: 0, y: 0 };

  setViewport(wCss: number, hCss: number) {
    this.vw = wCss;
    this.vh = hCss;
  }

  // Đặt tâm camera tức thời (khởi đầu / reset)
  setCenter(x: number, y: number) {
    this.x = this.clampX(x);
    this.y = this.clampY(y);
  }

  // Pan trực tiếp 1:1 khi kéo tay (không trễ — thao tác phải bám theo ngón).
  // Ghi nhận vận tốc để có quán tính khi thả tay.
  panBy(dxWorld: number, dyWorld: number) {
    this.x += dxWorld;
    this.y += dyWorld;
    this.clamp();
    this.vx = dxWorld * 12;   // xấp xỉ vận tốc gần nhất (đơn vị/giây ước lượng)
    this.vy = dyWorld * 12;
  }

  // Pan bằng bàn phím: tốc độ tỉ lệ viewport / zoom (cảm giác đồng đều mọi zoom)
  panKeyboard(dt: number, ax: number, ay: number) {
    const speed = (Math.max(this.vw, this.vh) / this.zoom) * 0.75;
    if (ax || ay) {
      this.x += ax * speed * dt;
      this.y += ay * speed * dt;
      this.clamp();
    }
    void this.vx; void this.vy; // phím pan không tạo quán tính
  }

  // Quán tính sau khi thả tay + làm mượt zoom. Luôn giữ camera trong thế giới.
  update(dt: number) {
    if (Math.abs(this.vx) > 0.01 || Math.abs(this.vy) > 0.01) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const damp = Math.exp(-dt * 5.5);
      this.vx *= damp;
      this.vy *= damp;
      if (Math.abs(this.vx) < 0.4) this.vx = 0;
      if (Math.abs(this.vy) < 0.4) this.vy = 0;
    }
    const kz = 1 - Math.exp(-dt * 8.5);
    this.zoom += (this.targetZoom - this.zoom) * kz;
    if (Math.abs(this.zoom - this.targetZoom) < 0.0008) this.zoom = this.targetZoom;
    this.clamp();
  }

  private clampX(x: number): number {
    const halfW = this.vw / 2 / this.zoom;
    if (WORLD_W <= this.vw / this.zoom) return WORLD_W / 2; // thế giới hẹp hơn màn hình
    const margin = 20;
    return Math.max(halfW - margin, Math.min(x, WORLD_W - halfW + margin));
  }
  private clampY(y: number): number {
    const halfH = this.vh / 2 / this.zoom;
    if (WORLD_H <= this.vh / this.zoom) return WORLD_H / 2;
    const margin = 20;
    return Math.max(halfH - margin, Math.min(y, WORLD_H - halfH + margin));
  }
  clamp() {
    this.x = this.clampX(this.x);
    this.y = this.clampY(this.y);
  }

  // --- zoom ---
  zoomBy(dir: number) {
    this.targetZoom = Math.max(MIN_Z, Math.min(MAX_Z, this.targetZoom * (dir > 0 ? 1.32 : 1 / 1.32)));
  }
  resetZoom() {
    this.targetZoom = 1.7;
  }

  // Zoom neo theo điểm màn hình (px CSS): điểm thế giới dưới (sx,sy) đứng yên.
  zoomAtScreen(sx: number, sy: number, factor: number) {
    const nz = Math.max(MIN_Z, Math.min(MAX_Z, this.targetZoom * factor));
    const applied = nz / this.targetZoom;
    // world point dưới con trỏ (theo zoom hiện tại)
    const wx = this.x + (sx - this.vw / 2) / this.zoom;
    const wy = this.y + (sy - this.vh / 2) / this.zoom;
    this.targetZoom = nz;
    // sau khi zoom, tâm phải dịch để điểm (wx,wy) vẫn dưới (sx,sy)
    // dùng zoom hiện tại + áp dụng dần qua update() — xấp xỉ bằng zoom đích
    this.x = wx - (sx - this.vw / 2) / nz;
    this.y = wy - (sy - this.vh / 2) / nz;
    this.clamp();
    void applied;
  }

  // --- pinch hai ngón ---
  pinchStart(dist: number, midX: number, midY: number) {
    this.pinchDist = dist;
    this.pinchMid.x = midX;
    this.pinchMid.y = midY;
  }
  pinchMove(dist: number, midX: number, midY: number) {
    if (this.pinchDist > 0 && dist > 0) {
      const f = dist / this.pinchDist;
      if (Math.abs(f - 1) > 0.008) {
        this.zoomAtScreen(this.pinchMid.x, this.pinchMid.y, f);
        this.pinchDist = dist;
      }
    }
    // kéo hai ngón = pan theo điểm giữa
    if (this.pinchDist > 0) {
      const dx = (midX - this.pinchMid.x) / this.zoom;
      const dy = (midY - this.pinchMid.y) / this.zoom;
      if (dx || dy) {
        this.x -= dx;
        this.y -= dy;
        this.clamp();
      }
    }
    this.pinchMid.x = midX;
    this.pinchMid.y = midY;
  }
  pinchEnd() { this.pinchDist = 0; }

  wheel(dy: number, sx?: number, sy?: number) {
    const f = dy < 0 ? 1.22 : 1 / 1.22;
    if (sx !== undefined && sy !== undefined) this.zoomAtScreen(sx, sy, f);
    else this.zoomBy(dy < 0 ? 1 : -1);
  }

  // world -> screen (CSS px)
  sx(wx: number): number { return (wx - this.x) * this.zoom + this.vw / 2; }
  sy(wy: number): number { return (wy - this.y) * this.zoom + this.vh / 2; }

  // screen -> world (CHÍNH XÁC theo zoom + tâm camera hiện tại)
  worldX(sx: number): number { return this.x + (sx - this.vw / 2) / this.zoom; }
  worldY(sy: number): number { return this.y + (sy - this.vh / 2) / this.zoom; }

  get viewLeft(): number { return this.x - this.vw / 2 / this.zoom; }
  get viewTop(): number { return this.y - this.vh / 2 / this.zoom; }
  get viewWidth(): number { return this.vw / this.zoom; }
  get viewHeight(): number { return this.vh / this.zoom; }
  get minZ(): number { return MIN_Z; }
  get maxZ(): number { return MAX_Z; }
}
