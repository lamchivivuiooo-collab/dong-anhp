// Camera bám xe mượt, zoom bằng pinch/chuột/nút, nhìn trước hướng xe.
import { WORLD_W, WORLD_H } from "../data";

export type CameraMode = 0 | 1 | 2;
export const CAMERA_MODE_NAMES = ["Chuẩn", "Gần xe", "Toàn cảnh"];

const MIN_Z = 0.7;    // CSS px trên mét
const MAX_Z = 6.0;

export class Camera {
  x = 0;
  y = 0;
  zoom = 3.4;
  targetZoom = 3.4;
  mode: CameraMode = 0;
  private pinchDist = 0;
  private vw = 1;
  private vh = 1;

  constructor(public canvas: HTMLCanvasElement) {}

  setViewport(wCss: number, hCss: number) {
    this.vw = wCss;
    this.vh = hCss;
  }

  get lookAhead(): number {
    return this.mode === 1 ? 0.18 : this.mode === 2 ? 0.35 : 0.55;
  }

  follow(tx: number, ty: number, vx: number, vy: number, dt: number) {
    const cap = 16;
    const lv = Math.hypot(vx, vy);
    let lx = 0, ly = 0;
    if (lv > 1) {
      const k = Math.min(lv, 22) / 22 * Math.min(lv, cap) * this.lookAhead / lv;
      lx = vx * k;
      ly = vy * k;
    }
    const k = 1 - Math.exp(-dt * 4.5);
    this.x += (tx + lx - this.x) * k;
    this.y += (ty + ly - this.y) * k;
    const kz = 1 - Math.exp(-dt * 6);
    this.zoom += (this.targetZoom - this.zoom) * kz;
    this.clamp();
  }

  clamp() {
    const halfW = this.vw / 2 / this.zoom;
    const halfH = this.vh / 2 / this.zoom;
    const margin = 26;
    this.x = Math.max(Math.min(halfW - margin, WORLD_W / 2), Math.min(this.x, Math.max(halfW - margin, WORLD_W - halfW + margin)));
    this.y = Math.max(Math.min(halfH - margin, WORLD_H / 2), Math.min(this.y, Math.max(halfH - margin, WORLD_H - halfH + margin)));
  }

  zoomBy(dir: number) {
    this.targetZoom = Math.max(MIN_Z, Math.min(MAX_Z, this.targetZoom * (dir > 0 ? 1.28 : 1 / 1.28)));
  }

  resetZoom() {
    this.targetZoom = 3.4;
  }

  cycleMode() {
    this.mode = ((this.mode + 1) % 3) as CameraMode;
    if (this.mode === 2) this.targetZoom = Math.max(MIN_Z, 1.0);
    else if (this.mode === 1) this.targetZoom = Math.min(MAX_Z, 4.4);
    else this.targetZoom = 3.4;
    return CAMERA_MODE_NAMES[this.mode];
  }

  // --- pinch / wheel ---
  pinchStart(d: number) { this.pinchDist = d; }
  pinchMove(d: number) {
    if (this.pinchDist > 0 && d > 0) {
      const f = d / this.pinchDist;
      if (Math.abs(f - 1) > 0.01) {
        this.targetZoom = Math.max(MIN_Z, Math.min(MAX_Z, this.targetZoom * f));
        this.pinchDist = d;
      }
    }
  }
  pinchEnd() { this.pinchDist = 0; }

  wheel(dy: number) {
    this.zoomBy(dy < 0 ? 1 : -1);
  }

  // world -> screen (CSS px)
  sx(wx: number): number { return (wx - this.x) * this.zoom + this.vw / 2; }
  sy(wy: number): number { return (wy - this.y) * this.zoom + this.vh / 2; }

  get viewLeft(): number { return this.x - this.vw / 2 / this.zoom; }
  get viewTop(): number { return this.y - this.vh / 2 / this.zoom; }
  get viewWidth(): number { return this.vw / this.zoom; }
  get viewHeight(): number { return this.vh / this.zoom; }
  get minZ(): number { return MIN_Z; }
  get maxZ(): number { return MAX_Z; }
}
