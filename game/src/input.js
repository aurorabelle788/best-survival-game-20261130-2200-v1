// Emberfall Vale — input: keyboard state plus mouse clicks, kept in one
// place so the game loop only ever asks "what is the player doing now".
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // keys hit since the last frame was consumed
    this.mouseX = 0;
    this.mouseY = 0;
    this.clicked = false;
    this.clickX = 0;
    this.clickY = 0;
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (!event.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      this.keys.delete(key);
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
      this.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    });
    canvas.addEventListener('mousedown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.clickX = ((event.clientX - rect.left) / rect.width) * canvas.width;
      this.clickY = ((event.clientY - rect.top) / rect.height) * canvas.height;
      this.clicked = true;
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  down(key) {
    return this.keys.has(key);
  }

  /** True once per physical key press; consumed at the end of each frame. */
  wasPressed(key) {
    return this.pressed.has(key);
  }

  /** WASD or arrow-key movement vector, normalised by the caller. */
  moveVector() {
    let dx = 0;
    let dy = 0;
    if (this.down('a') || this.down('ArrowLeft')) dx -= 1;
    if (this.down('d') || this.down('ArrowRight')) dx += 1;
    if (this.down('w') || this.down('ArrowUp')) dy -= 1;
    if (this.down('s') || this.down('ArrowDown')) dy += 1;
    return { dx, dy };
  }

  /** True once per mouse click; consumed at the end of each frame. */
  takeClick() {
    if (!this.clicked) return null;
    this.clicked = false;
    return { x: this.clickX, y: this.clickY };
  }

  endFrame() {
    this.pressed.clear();
  }
}
