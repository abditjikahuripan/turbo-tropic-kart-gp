// Keyboard and mouse input: arrows/WASD drive, Shift or Space drifts,
// E or click uses the held item, P/Esc pauses, M mutes, R restarts.
export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.hooks = hooks;
    this.mouseSteer = 0;
    this.mouseDown = false;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'e' || k === 'enter') hooks.onItem();
        if (k === 'p' || k === 'escape') hooks.onPause();
        if (k === 'm') hooks.onMute();
        if (k === 'r') hooks.onRestart();
      }
      this.keys.add(k);
      hooks.onAny();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('pointerdown', (e) => {
      this.mouseDown = true;
      hooks.onAny();
      hooks.onClick(e.offsetX / canvas.clientWidth, e.offsetY / canvas.clientHeight);
    });
    window.addEventListener('pointerup', () => { this.mouseDown = false; this.mouseSteer = 0; });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.mouseDown) return;
      this.mouseSteer = Math.max(-1, Math.min(1, (e.offsetX / canvas.clientWidth - 0.5) * 2.4));
    });
  }
  get steer() {
    let s = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) s -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) s += 1;
    return s !== 0 ? s : this.mouseSteer;
  }
  get throttle() {
    if (this.keys.has('arrowup') || this.keys.has('w')) return 1;
    if (this.keys.has('arrowdown') || this.keys.has('s')) return -0.55;
    return this.mouseDown ? 1 : 0;
  }
  get drifting() { return this.keys.has('shift') || this.keys.has(' '); }
}
