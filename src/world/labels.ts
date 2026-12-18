// Nhãn thông minh theo mức zoom: tên đường xoay theo hướng đường,
// tên địa điểm (POI) với chấm màu. Ẩn/hiện + co giãn theo zoom, không che xe.
import { DATA, ROAD_CLASSES_MAIN, WORLD_W, WORLD_H } from "../data";
import type { Camera } from "../core/camera";

const POI_COLORS: Record<string, string> = {
  marketplace: "#f7b32b", school: "#5fd879", hospital: "#ff6b81",
  police: "#6aa9ff", fuel: "#ffb02e", community_centre: "#c792ea",
  place_of_worship: "#e8d38d", sports_centre: "#7ee787", bank: "#79c0ff",
  kindergarten: "#5fd879", college: "#5fd879", library: "#79c0ff",
  restaurant: "#ffb02e", cafe: "#ffb02e", clinic: "#ff6b81",
  pharmacy: "#ff6b81", default: "#d9e3ee",
};

const AREA_LABELS = [
  { n: "UY NỖ", x: 0.42, y: 0.52 },
  { n: "THƯỢNG OAI", x: 0.60, y: 0.26 },
  { n: "XÓM HẬU", x: 0.82, y: 0.42 },
  { n: "CHỢ TÓ", x: 0.60, y: 0.56 },
  { n: "ĐÔNG ANH", x: 0.22, y: 0.80 },
];

export class LabelSystem {
  enabled = true;

  draw(ctx: CanvasRenderingContext2D, cam: Camera, dpr: number, carX: number, carY: number) {
    if (!this.enabled) return;
    const zdev = cam.zoom * dpr;
    const view = { x: cam.viewLeft, y: cam.viewTop, w: cam.viewWidth, h: cam.viewHeight };

    ctx.save();
    ctx.resetTransform();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Nhãn vùng lớn khi zoom xa
    if (zdev < 1.5) {
      ctx.font = `700 ${Math.round(11 + 10 * (1.5 - Math.min(zdev, 1.5)))}px -apple-system, sans-serif`;
      for (const a of AREA_LABELS) {
        const wx = a.x * WORLD_W, wy = a.y * WORLD_H;
        if (wx < view.x - 60 || wx > view.x + view.w + 60 || wy < view.y - 40 || wy > view.y + view.h + 40) continue;
        const sx = cam.sx(wx), sy = cam.sy(wy);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(8,12,18,0.85)";
        ctx.fillStyle = "rgba(238,243,248,0.95)";
        ctx.strokeText(a.n, sx, sy);
        ctx.fillText(a.n, sx, sy);
      }
    }

    // POI: hiện khi trung bình, mờ dần khi zoom to (nhãn gốc trong ảnh đã rõ)
    if (zdev > 0.9 && zdev < 3.6) {
      const alpha = Math.min(1, Math.max(0, (3.6 - zdev) / 0.8)) * 0.95;
      const fs = Math.max(10, Math.min(13, 9 + zdev * 1.6));
      ctx.font = `600 ${fs}px -apple-system, sans-serif`;
      for (const p of DATA.pois) {
        if (p.x < view.x - 30 || p.x > view.x + view.w + 30 || p.y < view.y - 20 || p.y > view.y + view.h + 20) continue;
        // tránh nhãn đè lên xe
        const d = Math.hypot(p.x - carX, p.y - carY) * cam.zoom;
        if (d < 46) continue;
        const sx = cam.sx(p.x), sy = cam.sy(p.y);
        const col = POI_COLORS[p.k] ?? POI_COLORS.default;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(sx, sy - fs * 0.9, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(8,12,18,0.8)";
        ctx.strokeText(p.n, sx, sy + fs * 0.4);
        ctx.fillStyle = "#eef3f8";
        ctx.fillText(p.n, sx, sy + fs * 0.4);
        ctx.globalAlpha = 1;
      }
    }

    // Tên đường: hiện dần theo class khi zoom vào
    const roadAlpha = zdev < 0.8 ? 0 : Math.min(1, (zdev - 0.8) / 0.5);
    if (roadAlpha > 0.02) {
      const list = DATA.roadLabels;
      // ưu tiên: đường chính trước
      let drawn = 0;
      const maxLabels = zdev > 2.2 ? 34 : 22;
      const sorted = [...list].sort((a, b) => {
        const am = ROAD_CLASSES_MAIN.has(a.c) ? 0 : 1;
        const bm = ROAD_CLASSES_MAIN.has(b.c) ? 0 : 1;
        return am - bm || b.len - a.len;
      });
      for (const rl of sorted) {
        if (drawn >= maxLabels) break;
        const isMain = ROAD_CLASSES_MAIN.has(rl.c);
        const minor = rl.c === "service" || rl.c === "track" || rl.n.startsWith("Ngõ");
        if (minor && zdev < 1.7) continue;
        if (!isMain && zdev < 1.1) continue;
        if (rl.x < view.x - 20 || rl.x > view.x + view.w + 20 || rl.y < view.y - 20 || rl.y > view.y + view.h + 20) continue;
        const d = Math.hypot(rl.x - carX, rl.y - carY) * cam.zoom;
        if (d < 52) continue;
        const sx = cam.sx(rl.x), sy = cam.sy(rl.y);
        const fs = Math.max(9.5, Math.min(12.5, 8 + zdev * 1.2));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((rl.a * Math.PI) / 180);
        ctx.font = `600 ${fs}px -apple-system, sans-serif`;
        ctx.globalAlpha = roadAlpha * (isMain ? 1 : 0.82);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(8,12,18,0.8)";
        ctx.fillStyle = isMain ? "#ffe9b8" : "#dbe6f1";
        const txt = rl.n.toUpperCase();
        ctx.strokeText(txt, 0, 0);
        ctx.fillText(txt, 0, 0);
        ctx.restore();
        drawn++;
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }
}
