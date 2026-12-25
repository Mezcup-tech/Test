/* Device coordinates stay fixed to the glass even when the OS turns the page.
   Work in those axes (right, down, into the screen) until the last transform. */
(() => {
  'use strict';
  const RAD = Math.PI / 180, G = 9.80665;
  const valid = a => a && Number.isFinite(a.x) && Number.isFinite(a.y);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(x, lo));
  const taps = ['pointerup', 'touchend', 'click'];

  window.CardMotion = class CardMotion {
    constructor() {
      this.portraitLocked = false;
      this.sceneAngle = 0;
      this.active = false;
      this.tx = this.tz = this.dx = this.fx = 0;
      this.ty = this.dy = this.fy = 1;
      this.lastMotion = this.lastPose = -Infinity;
      this.shake = this.holdX = this.holdY = 0;
      this.resetBatch();
      // Some WebKit versions use the opposite accelerometer convention.
      // An independent orientation measurement can correct the initial guess.
      const ua = navigator.userAgent;
      this.sign = /iPad|iPhone|iPod/.test(ua) ||
        (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? -1 : 1;
      this.onPose = this.pose.bind(this);
      this.onMotion = this.motion.bind(this);
      this.request = this.request.bind(this);
      this.sensor = [window.DeviceMotionEvent, window.DeviceOrientationEvent]
        .find(s => typeof s?.requestPermission === 'function');
      if (this.sensor) {
        this.permission = 'prompt';
        // Touch activation is granted on release. Capture also covers form taps.
        for (const type of taps) window.addEventListener(type, this.request, true);
      } else {
        this.permission = 'automatic';
        this.listen();
      }
    }

    async request() {
      if (this.permission !== 'prompt') return;
      this.permission = 'pending';
      try {
        // Both event types use the same accelerometer and gyroscope grant.
        this.permission = await this.sensor.requestPermission();
        if (this.permission === 'granted') this.listen();
      } catch (e) {
        // An early pointer event may not yet count as a gesture in Safari.
        this.permission = e.name === 'NotAllowedError' ? 'prompt' : 'denied';
      }
      if (this.permission !== 'prompt') this.removeTaps();
    }

    removeTaps() {
      for (const type of taps) window.removeEventListener(type, this.request, true);
    }

    listen() {
      window.addEventListener('deviceorientation', this.onPose);
      window.addEventListener('devicemotion', this.onMotion);
    }

    destroy() {
      this.removeTaps();
      window.removeEventListener('deviceorientation', this.onPose);
      window.removeEventListener('devicemotion', this.onMotion);
    }

    get screenAngle() {
      return window.screen?.orientation?.angle ?? window.orientation ?? 0;
    }

    gravity(x, y, z) {
      this.tx = x; this.ty = y; this.tz = z;
      if (!this.active) { this.fx = x; this.fy = y; }
      this.active = true;
    }

    pose(e) {
      if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
      const b = e.beta * RAD, g = e.gamma * RAD;
      // Project world down through the inverse Z-X'-Y'' rotation. Yaw cancels.
      this.gravity(Math.cos(b) * Math.sin(g), Math.sin(b), -Math.cos(b) * Math.cos(g));
      this.lastPose = performance.now();
    }

    motion(e) {
      const raw = e.accelerationIncludingGravity;
      const linear = e.acceleration;
      if (!valid(raw) && !valid(linear)) return;
      const now = performance.now();
      const elapsed = now - this.lastMotion;
      const ms = elapsed > 100 || elapsed <= 0 ? clamp(e.interval || 16, 4, 50) : elapsed;
      this.lastMotion = now;
      const fused = now - this.lastPose < 250;
      const hasLinear = valid(linear);
      let x = hasLinear ? -linear.x / G : 0;
      let y = hasLinear ?  linear.y / G : 0;
      let z = hasLinear ? -(linear.z || 0) / G : 0;
      if (valid(raw)) {
        const a = -raw.x / G - x, b = raw.y / G - y, c = -(raw.z || 0) / G - z;
        const mag = Math.hypot(a, b, c);
        if (fused && now - this.lastPose < 65 && Math.abs(mag - 1) < .1) {
          const agreement = (a * this.tx + b * this.ty + c * this.tz) / mag;
          if (Math.abs(agreement) > .96) this.sign = Math.sign(agreement);
        }
        if (!fused && mag > .01) {
          // Fallback for phones lacking orientation or gravity-free acceleration.
          const k = hasLinear || !this.active ? 1 : 1 - Math.exp(-ms / 105);
          this.gravity(this.tx + k * (a * this.sign / mag - this.tx),
                       this.ty + k * (b * this.sign / mag - this.ty),
                       this.tz + k * (c * this.sign / mag - this.tz));
        }
        if (!hasLinear) {
          x = a - this.sign * this.tx;
          y = b - this.sign * this.ty;
          z = c - this.sign * this.tz;
        }
      }
      // A shake perpendicular to the screen displaces water in depth. Couple
      // some of that energy into the plane so it also excites surface waves.
      const strength = Math.hypot(x, y, z);
      const gain = this.sign * clamp((strength - .035) * 12, 0, 1);
      const ax = gain * (x + .42 * z), ay = gain * (y - .24 * z);
      this.sumX += ms * ax; this.sumY += ms * ay; this.time += ms;
      const force = Math.abs(gain) * strength;
      if (force > this.peak) {
        this.peak = force; this.peakX = ax; this.peakY = ay;
      }
    }

    resetBatch() {
      this.time = this.sumX = this.sumY = this.peak = this.peakX = this.peakY = 0;
    }

    sample(dt) {
      const t = Math.max(0, dt);
      const k = 1 - Math.exp(-t / .022);
      this.fx += k * (this.tx - this.fx);
      this.fy += k * (this.ty - this.fy);
      const norm = Math.hypot(this.fx, this.fy);
      if (norm > .055) {
        this.dx = this.fx / norm; this.dy = this.fy / norm;
      }
      // Integrate all events between frames. Preserve a little of the strongest
      // pulse even if two opposite accelerations occurred in that same frame.
      this.shake *= Math.exp(-t / .07);
      if (this.time && performance.now() - this.lastMotion < 160) {
        this.holdX = .76 * this.sumX / this.time + .24 * this.peakX;
        this.holdY = .76 * this.sumY / this.time + .24 * this.peakY;
        this.shake = Math.max(this.shake, Math.min(this.peak, 8));
        if (this.peak > .1) this.active = true;
      } else {
        const decay = Math.exp(-t / .023);
        this.holdX *= decay; this.holdY *= decay;
      }
      this.resetBatch();
      // A flat screen has no in-plane gravity. Keep the last direction for
      // spawning flakes, suppressing sensor noise around this singularity.
      const projected = norm < .055 ? 0 : Math.min(norm, 1);
      const x = this.dx * projected + this.holdX;
      const y = this.dy * projected + this.holdY;
      const scale = 5 / Math.max(5, Math.hypot(x, y));
      const angle = this.portraitLocked || !this.active ? 0 : (this.screenAngle + this.sceneAngle) * RAD;
      const c = Math.cos(angle), s = Math.sin(angle);
      return {
        x: (c * x + s * y) * scale, y: (c * y - s * x) * scale,
        gx: c * this.dx + s * this.dy, gy: c * this.dy - s * this.dx,
        shake: this.shake, active: this.active
      };
    }
  };
})();
