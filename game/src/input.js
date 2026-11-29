// Tumbleworks — mouse, touch and keyboard input. This file only reads the
// hardware and reports events; main.js decides what each event does.

export class InputHandler {
  constructor(canvas, api) {
    this.canvas = canvas;
    this.api = api;
    this.pointer = { x: 0, y: 0, down: false, button: 0 };
    this.dragStart = null;
    this.dragging = false;

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.api.onWheel(e.deltaY);
    }, { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('blur', () => {
      this.pointer.down = false;
      this.dragging = false;
      this.api.onBlur();
    });
  }

  toGame(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  onDown(e) {
    e.preventDefault();
    const p = this.toGame(e);
    this.pointer.x = p.x; this.pointer.y = p.y;
    this.pointer.down = true;
    this.pointer.button = e.button;
    this.dragStart = p;
    this.dragging = false;
    this.api.onDown(p, e.button);
  }

  onMove(e) {
    const p = this.toGame(e);
    this.pointer.x = p.x; this.pointer.y = p.y;
    if (this.pointer.down && this.dragStart) {
      const dx = p.x - this.dragStart.x, dy = p.y - this.dragStart.y;
      if (!this.dragging && Math.hypot(dx, dy) > 6) this.dragging = true;
    }
    this.api.onMove(p, this.dragging);
  }

  onUp(e) {
    const p = this.toGame(e);
    this.pointer.down = false;
    const wasDrag = this.dragging;
    const start = this.dragStart;
    this.dragging = false;
    this.dragStart = null;
    this.api.onUp(p, wasDrag, start);
  }

  onKey(e) {
    if (e.repeat) return;
    // Ignore keystrokes while the player types in a text field (none exist
    // in this game, but the guard costs nothing).
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    this.api.onKey(e.key.toLowerCase());
  }
}
