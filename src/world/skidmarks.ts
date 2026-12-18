// Vết phanh / trượt bánh xe, tự mờ dần.
interface Mark { x1: number; y1: number; x2: number; y2: number; a: number; }

const MAX_MARKS = 360;

export class SkidMarks {
  private marks: Mark[] = [];

  add(x1: number, y1: number, x2: number, y2: number, strength: number) {
    this.marks.push({ x1, y1, x2, y2, a: Math.min(0.55, strength * 0.5) });
    if (this.marks.length > MAX_MARKS) this.marks.splice(0, this.marks.length - MAX_MARKS);
  }

  step(dt: number) {
    for (const m of this.marks) m.a -= dt * 0.045;
    while (this.marks.length && this.marks[0].a <= 0) this.marks.shift();
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (!this.marks.length) return;
    ctx.save();
    ctx.strokeStyle = "#171310";
    ctx.lineCap = "round";
    ctx.lineWidth = 0.17;
    for (const m of this.marks) {
      if (m.a <= 0) continue;
      ctx.globalAlpha = m.a;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
