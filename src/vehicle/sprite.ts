// Vẽ sprite xe sedan top-down đẹp (thân, kính, đèn, bánh xe có góc lái,
// bóng đổ) vào offscreen canvas lúc khởi động — không dùng hình chữ nhật trơn.
import type { VehicleSpec } from "./vehicle";


// roundRect không có sẵn trên iOS 15 — dùng helper tự vẽ
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}

export interface CarSprite {
  canvas: HTMLCanvasElement;
  scale: number; // px trên mét
  lenPx: number;
  wPx: number;
}

export function renderCarSprite(spec: VehicleSpec, pxPerM = 58, accent = "#e63c2f"): CarSprite {
  const L = spec.length * pxPerM;
  const W = spec.width * pxPerM;
  const pad = Math.ceil(pxPerM * 0.35);
  const w = Math.ceil(W + pad * 2 + 12);
  const h = Math.ceil(L + pad * 2 + 12);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const cx = w / 2;
  const cy = h / 2;

  // xe nằm dọc: mũi hướng LÊN (góc -90°), khi vẽ sẽ rotate theo heading + 90°
  g.save();
  g.translate(cx, cy);

  // bóng đổ
  g.fillStyle = "rgba(0,0,0,0.42)";
  rr(g, -W / 2 + 4, -L / 2 + 7, W, L, W * 0.3);
  g.fill();

  // 4 bánh xe (dưới thân) — cặp trước có thể quay
  const wheelW = pxPerM * 0.26;
  const wheelL = pxPerM * 0.72;
  const axleF = -L * 0.30;
  const axleR = L * 0.30;
  const halfT = W / 2 - wheelW * 0.45;
  g.fillStyle = "#15161a";
  for (const [ax, off] of [[axleF, -halfT], [axleF, halfT], [axleR, -halfT], [axleR, halfT]] as const) {
    g.save();
    g.translate(off, ax);
    rr(g, -wheelW / 2, -wheelL / 2, wheelW, wheelL, wheelW * 0.36);
    g.fill();
    g.restore();
  }

  // thân xe: dạng thoi bo tròn (mũi + đuôi thon)
  const bodyGrad = g.createLinearGradient(-W / 2, 0, W / 2, 0);
  bodyGrad.addColorStop(0, shade(accent, -32));
  bodyGrad.addColorStop(0.32, accent);
  bodyGrad.addColorStop(0.62, lighten(accent, 26));
  bodyGrad.addColorStop(1, shade(accent, -46));
  g.fillStyle = bodyGrad;
  g.beginPath();
  const r = W * 0.34;
  g.moveTo(-W / 2 + r, -L / 2);
  g.lineTo(W / 2 - r, -L / 2);
  g.quadraticCurveTo(W / 2, -L / 2, W / 2, -L / 2 + r * 1.35);
  g.lineTo(W / 2, L / 2 - r * 1.5);
  g.quadraticCurveTo(W / 2, L / 2, W / 2 - r, L / 2);
  g.lineTo(-W / 2 + r, L / 2);
  g.quadraticCurveTo(-W / 2, L / 2, -W / 2, L / 2 - r * 1.5);
  g.lineTo(-W / 2, -L / 2 + r * 1.35);
  g.quadraticCurveTo(-W / 2, -L / 2, -W / 2 + r, -L / 2);
  g.closePath();
  g.fill();
  g.lineWidth = Math.max(1, pxPerM * 0.035);
  g.strokeStyle = "rgba(0,0,0,0.35)";
  g.stroke();

  // ca-pô trước (khe cóc)
  g.strokeStyle = "rgba(0,0,0,0.28)";
  g.beginPath();
  g.moveTo(-W * 0.34, -L * 0.34);
  g.quadraticCurveTo(0, -L * 0.30, W * 0.34, -L * 0.34);
  g.stroke();

  // khoang kính trước + sau
  g.fillStyle = "rgba(28, 38, 48, 0.92)";
  rr(g, -W * 0.36, -L * 0.26, W * 0.72, L * 0.16, 3);
  g.fill();
  rr(g, -W * 0.34, L * 0.18, W * 0.68, L * 0.13, 3);
  g.fill();

  // mái xe (giữa)
  g.fillStyle = shade(accent, -14);
  rr(g, -W * 0.40, -L * 0.08, W * 0.80, L * 0.26, W * 0.14);
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.14)";
  g.stroke();

  // gương chiếu hậu
  g.fillStyle = shade(accent, -20);
  g.fillRect(-W / 2 - 3, -L * 0.24, 5, 6);
  g.fillRect(W / 2 - 2, -L * 0.24, 5, 6);

  // đèn pha
  g.fillStyle = "#ffe9a8";
  rr(g, -W * 0.40, -L / 2 + 2, W * 0.24, 5, 2);
  g.fill();
  rr(g, W * 0.16, -L / 2 + 2, W * 0.24, 5, 2);
  g.fill();
  // đèn hậu
  g.fillStyle = "#ff4b3a";
  rr(g, -W * 0.42, L / 2 - 7, W * 0.26, 5, 2);
  g.fill();
  rr(g, W * 0.16, L / 2 - 7, W * 0.26, 5, 2);
  g.fill();

  g.restore();
  return { canvas, scale: pxPerM, lenPx: L, wPx: W };
}

function shade(hex: string, amt: number): string {
  const c = hexToRgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`;
}
function lighten(hex: string, amt: number): string {
  return shade(hex, amt);
}
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
