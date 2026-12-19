// UI Destruction Sandbox: bảng chọn bom, HUD thống kê dân số, chip trạng thái
// và hộp xác nhận KHÔI PHỤC THẾ GIỚI. Vẽ icon bom bằng canvas nhỏ (không dùng
// ảnh ngoài). Cập nhật số liệu HUD theo throttle (chỉ khi giá trị đổi) — không
// đụng DOM mỗi frame.
import { BOMB_TYPES, type BombType } from "../weapons/bombs";
import type { PopStats } from "../npc/population";

export class BombPanelUI {
  selected: BombType = BOMB_TYPES[0];
  onSelectedChanged?: (t: BombType) => void;
  onConfirmReset?: () => void;
  onUiSound?: () => void;

  private panel: HTMLElement;
  private confirm: HTMLElement;
  private cards: HTMLButtonElement[] = [];
  private els: Record<string, HTMLElement | null> = {};
  private lastSnapshot = "";

  constructor() {
    this.panel = this.must("bombPanel");
    this.confirm = this.must("confirmReset");
    this.els.stTotal = document.getElementById("stTotal");
    this.els.stAlive = document.getElementById("stAlive");
    this.els.stDead = document.getElementById("stDead");
    this.els.stBombs = document.getElementById("stBombs");
    this.els.stBld = document.getElementById("stBld");
    this.els.statHud = document.getElementById("statHud");
    this.els.selName = document.getElementById("chipBombName");
    this.els.selRadius = document.getElementById("chipBombRadius");
    this.els.flight = document.getElementById("flightBadge");
    this.buildCards();
    this.refreshChip();

    // nút đóng panel
    const close = document.getElementById("bpClose");
    close?.addEventListener("click", () => this.close());
    // nút xác nhận reset
    document.getElementById("btnResetYes")?.addEventListener("click", () => {
      this.hideConfirm();
      this.onConfirmReset?.();
    });
    document.getElementById("btnResetNo")?.addEventListener("click", () => this.hideConfirm());
  }

  private must(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Thiếu phần tử #${id} trong index.html`);
    return el;
  }

  private buildCards() {
    const grid = document.getElementById("bpGrid");
    if (!grid) return;
    BOMB_TYPES.forEach((t, i) => {
      const card = document.createElement("button");
      card.className = "bp-card" + (t === this.selected ? " sel" : "");
      card.type = "button";
      // icon
      const ic = document.createElement("canvas");
      ic.className = "bp-icon";
      ic.width = 64; ic.height = 64;
      this.drawIcon(ic, t);
      // info
      const info = document.createElement("div");
      info.className = "bp-info";
      const pow = Math.round(t.power * 100);
      info.innerHTML =
        `<div class="bp-name">${t.name}${t.nuclear ? ' <span class="bp-nuc">MÔ PHỎNG HẠT NHÂN</span>' : ""}</div>` +
        `<div class="bp-meta">Bán kính phá hủy: <b>${t.radius} m</b> &bull; Cường độ: <b>${pow}%</b></div>` +
        `<div class="bp-desc">${t.desc}</div>` +
        `<div class="bp-count">Chọn nhanh: <span class="bp-key">phím ${i + 1}</span></div>`;
      card.appendChild(ic);
      card.appendChild(info);
      card.addEventListener("click", () => {
        this.select(i);
        this.onUiSound?.();
        this.close();
      });
      grid.appendChild(card);
      this.cards.push(card);
    });
  }

  private drawIcon(cv: HTMLCanvasElement, t: BombType) {
    const c = cv.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, 64, 64);
    const cx = 30, cy = 36;
    // thân bom
    c.fillStyle = t.color;
    c.beginPath();
    c.ellipse(cx, cy, 13, 17, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.lineWidth = 1.4;
    c.stroke();
    // đầu nhọn
    c.fillStyle = "rgba(255,255,255,0.28)";
    c.beginPath();
    c.ellipse(cx - 4, cy - 6, 4.5, 6, -0.5, 0, Math.PI * 2);
    c.fill();
    // đuôi cánh
    c.fillStyle = "#3a4250";
    c.beginPath();
    c.moveTo(cx + 11, cy - 13);
    c.lineTo(cx + 24, cy - 24);
    c.lineTo(cx + 24, cy - 8);
    c.closePath();
    c.fill();
    // vòng ngầu lổ cho hạt nhân
    if (t.nuclear) {
      c.strokeStyle = "#ffb02e";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, 7, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = "#ffb02e";
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        c.beginPath();
        c.arc(cx + Math.cos(a) * 10.5, cy + Math.sin(a) * 10.5, 1.6, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  select(i: number) {
    const t = BOMB_TYPES[Math.max(0, Math.min(BOMB_TYPES.length - 1, i))];
    this.selected = t;
    this.cards.forEach((c, k) => c.classList.toggle("sel", BOMB_TYPES[k] === t));
    this.refreshChip();
    this.onSelectedChanged?.(t);
  }

  private refreshChip() {
    if (this.els.selName) this.els.selName.textContent = this.selected.name;
    if (this.els.selRadius) this.els.selRadius.textContent = `${this.selected.radius} m`;
    const chip = document.getElementById("btnBomb");
    if (chip) {
      chip.classList.toggle("nuclear", this.selected.nuclear);
    }
  }

  isOpen(): boolean { return !this.panel.classList.contains("hidden"); }
  open() {
    this.panel.classList.remove("hidden");
    this.onUiSound?.();
  }
  close() { this.panel.classList.add("hidden"); }
  toggle(): void {
    if (this.isOpen()) this.close();
    else this.open();
  }

  showConfirm() {
    this.confirm.classList.remove("hidden");
    this.onUiSound?.();
  }
  hideConfirm() { this.confirm.classList.add("hidden"); }
  isConfirmOpen(): boolean { return !this.confirm.classList.contains("hidden"); }

  // Cập nhật HUD thống kê (throttle nội bộ theo snapshot chuỗi)
  updateStats(stats: PopStats, bombsDropped: number, destroyed: number) {
    const snap = `${stats.alive}/${stats.dead}/${bombsDropped}/${destroyed}`;
    if (snap === this.lastSnapshot) return;
    this.lastSnapshot = snap;
    if (this.els.stTotal) this.els.stTotal.textContent = stats.total.toLocaleString("vi-VN");
    if (this.els.stAlive) this.els.stAlive.textContent = stats.alive.toLocaleString("vi-VN");
    if (this.els.stDead) this.els.stDead.textContent = stats.dead.toLocaleString("vi-VN");
    if (this.els.stBombs) this.els.stBombs.textContent = String(bombsDropped);
    if (this.els.stBld) this.els.stBld.textContent = String(destroyed);
  }

  // Badge "BOM ĐANG RƠI" khi có bom trên trời
  setFlight(visible: boolean) {
    if (!this.els.flight) return;
    const changed = this.els.flight.classList.contains("hidden") === visible;
    if (visible) this.els.flight.classList.remove("hidden");
    else this.els.flight.classList.add("hidden");
    if (changed) this.onUiSound?.();
  }

  // HUD thống kê chỉ hiện khi đang chơi
  showHud() { this.els.statHud?.classList.remove("hidden"); }
  hideHud() { this.els.statHud?.classList.add("hidden"); }
}
