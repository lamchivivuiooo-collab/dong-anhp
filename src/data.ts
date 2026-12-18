// Dữ liệu bản đồ được sinh bởi pipeline Python (georef + OSM + phát hiện mái đỏ).
import raw from "./data/gamedata.json";

export interface RoadRec { pts: number[][]; w: number; c: string; n: string; }
export interface ObstacleRec { t: "b" | "w" | "l"; pts: number[][]; }
export interface RoadLabel { n: string; x: number; y: number; a: number; c: string; len: number; }
export interface PoiRec { n: string; k: string; x: number; y: number; }
export interface TileRec { l: number; x: number; y: number; file: string; w: number; h: number; }

interface GameData {
  origin: { lat: number; lon: number };
  size: { w: number; h: number };
  native: number;
  levels: { id: number; s: number }[];
  tile: number;
  tiles: TileRec[];
  roads: RoadRec[];
  obstacles: ObstacleRec[];
  roadLabels: RoadLabel[];
  pois: PoiRec[];
  attrib: string;
}

export const DATA = raw as unknown as GameData;
export const WORLD_W = DATA.size.w;
export const WORLD_H = DATA.size.h;

export const ROAD_CLASSES_MAIN = new Set([
  "primary", "secondary", "tertiary", "trunk", "motorway",
  "primary_link", "secondary_link", "tertiary_link",
]);

// Điểm xuất phát: tìm điểm trên đường gần trung tâm khu phố (gần Chợ Tó).
export function findSpawn(): { x: number; y: number; angle: number } {
  const target = { x: WORLD_W * 0.55, y: WORLD_H * 0.58 };
  let best: { x: number; y: number; angle: number } | null = null;
  let bestD = Infinity;
  for (const r of DATA.roads) {
    if (r.w < 4.5) continue;
    const pts = r.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const dx = x2 - x1, dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      let t = ((target.x - x1) * dx + (target.y - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = x1 + t * dx, py = y1 + t * dy;
      const d = Math.hypot(px - target.x, py - target.y);
      if (d < bestD) {
        bestD = d;
        best = { x: px, y: py, angle: Math.atan2(dy, dx) };
      }
    }
  }
  return best ?? { x: WORLD_W / 2, y: WORLD_H / 2, angle: 0 };
}
