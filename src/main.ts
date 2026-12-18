// Dong Anh Driving Simulator — điều phối chính.
import "./styles.css";
import { DATA, findSpawn, WORLD_W, WORLD_H } from "./data";
import { Loop } from "./core/loop";
import { InputSystem } from "./core/input";
import { Camera, CAMERA_MODE_NAMES } from "./core/camera";
import { Vehicle, SEDAN } from "./vehicle/vehicle";
import { renderCarSprite, type CarSprite } from "./vehicle/sprite";
import { PhysicsWorld } from "./physics/collision";
import { TileSystem } from "./world/tiles";
import { LabelSystem } from "./world/labels";
import { SkidMarks } from "./world/skidmarks";
import { AudioSystem } from "./audio/audio";
import { registerSW } from "./pwa/register";

const VERSION = "1.0.0";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const canvas = $("game") as HTMLCanvasElement;
const ctx = canvas.getContext("2d", { alpha: false })!;

const menu = $("menu");
const hud = $("hud");
const loadBar = $("loadBar");
const loadText = $("loadText");
const speedVal = $("speedVal");
const toast = $("toast");
const pauseOverlay = $("pauseOverlay");
const settingsOverlay = $("settingsOverlay");

const input = new InputSystem(document.body);
const camera = new Camera(canvas);
const tiles = new TileSystem();
const labels = new LabelSystem();
const skids = new SkidMarks();
const audio = new AudioSystem();
const physics = new PhysicsWorld();
const car = new Vehicle(SEDAN);
let carSprite: CarSprite | null = null;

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
// Safari iOS: chặn pinch-zoom của TRANG web (trình duyệt chiếm cử chỉ hai ngón),
// game tự xử lý pinch zoom trên canvas riêng. Không ảnh hưởng desktop.
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("gesturechange", (e) => e.preventDefault());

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
  audio.setEnabled(settings.sound);
}
function saveSettings() {
  try { localStorage.setItem("dads-settings", JSON.stringify(settings)); } catch { /* ignore */ }
}

// ---------- input: touch buttons ----------
function bindHold(id: string, set: (v: boolean) => void) {
  const el = $(id);
  const down = (e: PointerEvent) => {
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    set(true);
    el.classList.add("active");
  };
  const up = (e: PointerEvent) => {
    e.preventDefault();
    set(false);
    el.classList.remove("active");
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("lostpointercapture", () => { set(false); el.classList.remove("active"); });
}
bindHold("tLeft", (v) => (input.touch.left = v));
bindHold("tRight", (v) => (input.touch.right = v));
bindHold("tGas", (v) => (input.touch.gas = v));
bindHold("tBrake", (v) => (input.touch.brake = v));
bindHold("tHand", (v) => (input.touch.hand = v));

// pinch zoom trên canvas
canvas.addEventListener("touchstart", (e) => {
  if (e.touches.length === 2) {
    camera.pinchStart(Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY,
    ));
  }
}, { passive: true });
canvas.addEventListener("touchmove", (e) => {
  if (e.touches.length === 2) {
    camera.pinchMove(Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY,
    ));
  }
}, { passive: true });
canvas.addEventListener("touchend", () => camera.pinchEnd(), { passive: true });
canvas.addEventListener("wheel", (e) => camera.wheel(e.deltaY), { passive: true });
canvas.addEventListener("pointerdown", () => { if (state === "play") audio.start(); }, { once: true });

// ---------- HUD buttons ----------
$("btnPause").addEventListener("click", () => setPause(true));
$("btnResume").addEventListener("click", () => setPause(false));
$("btnQuit").addEventListener("click", () => {
  pauseOverlay.classList.add("hidden");
  menu.classList.remove("hidden");
  hud.classList.add("hidden");
  state = "menu";
  loop.paused = true;
});
$("btnResetPos").addEventListener("click", () => {
  resetCarToRoad();
  pauseOverlay.classList.add("hidden");
  state = "play";
  loop.paused = false;
});
$("btnResetCar").addEventListener("click", () => resetCarToRoad());
$("btnCam").addEventListener("click", () => {
  const name = camera.cycleMode();
  flashToast(`Camera: ${name}`, 1100);
});
$("btnZoomIn").addEventListener("click", () => camera.zoomBy(1));
$("btnZoomOut").addEventListener("click", () => camera.zoomBy(-1));
$("btnResetZoom").addEventListener("click", () => camera.resetZoom());
$("btnSound").addEventListener("click", () => {
  settings.sound = !settings.sound;
  audio.setEnabled(settings.sound);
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
  audio.setEnabled(settings.sound);
  $("lblState").textContent = settings.labels ? "BẬT" : "TẮT";
  saveSettings();
  resize();
  settingsOverlay.classList.add("hidden");
});
input.onPause = () => {
  if (state === "play") setPause(true);
  else if (state === "pause" && settingsOverlay.classList.contains("hidden")) setPause(false);
};
input.onResetCar = () => { if (state === "play") resetCarToRoad(); };
input.onCamera = () => { if (state === "play") camera.cycleMode(); };
input.onZoom = (d) => camera.zoomBy(d);

function setPause(v: boolean) {
  if (state !== "play" && state !== "pause") return;
  state = v ? "pause" : "play";
  loop.paused = v;
  pauseOverlay.classList.toggle("hidden", !v);
}

let toastTimer = 0;
function flashToast(text: string, ms = 1600) {
  toast.textContent = text;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.add("hidden"), ms);
}

// ---------- reset xe về đường gần nhất ----------
function resetCarToRoad() {
  let bx = spawn.x, by = spawn.y, ba = spawn.angle;
  let bestD = Infinity;
  for (const r of DATA.roads) {
    if (r.w < 4) continue;
    const pts = r.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const dx = x2 - x1, dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      let t = ((car.x - x1) * dx + (car.y - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = x1 + t * dx, py = y1 + t * dy;
      const d = Math.hypot(px - car.x, py - car.y);
      if (d < bestD) {
        bestD = d;
        bx = px; by = py; ba = Math.atan2(dy, dx);
      }
    }
  }
  car.reset(bx, by, ba);
  camera.x = bx;
  camera.y = by;
}

// ---------- vòng lặp ----------
physics.crashCallback = (imp) => {
  if (imp > 3.2) audio.crash(imp);
};

const FIXED = 1 / 120;

function step(dt: number) {
  const c = input.state;
  car.onRoad = physics.onRoadAt(car.x, car.y);
  car.step(dt, c);
  physics.resolveVehicle(car);
  // giới hạn trong thế giới
  car.x = Math.max(2, Math.min(WORLD_W - 2, car.x));
  car.y = Math.max(2, Math.min(WORLD_H - 2, car.y));

  // vết phanh: vị trí 2 bánh sau
  const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
  if (car.skidding > 0.25 && Math.hypot(car.vx, car.vy) > 2.5) {
    const rx = -cos * car.spec.length * 0.3, ry = -sin * car.spec.length * 0.3;
    const off = car.spec.width * 0.38;
    const px = car.x + rx, py = car.y + ry;
    skids.add(px - sin * off, py + cos * off, px - sin * off - car.vx * dt * 3, py + cos * off - car.vy * dt * 3, car.skidding);
    skids.add(px + sin * off, py - cos * off, px + sin * off - car.vx * dt * 3, py - cos * off - car.vy * dt * 3, car.skidding);
  }
  skids.step(dt);
  camera.follow(car.x, car.y, car.vx, car.vy, dt);
}

let fpsAcc = 0, fpsN = 0;
function render(frameDt: number) {
  const wCss = window.innerWidth;
  const hCss = window.innerHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 0, wCss, hCss);

  // world transform: 1 đơn vị = 1 mét
  const z = camera.zoom;
  ctx.save();
  ctx.translate(wCss / 2, hCss / 2);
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

  skids.draw(ctx);

  // xe (hiển thị to hơn tỉ lệ bản đồ một chút để dễ nhìn khi lái;
  // va chạm vẫn dùng kích thước vật lý thật trong physics/collision)
  if (carSprite) {
    const s = carSprite;
    const vis = camera.zoom >= 2.5 ? 1.45 : 1.1;
    const wW = (s.canvas.width / s.scale) * vis;
    const wH = (s.canvas.height / s.scale) * vis;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle + Math.PI / 2);
    ctx.drawImage(s.canvas, -wW / 2, -wH / 2, wW, wH);
    ctx.restore();
  }
  ctx.restore();

  // âm thanh theo trạng thái
  const st = input.state;
  audio.update(
    Math.min(1, Math.hypot(car.vx, car.vy) / car.spec.vMax),
    st.gas,
    car.skidding,
    state !== "play",
  );

  // nhãn (screen space)
  labels.draw(ctx, camera, dpr, car.x, car.y);

  // tốc độ
  const kmh = Math.round(car.speedKmh);
  speedVal.textContent = String(kmh);
  ($("btnSound") as HTMLButtonElement).style.opacity = settings.sound ? "1" : "0.45";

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
(window as unknown as Record<string, unknown>).__physics = physics;
(window as unknown as Record<string, unknown>).__car = car;
loop.paused = true;
loop.start();

// ---------- loading & menu ----------
async function startLoading() {
  state = "loading";
  loadText.textContent = "Đang tải bản đồ…";
  carSprite = renderCarSprite(SEDAN);
  await tiles.preloadAround(spawn.x, spawn.y, [1, 2]);
  loadBar.style.width = "100%";
  loadText.textContent = "Sẵn sàng!";
  state = "menu";
}

$("btnPlay").addEventListener("click", async () => {
  if (state === "play") return;
  audio.start();
  menu.classList.add("hidden");
  hud.classList.remove("hidden");
  resetCarToRoad();
  car.reset(spawn.x, spawn.y, spawn.angle);
  camera.x = spawn.x;
  camera.y = spawn.y;
  camera.zoom = 3.4;
  camera.targetZoom = 3.4;
  state = "play";
  loop.paused = false;
  flashToast("WASD / nút cảm ứng để lái — Space phanh tay", 2600);
});

// hiển thị tiến trình khi preload tile xung quanh spawn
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
car.reset(spawn.x, spawn.y, spawn.angle);
camera.x = spawn.x;
camera.y = spawn.y;
camera.zoom = 0.75;
camera.targetZoom = 0.75;
startLoading();

registerSW(() => {
  toast.textContent = "Có phiên bản mới — chạm để cập nhật";
  toast.classList.remove("hidden");
  toast.onclick = () => {
    navigator.serviceWorker?.controller?.postMessage("SKIP_WAITING");
  };
});
