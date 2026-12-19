// Bàn phím máy tính cho Destruction Sandbox (không còn lái xe):
// - WASD / mũi tên: pan camera
// - +/−: zoom, 0: zoom mặc định
// - B: mở/đóng bảng chọn bom, 1–5: chọn nhanh loại bom
// - P / Esc: tạm dừng
export interface PanAxis { x: number; y: number; }

export class InputSystem {
  readonly keys = new Set<string>();
  onPause?: () => void;
  onZoom?: (dir: number) => void;
  onResetZoom?: () => void;
  onBombToggle?: () => void;          // B: bảng chọn bom
  onBombSelect?: (n: number) => void; // phím 1-5
  private el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    window.addEventListener("keydown", this.keyDown, { passive: false });
    window.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", () => this.keys.clear());
  }

  private keyDown = (e: KeyboardEvent) => {
    if (e.repeat) {
      if (["+", "-", "="].includes(e.key)) e.preventDefault();
      return;
    }
    const k = e.key.toLowerCase();
    this.keys.add(k);
    this.keys.add(e.code);
    if (k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright") e.preventDefault();
    if (k === "p" || e.code === "Escape") this.onPause?.();
    if (k === "+" || k === "=") this.onZoom?.(1);
    if (k === "-") this.onZoom?.(-1);
    if (k === "0") this.onResetZoom?.();
    if (k === "b") this.onBombToggle?.();
    if (k >= "1" && k <= "5") this.onBombSelect?.(parseInt(k, 10) - 1);
  };

  private keyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
    this.keys.delete(e.code);
  };

  private any(...names: string[]): boolean {
    for (const n of names) if (this.keys.has(n)) return true;
    return false;
  }

  // trục pan từ bàn phím: -1..1
  get panAxis(): PanAxis {
    let x = 0, y = 0;
    if (this.any("a", "arrowleft")) x -= 1;
    if (this.any("d", "arrowright")) x += 1;
    if (this.any("w", "arrowup")) y -= 1;
    if (this.any("s", "arrowdown")) y += 1;
    return { x, y };
  }

  get hasPanInput(): boolean {
    const a = this.panAxis;
    return a.x !== 0 || a.y !== 0;
  }

  voidEl(): HTMLElement { return this.el; }
}
