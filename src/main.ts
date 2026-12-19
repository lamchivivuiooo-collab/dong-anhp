// Dong Anh DESTRUCTION SANDBOX v1.2 — mô phỏng phá hủy từ trên cao.
// KHÔNG còn lái xe: người chơi tự do di chuyển góc nhìn trên bản đồ,
// chạm/click vào vị trí bất kỳ để thả bom, theo dõi dân số & công trình,
// khôi phục thế giới bằng một nút. Toàn bộ hệ thống bom/nổ/phá hủy/dân số
// giữ kiến trúc cũ, nâng cấp hiệu ứng và điều khiển camera tự do.
import "./styles.css";
import { DATA, findSpawn, WORLD_W, WORLD_H } from "./data";
import { Loop } from "./core/loop";
import { InputSystem } from "./core/input";
import { Camera } from "./core/camera";
import { TileSystem } from "./world/tiles";
import { LabelSystem } from "./world/labels";
import { EffectsAudio } from "./audio/effects";
import { registerSW } from "./pwa/register";
import { BombSystem, type BombType } from "./weapons/bombs";
import { ExplosionEffects } from "./weapons/effects";
import { DestructionWorld } from "./weapons/destruction";
import { PopulationSystem } from "./npc/population";
import { BombPanelUI } from "./ui/bombpanel";

const VERSION = "1.2.0";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const canvas = $("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d", { alpha: false })!;

const menu = $("menu");
const hud = $("hud");
const loadBar = $("loadBar");
const loadText = $("loadText");
const toast = $("toast");
const pauseOverlay = $("pauseOverlay");
const settingsOverlay = $("settingsOverlay");
const hintBar = $("hintBar");

const input = new InputSystem(document.body);
const camera = new Camera();
const tiles = new TileSystem();
const labels = new LabelSystem();
const fxAudio = new EffectsAudio();

// ---------- hệ thống destruction sandbox ----------
const bombs = new BombSystem();
const effects = new ExplosionEffects();
const destruction = new DestructionWorld();
const population = new PopulationSystem();
const POPULATION_TOTAL = 2000;
let bombsDropped = 0;
let firstExplosion = false;
const bombUI = new BombPanelUI();

// điểm giữa khu phố (gần Chợ Tó) — vị trí camera khởi đầu
const spawn = findSpawn();
let state: "menu" | "loading" | "play" | "pause" = "menu";
let dpr = Math.min(window.devicePixelRatio || 1, 3);

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, settings.hiRes ? 3 : 1.6);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  camera.setViewport(w, h);
}
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 120));
// Safari iOS: thanh địa chỉ / xoay máy đôi khi không fire window.resize
// mà fire visualViewport.resize — lắng nghe cả hai để canvas luôn đúng kích thước.
if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);

// =====================================================================
// CHẶN ZOOM CỦA TRÌNH DUYỆT (Safari iOS phóng to cả trang khi dùng nhiều
// ngón) — sửa tận gốc, tách bạch rõ hai hệ thống:
//   1) Zoom TRANG web (trình duyệt): chặn bằng toàn bộ các lớp dưới đây.
//      iOS Safari >= 10 bỏ qua "user-scalable=no" trong viewport meta, nên
//      phải chặn bằng sự kiện: gesturestart/gesturechange (Safari), touchmove
//      non-passive (chuẩn W3C), và chặn double-tap zoom.
//   2) Zoom BẢN ĐỒ trong game: xử lý riêng bằng Pointer Events trên canvas
//      (pinch hai ngón neo theo điểm giữa) — KHÔNG bị ảnh hưởng bởi lớp chặn
//      phía dưới vì preventDefault không làm mất các sự kiện pointer/touch,
//      chỉ tắt hành vi mặc định của trình duyệt.
// =====================================================================
document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });
document.addEventListener("gesturechange", (e) => e.preventDefault(), { passive: false });
document.addEventListener("gestureend", (e) => e.preventDefault(), { passive: false });
// pinch trang web: mọi cử chạm >= 2 ngón bất kể đang ở đâu đều bị chặn
document.addEventListener("touchmove", (e) => {
  if (e.touches.length >= 2) e.preventDefault();
}, { passive: false });
// double-tap zoom trang web: chặn khi hai lần chạm cách nhau < 320 ms
let lastTouchEnd = 0;
document.addEventListener("touchend", (e) => {
  const now = Date.now();
  if (now - lastTouchEnd <= 320) e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });
// canvas là mặt game: chặn mọi hành vi chạm mặc định (kể cả nhấn giữ → menu iOS)
canvas.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
canvas.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
canvas.addEventListener("touchend", (e) => e.preventDefault(), { passive: false });
canvas.addEventListener("touchcancel", (e) => e.preventDefault(), { passive: false });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });

// ---------- settings ----------
const settings = {
  sound: true,
  labels: true,
  hiRes: true,
};
function loadSettings() {
  try {
    const raw = localStorage.getItem("dads-settings");
    if (raw) Object.assign(settings, JSON.parse(raw));
  } catch { /* ignore */ }
  labels.enabled = settings.labels;
  fxAudio.enabled = settings.sound;
}
function saveSettings() {
  try { localStorage.setItem("dads-settings", JSON.stringify(settings)); } catch { /* ignore */ }
}

// =====================================================================
// ĐIỀU KHIỂN CAMERA + CHỌN MỤC TIÊU (Pointer Events thống nhất chuột/cảm ứng)
// - Kéo một ngón / chuột trái giữ kéo: pan camera (1:1 mượt, có quán tính).
// - Hai ngón: pinch zoom neo theo điểm giữa hai ngón (không trôi màn hình).
// - Con lăn chuột: zoom neo theo con trỏ.
// - Chạm/ngắn hoặc click ngắn (không kéo): THẢ BOM tại điểm đó (toạ độ thế
//   giới được quy đổi chính xác từ màn hình qua camera.zoom + camera tâm).
// - Kéo dài/pan KHÔNG bao giờ kích hoạt thả bom; nút UI nằm trên HUD riêng
//   nên chạm vào nút không trượt xuống canvas.
// =====================================================================
interface Ptr { x: number; y: number; sx: number; sy: number; t: number; }
const pointers = new Map<number, Ptr>();
let gesture: "idle" | "tap" | "pan" | "pinch" = "idle";
let tapCandidate: { x: number; y: number; sx: number; sy: number; t: number } | null = null;

const TAP_MAX_MS = 400;     // thời gian tối đa của một "chạm ngắn"
const TAP_MAX_DRIFT = 10;   // px CSS: cho phép lệch nhẹ khi tap

function activePointers(): Ptr[] {
  const out: Ptr[] = [];
  pointers.forEach((p) => out.push(p));
  return out;
}

canvas.addEventListener("pointerdown", (e) => {
  if (state !== "play") return;
  if (bombUI.isOpen() || bombUI.isConfirmOpen()) return;
  fxAudio.start();
  if (e.pointerType === "mouse" && e.button !== 0) return;
  // đang pinch thì ngón thêm vào không đổi trạng thái gesture
  const p: Ptr = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() };
  pointers.set(e.pointerId, p);
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  const n = pointers.size;
  if (n === 2) {
    // vào pinch: hủy tap đang chờ
    tapCandidate = null;
    gesture = "pinch";
    const [a, b] = activePointers();
    camera.pinchStart(Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2);
  } else if (n === 1) {
    gesture = "tap";
    tapCandidate = { x: p.x, y: p.y, sx: p.x, sy: p.y, t: p.t };
  }
});

canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId);
  if (!p || state !== "play") return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;

  if (gesture === "pinch" && pointers.size >= 2) {
    const [a, b] = activePointers();
    camera.pinchMove(Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2);
    return;
  }
  if (gesture === "tap" && tapCandidate) {
    const drift = Math.hypot(p.x - tapCandidate.sx, p.y - tapCandidate.sy);
    if (drift > 8) { gesture = "pan"; tapCandidate = null; }
  }
  if (gesture === "pan") {
    camera.panBy(-dx / camera.zoom, -dy / camera.zoom);
  }
});

function releasePointer(e: PointerEvent) {
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  try { canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  if (state !== "play") { gesture = "idle"; tapCandidate = null; return; }

  // ngón còn lại sau pinch: kết thúc pinch, không chuyển sang pan (tránh giật)
  if (gesture === "pinch") {
    if (pointers.size < 2) {
      camera.pinchEnd();
      gesture = "idle";
      if (pointers.size === 1) pointers.clear();
    }
    return;
  }
  // tap → thả bom tại đúng điểm đã chạm (không phải vị trí kéo)
  if (gesture === "tap" && tapCandidate && p) {
    const dt = performance.now() - tapCandidate.t;
    const drift = Math.hypot(p.x - tapCandidate.sx, p.y - tapCandidate.sy);
    if (dt <= TAP_MAX_MS && drift <= TAP_MAX_DRIFT) {
      const wx = camera.worldX(tapCandidate.sx);
      const wy = camera.worldY(tapCandidate.sy);
      // giới hạn vào thế giới
      dropBombAt(Math.max(4, Math.min(WORLD_W - 4, wx)), Math.max(4, Math.min(WORLD_H - 4, wy)));
    }
    tapCandidate = null;
    gesture = "idle";
  }
}
canvas.addEventListener("pointerup", releasePointer);
canvas.addEventListener("pointercancel", releasePointer);

// chuột: con lăn zoom neo theo con trỏ
canvas.addEventListener("wheel", (e) => {
  if (state !== "play") return;
  camera.wheel(e.deltaY, e.clientX, e.clientY);
}, { passive: true });

// =====================================================================
// THẢ BOM & VỤ NỔ
// =====================================================================
function dropBombAt(wx: number, wy: number): boolean {
  if (state !== "play") return false;
  const ok = bombs.dropAtTarget(wx, wy, bombUI.selected);
  if (ok) {
    bombsDropped++;
    fxAudio.uiTick();
    population.panicNear(wx, wy, bombUI.selected.radius * 1.35);
    flashToast(`${bombUI.selected.name} — mục tiêu đã đánh dấu, bom đang rơi…`, 1200);
  } else {
    flashToast("Quá nhiều bom đang rơi — chờ chút!", 1200);
  }
  return ok;
}

function explodeAt(x: number, y: number, type: BombType) {
  // LOD: chất lượng hiệu ứng theo mức zoom (nhìn xa → ít hạt) + cài đặt hiRes
  const quality = Math.max(0.4, Math.min(1, (camera.zoom / 1.4) * (settings.hiRes ? 1 : 0.75)));
  // 1. hiệu ứng hình ảnh + rung camera
  effects.explode(x, y, {
    radius: type.radius, debris: type.debris, smoke: type.smoke,
    shake: type.shake, nuclear: type.nuclear, palette: type.palette, quality,
  });
  // 2. phá hủy công trình + sẹo đất
  destruction.applyBlast(x, y, type);
  destruction.scorch(x, y, type.crater, type.nuclear);
  // 3. dân số
  population.applyBlast(x, y, type);
  // 4. âm thanh suy hao theo khoảng cách tới camera
  const d = Math.hypot(x - camera.x, y - camera.y);
  const dn = Math.min(1, d / 700);
  const pan = Math.max(-1, Math.min(1, (x - camera.x) / 320));
  const size = Math.min(1, type.radius / 250);
  fxAudio.boom(size, dn, pan);
  fxAudio.crumble(size, dn, pan);
  if (type.radius >= 70) fxAudio.fire(size, dn, pan);
  // 5. ẩn gợi ý thao tác sau vụ nổ đầu tiên
  if (!firstExplosion) {
    firstExplosion = true;
    hintBar.classList.add("gone");
  }
}

bombs.onRelease = (x, y, type) => {
  const d = Math.hypot(x - camera.x, y - camera.y);
  fxAudio.whistle(type.fallTime, Math.min(1, d / 700), Math.max(-1, Math.min(1, (x - camera.x) / 320)), type.whistle);
};
bombs.onTrail = (x, y, alt, type) => effects.spawnTrail(x, y, alt, type.palette);
bombs.onLand = (x, y, type) => explodeAt(x, y, type);

// ---------- HUD buttons ----------
$("btnPause").addEventListener("click", () => setPause(true));
$("btnResume").addEventListener("click", () => setPause(false));
$("btnQuit").addEventListener("click", () => {
  pauseOverlay.classList.add("hidden");
  menu.classList.remove("hidden");
  hud.classList.add("hidden");
  state = "menu";
  loop.paused = true;
  bombUI.close();
  bombUI.hideConfirm();
  bombUI.hideHud();
});
$("btnZoomIn").addEventListener("click", () => camera.zoomBy(1));
$("btnZoomOut").addEventListener("click", () => camera.zoomBy(-1));
$("btnResetZoom").addEventListener("click", () => camera.resetZoom());
$("btnSound").addEventListener("click", () => {
  settings.sound = !settings.sound;
  fxAudio.enabled = settings.sound;
  ($("btnSound") as HTMLButtonElement).style.opacity = settings.sound ? "1" : "0.45";
  saveSettings();
});
$("btnSettings").addEventListener("click", () => {
  settingsOverlay.classList.remove("hidden");
  ($("setSound") as HTMLInputElement).checked = settings.sound;
  ($("setLabels") as HTMLInputElement).checked = settings.labels;
  ($("setHiRes") as HTMLInputElement).checked = settings.hiRes;
  $("lblState").textContent = settings.labels ? "BẬT" : "TẮT";
});
$("btnSettingsBack").addEventListener("click", () => {
  settings.sound = ($("setSound") as HTMLInputElement).checked;
  settings.labels = ($("setLabels") as HTMLInputElement).checked;
  settings.hiRes = ($("setHiRes") as HTMLInputElement).checked;
  labels.enabled = settings.labels;
  fxAudio.enabled = settings.sound;
  $("lblState").textContent = settings.labels ? "BẬT" : "TẮT";
  saveSettings();
  resize();
  settingsOverlay.classList.add("hidden");
});
input.onPause = () => {
  if (state === "play") setPause(true);
  else if (state === "pause" && settingsOverlay.classList.contains("hidden")) setPause(false);
};
input.onZoom = (d) => camera.zoomBy(d);
input.onResetZoom = () => camera.resetZoom();
input.onBombToggle = () => { if (state === "play") bombUI.toggle(); };
input.onBombSelect = (n) => { bombUI.select(n); };

// nút UI bom
$("btnBomb").addEventListener("click", () => { if (state === "play") bombUI.toggle(); });
$("btnWorld").addEventListener("click", () => { if (state === "play") bombUI.showConfirm(); });
$("btnWorldPanel").addEventListener("click", () => { if (state === "play") bombUI.showConfirm(); });
$("btnWorld2").addEventListener("click", () => { setPause(false); bombUI.showConfirm(); });
bombUI.onConfirmReset = () => resetWorld();
bombUI.onUiSound = () => fxAudio.uiTick();

function resetWorld() {
  bombs.clear();
  effects.resetAll();
  destruction.resetAll();
  population.resetAll();
  bombsDropped = 0;
  flashToast("KHÔI PHỤC THẾ GIỚI — bản đồ & dân số đã trở về trạng thái ban đầu", 2600);
}

function setPause(v: boolean) {
  if (state !== "play" && state !== "pause") return;
  state = v ? "pause" : "play";
  loop.paused = v;
  pauseOverlay.classList.toggle("hidden", !v);
  if (v) bombUI.close();
}

let toastTimer = 0;
function flashToast(text: string, ms = 1600) {
  toast.textContent = text;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.add("hidden"), ms);
}

// ---------- vòng lặp ----------
const FIXED = 1 / 120;

function step(dt: number) {
  // pan bằng bàn phím (máy tính)
  const ax = input.panAxis;
  if (ax.x || ax.y) camera.panKeyboard(dt, ax.x, ax.y);
  camera.update(dt);       // quán tính + làm mượt zoom

  // ---- destruction sandbox ----
  bombs.step(dt);          // bom rơi -> onLand -> explodeAt
  effects.step(dt);        // hạt/nhóm hiệu ứng + rung camera
  population.step(dt, camera.x, camera.y);
}

let fpsAcc = 0, fpsN = 0;
function render(frameDt: number) {
  const wCss = window.innerWidth;
  const hCss = window.innerHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 0, wCss, hCss);

  // world transform: 1 đơn vị = 1 mét (+ camera shake khi có nổ)
  const z = camera.zoom;
  const shakeX = effects.shakeX;
  const shakeY = effects.shakeY;
  ctx.save();
  ctx.translate(wCss / 2 + shakeX, hCss / 2 + shakeY);
  ctx.scale(z, z);
  ctx.translate(-camera.x, -camera.y);

  // tiles
  const zdev = z * dpr;
  const level = tiles.pickLevel(zdev);
  const view = { x: camera.viewLeft, y: camera.viewTop, w: camera.viewWidth, h: camera.viewHeight };
  const lvS = DATA.levels.find((l) => l.id === level)!.s;
  for (const t of tiles.visibleTiles(level, view)) {
    const src = tiles.sourceOf(t);
    if (!src) continue;
    const wx = t.x * DATA.tile * lvS;
    const wy = t.y * DATA.tile * lvS;
    const ww = (t.w * lvS) + 0.35;
    const wh = (t.h * lvS) + 0.35;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(src as CanvasImageSource, wx, wy, ww, wh);
  }

  // sẹo đất (vết cháy) — 1 blit
  destruction.drawScorch(ctx, view);
  // đổ nát + nhà hư hại đè lên công trình
  destruction.drawRubble(ctx, view);
  // dân số NPC
  population.draw(ctx, view, z);
  // mảnh vỡ + tàn lửa + đốm lửa (dưới khói)
  effects.drawGround(ctx);

  // dấu mục tiêu + thân bom đang rơi
  bombs.draw(ctx, camera, view);
  // cầu lửa / lóe sáng / sóng xung kích
  effects.drawAir(ctx);
  // bụi + khói trên cùng (LOD theo zoom)
  effects.drawSmoke(ctx, view, Math.max(0.4, Math.min(1, z / 1.2)));
  ctx.restore();

  // nhãn (screen space)
  labels.draw(ctx, camera, dpr);

  // lóe trắng toàn màn hình (nuclear)
  effects.drawScreenFlash(ctx, wCss, hCss);

  ($("btnSound") as HTMLButtonElement).style.opacity = settings.sound ? "1" : "0.45";

  // HUD thống kê (throttle trong bombpanel) + trạng thái bom đang rơi
  bombUI.updateStats(population.stats, bombsDropped, destruction.destroyedCount);
  bombUI.setFlight(bombs.activeCount > 0);

  // fps debug ẩn (console)
  fpsAcc += frameDt; fpsN++;
  if (fpsAcc >= 2) {
    (window as unknown as { __fps?: number }).__fps = Math.round(fpsN / fpsAcc);
    fpsAcc = 0; fpsN = 0;
  }
}

const loop = new Loop(FIXED, step, render);
(window as unknown as Record<string, unknown>).__cam = camera;
(window as unknown as Record<string, unknown>).__data = DATA;
(window as unknown as Record<string, unknown>).__pop = population;
loop.paused = true;
loop.start();

// ---------- loading & menu ----------
async function startLoading() {
  state = "loading";
  loadText.textContent = "Đang tải bản đồ…";
  await tiles.preloadAround(spawn.x, spawn.y, [1, 2]);
  loadBar.style.width = "100%";
  loadText.textContent = "Sẵn sàng!";
  state = "menu";
}

$("btnPlay").addEventListener("click", async () => {
  if (state === "play") return;
  fxAudio.start();
  menu.classList.add("hidden");
  hud.classList.remove("hidden");
  bombUI.showHud();
  camera.setCenter(spawn.x, spawn.y);
  camera.zoom = 1.7;
  camera.targetZoom = 1.7;
  state = "play";
  loop.paused = false;
  flashToast("Chạm vào bản đồ để thả bom — kéo để di chuyển, hai ngón để thu/phóng", 3000);
});

// hiển thị tiến trình khi preload tile xung quanh khu phố
tiles.onLoad = (l, total) => {
  const pct = Math.round((l / Math.max(total, 1)) * 100);
  loadBar.style.width = `${pct}%`;
  loadText.textContent = `Đang tải bản đồ… ${pct}%`;
};

// ---------- boot ----------
loadSettings();
resize();
// ảnh nền menu: dùng tile overview (set bằng JS để đường dẫn tương đối luôn đúng)
menu.style.backgroundImage =
  `linear-gradient(rgba(10,14,20,0.55), rgba(10,14,20,0.82)), url("./map0_0_0.jpg")`;
$("verText").textContent = VERSION;
$("menuVer").textContent = `Phiên bản ${VERSION} — Destruction Sandbox (không lái xe)`;
camera.setCenter(spawn.x, spawn.y);
camera.zoom = 0.75;
camera.targetZoom = 0.75;
population.spawn(POPULATION_TOTAL);
startLoading();

registerSW(() => {
  toast.textContent = "Có phiên bản mới — chạm để cập nhật";
  toast.classList.remove("hidden");
  toast.onclick = () => {
    navigator.serviceWorker?.controller?.postMessage("SKIP_WAITING");
  };
});
