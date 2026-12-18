// Vòng lặp game: requestAnimationFrame + vật lý fixed timestep.
export class Loop {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private running = false;
  paused = false;

  constructor(
    private readonly fixedDt: number,
    private readonly step: (dt: number) => void,
    private readonly render: (alpha: number, frameDt: number) => void,
  ) {}

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      let frameDt = (now - this.last) / 1000;
      this.last = now;
      if (frameDt > 0.25) frameDt = 0.25; // tab bị treo / gc
      if (!this.paused) {
        this.acc += frameDt;
        let n = 0;
        while (this.acc >= this.fixedDt && n < 8) {
          this.step(this.fixedDt);
          this.acc -= this.fixedDt;
          n++;
        }
        if (n >= 8) this.acc = 0;
      }
      this.render(this.acc / this.fixedDt, frameDt);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
