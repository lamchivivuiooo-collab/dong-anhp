// Tổng hợp trạng thái điều khiển từ bàn phím + nút cảm ứng.
export interface ControlState {
  gas: number;        // 0..1
  brake: number;      // 0..1 (phanh / lùi)
  steer: number;      // -1 trái .. +1 phải
  handbrake: number;  // 0..1
  boost: boolean;
}

export class InputSystem {
  readonly keys = new Set<string>();
  readonly touch = { left: false, right: false, gas: false, brake: false, hand: false };
  onPause?: () => void;
  onResetCar?: () => void;
  onCamera?: () => void;
  onZoom?: (dir: number) => void;
  onBombToggle?: () => void;   // B: mở/đóng bảng chọn bom
  onDropBomb?: () => void;     // F / Enter: thả bom từ xe
  onBombSelect?: (n: number) => void; // phím 1-5 chọn nhanh loại bom
  private el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
    window.addEventListener("keydown", this.keyDown, { passive: false });
    window.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", () => this.keys.clear());
  }

  private keyDown = (e: KeyboardEvent) => {
    if (e.repeat) {
      if (["+", "-", "="].includes(e.key) || e.code === "Space") e.preventDefault();
      return;
    }
    const k = e.key.toLowerCase();
    this.keys.add(k);
    this.keys.add(e.code);
    if (e.code === "Space" || k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright") {
      e.preventDefault();
    }
    if (k === "p" || e.code === "Escape") this.onPause?.();
    if (k === "r") this.onResetCar?.();
    if (k === "c") this.onCamera?.();
    if (k === "+" || k === "=") this.onZoom?.(1);
    if (k === "-") this.onZoom?.(-1);
    if (k === "b") this.onBombToggle?.();
    if (k === "f" || k === "enter") this.onDropBomb?.();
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

  get state(): ControlState {
    const gas = (this.any("w", "arrowup") || this.touch.gas) ? 1 : 0;
    const brake = (this.any("s", "arrowdown") || this.touch.brake) ? 1 : 0;
    let steer = 0;
    if (this.any("a", "arrowleft") || this.touch.left) steer -= 1;
    if (this.any("d", "arrowright") || this.touch.right) steer += 1;
    const hand = (this.any(" ", "space") || this.touch.hand) ? 1 : 0;
    const boost = this.any("shift");
    return { gas, brake, steer, handbrake: hand, boost };
  }
}
