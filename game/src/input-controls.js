// Keyboard and mouse. Stick axes are smoothed so the plane answers like a
// heavy twin, not a cursor; discrete keys (flaps, gear, camera) fire once per
// press and queue as actions for main.js to consume.

export class InputControls {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.actions = [];
    this.stickPitch = 0;
    this.stickBank = 0;
    this.mouse = { x: 0, y: 0, down: false, clicked: false, dragX: 0, dragY: 0 };
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'f') this.actions.push('flaps');
        else if (k === 'g') this.actions.push('gear');
        else if (k === 'c') this.actions.push('camera');
        else if (k === 'm') this.actions.push('minimap');
        else if (k === 'p' || k === 'escape') this.actions.push('pause');
        else if (k === 'r') this.actions.push('restart');
        else if (k === ' ') this.actions.push('action');
        else if (k === 'enter') this.actions.push('confirm');
        else if (k === 'n') this.actions.push('mute');
        else if (/^[0-9]$/.test(k)) this.actions.push('throttle:' + (k === '0' ? 10 : Number(k)));
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => this.keys.clear());

    const rect = () => this.canvas.getBoundingClientRect();
    this.canvas.addEventListener('mousemove', (e) => {
      const r = rect();
      const nx = ((e.clientX - r.left) / r.width) * 1280;
      const ny = ((e.clientY - r.top) / r.height) * 720;
      if (this.mouse.down) {
        this.mouse.dragX += nx - this.mouse.x;
        this.mouse.dragY += ny - this.mouse.y;
      }
      this.mouse.x = nx;
      this.mouse.y = ny;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      const r = rect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * 1280;
      this.mouse.y = ((e.clientY - r.top) / r.height) * 720;
      this.mouse.down = true;
      this.mouse.clicked = true;
      this.mouse.dragX = 0;
      this.mouse.dragY = 0;
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    this.canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      const r = rect();
      this.mouse.x = ((t.clientX - r.left) / r.width) * 1280;
      this.mouse.y = ((t.clientY - r.top) / r.height) * 720;
      this.mouse.down = true;
      this.mouse.clicked = true;
    }, { passive: true });
    this.canvas.addEventListener('touchend', () => {
      this.mouse.down = false;
    });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // Smoothed stick axes in -1..1. Pitch: +1 pulls the nose up (S / Down),
  // bank: +1 banks right (D / Right). Rudder Q/E for crosswind sideslip.
  axes(dt) {
    const pitchTarget = (this.down('s', 'arrowdown') ? 1 : 0) - (this.down('w', 'arrowup') ? 1 : 0);
    const bankTarget = (this.down('d', 'arrowright') ? 1 : 0) - (this.down('a', 'arrowleft') ? 1 : 0);
    const rudder = (this.down('e') ? 1 : 0) - (this.down('q') ? 1 : 0);
    const rate = Math.min(1, dt * 5.2);
    this.stickPitch += (pitchTarget - this.stickPitch) * rate;
    this.stickBank += (bankTarget - this.stickBank) * rate;
    if (pitchTarget === 0) this.stickPitch *= Math.max(0, 1 - dt * 3.2);
    if (bankTarget === 0) this.stickBank *= Math.max(0, 1 - dt * 3.6);
    let throttleDelta = 0;
    if (this.down('shift')) throttleDelta += 0.55;
    if (this.down('control')) throttleDelta -= 0.55;
    if (this.down('+', '=')) throttleDelta += 0.55;
    if (this.down('-', '_')) throttleDelta -= 0.55;
    // Drag-look: hold mouse and drag to glance around; springs back on release.
    if (this.mouse.down) {
      this.lookYaw = Math.max(-1.1, Math.min(1.1, this.mouse.dragX * 0.0035));
      this.lookPitch = Math.max(-0.5, Math.min(0.5, -this.mouse.dragY * 0.0025));
    } else {
      this.lookYaw *= Math.max(0, 1 - dt * 4);
      this.lookPitch *= Math.max(0, 1 - dt * 4);
    }
    return {
      pitch: this.stickPitch * 0.5,
      bank: this.stickBank,
      rudder,
      throttleDelta,
      throttleSet: null,
    };
  }

  takeActions() {
    const out = this.actions;
    this.actions = [];
    return out;
  }

  takeClick() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.x, y: this.mouse.y };
  }
}

// A clickable button registry screens rebuild each frame: draw + hit-test in
// one place so menus never disagree with their own rectangles.
export class Buttons {
  constructor() {
    this.list = [];
  }
  clear() {
    this.list = [];
  }
  add(id, x, y, w, h, label, opts) {
    const b = { id, x, y, w, h, label, ...(opts || {}) };
    this.list.push(b);
    return b;
  }
  hit(x, y) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && !b.disabled) return b;
    }
    return null;
  }
  hover(x, y) {
    return this.hit(x, y);
  }
}

export function drawButton(ctx, b, mouse) {
  const hovered = mouse && mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
  ctx.save();
  ctx.fillStyle = b.disabled ? 'rgba(60,44,36,0.75)' : hovered ? 'rgba(255,140,66,0.92)' : 'rgba(36,22,18,0.88)';
  ctx.strokeStyle = b.primary ? '#ffd23e' : 'rgba(255,179,71,0.65)';
  ctx.lineWidth = b.primary ? 2.4 : 1.4;
  roundRect(ctx, b.x, b.y, b.w, b.h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = b.disabled ? '#9a8468' : hovered ? '#2a1408' : '#ffe8c4';
  ctx.font = `700 ${b.fontSize || 17}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
