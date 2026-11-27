import { CONFIG, clamp, damp } from './config.js';
const T = window.THREE;

export class MailPlane {
  constructor(scene, camera) {
    this.root = new T.Group(); scene.add(this.root);
    this.buildModel(); this.buildCockpit(camera); this.reset();
  }
  buildModel() {
    const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.66, metalness: 0.1, flatShading: true, ...extra });
    const orange = mat(0xd96335), cream = mat(0xf4d29b), dark = mat(0x283d41), trim = mat(0x974127);
    const glass = mat(0x264e5a, { roughness: 0.16, metalness: 0.5 });
    const metal = mat(0x7b8c86, { metalness: 0.55 });
    const mesh = (geo, material, x = 0, y = 0, z = 0, parent = this.root) => {
      const m = new T.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };
    const box = (w, h, d, material, x, y, z, parent) => mesh(new T.BoxGeometry(w, h, d), material, x, y, z, parent);
    const rod = (a, b, radius = 0.065, material = dark) => {
      const va = new T.Vector3(...a), vb = new T.Vector3(...b);
      const m = mesh(new T.CylinderGeometry(radius, radius, va.distanceTo(vb), 6), material);
      m.position.copy(va).add(vb).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vb.sub(va).normalize()); return m;
    };
    // Long tapered hull: local forward is -Z.
    const hull = mesh(new T.CylinderGeometry(0.63, 1.04, 7.1, 8), orange, 0, 0.1, 0.7);
    hull.rotation.x = Math.PI / 2;
    const nose = mesh(new T.CylinderGeometry(0.91, 0.93, 1.15, 10), dark, 0, 0.1, -3.2); nose.rotation.x = Math.PI / 2;
    const noseRing = mesh(new T.CylinderGeometry(0.94, 0.94, 0.16, 10), cream, 0, 0.1, -3.72); noseRing.rotation.x = Math.PI / 2;
    box(1.64, 1.06, 1.96, cream, 0, 0.8, -0.7);
    box(1.44, 0.76, 0.8, glass, 0, 1.31, -1.36);
    box(1.56, 0.66, 0.74, glass, 0, 1.26, -0.48);
    box(1.69, 0.13, 1.9, orange, 0, 1.76, -0.85);
    box(0.1, 0.87, 0.1, cream, -0.78, 1.25, -0.95); box(0.1, 0.87, 0.1, cream, 0.78, 1.25, -0.95);
    box(0.13, 0.09, 5.6, cream, -0.83, 0.16, 0.35); box(0.13, 0.09, 5.6, cream, 0.83, 0.16, 0.35);
    // Broad high wing, outlined leading and trailing edges.
    box(14.6, 0.25, 2.38, dark, 0, 1.86, -0.57);
    box(14.35, 0.24, 2.16, cream, 0, 1.92, -0.6);
    box(14.4, 0.25, 0.35, orange, 0, 1.93, -1.52);
    for (const side of [-1, 1]) {
      box(1.35, 0.27, 2.24, orange, side * 6.42, 1.96, -0.58);
      box(0.18, 0.29, 2.26, trim, side * 5.63, 1.95, -0.58);
      box(4.5, 0.08, 0.07, trim, side * 4.3, 2.07, 0.08);
      rod([side * 0.72, -0.4, -0.3], [side * 4.7, 1.77, -1.12]);
      rod([side * 0.72, -0.4, 0.4], [side * 4.7, 1.77, 0.34]);
      // Twin floats, pointed bows and dark waterline.
      const float = mesh(new T.CylinderGeometry(0.28, 0.46, 6.6, 6), cream, side * 1.8, -1.6, -0.25);
      float.rotation.x = Math.PI / 2;
      box(0.75, 0.18, 5.8, dark, side * 1.8, -1.78, -0.1);
      box(0.79, 0.16, 4.8, orange, side * 1.8, -1.36, -0.15);
      rod([side * 0.67, -0.42, -1.42], [side * 1.8, -1.4, -1.85], 0.085);
      rod([side * 0.53, -0.45, 1.64], [side * 1.8, -1.4, 1.55], 0.085);
      mesh(new T.SphereGeometry(0.13, 8, 6), new T.MeshBasicMaterial({ color: side < 0 ? 0xff6d4b : 0xa9eac5 }), side * 7.2, 1.97, -0.5);
    }
    box(5.0, 0.18, 1.42, dark, 0, 0.38, 3.65);
    box(4.8, 0.2, 1.24, cream, 0, 0.43, 3.65);
    box(0.27, 1.9, 1.7, orange, 0, 1.2, 3.65);
    box(0.3, 0.17, 1.74, cream, 0, 2.06, 3.65);
    box(0.3, 0.25, 1.75, dark, 0, 1.37, 3.65);
    this.propeller = new T.Group(); this.propeller.position.set(0, 0.1, -3.91); this.root.add(this.propeller);
    box(0.22, 3.4, 0.12, dark, 0, 0, 0, this.propeller);
    box(3.4, 0.22, 0.12, dark, 0, 0, 0, this.propeller);
    for (const side of [-1, 1]) {
      box(0.25, 0.4, 0.14, cream, 0, side * 1.43, 0, this.propeller);
      box(0.4, 0.25, 0.14, cream, side * 1.43, 0, 0, this.propeller);
    }
    mesh(new T.SphereGeometry(0.29, 10, 8), orange, 0, 0, -0.1, this.propeller);
    const discMat = new T.MeshBasicMaterial({ color: 0xdcc8a1, transparent: true, opacity: 0.09, side: T.DoubleSide, depthWrite: false });
    this.propDisc = mesh(new T.CircleGeometry(1.73, 32), discMat, 0, 0.1, -3.95);
    mesh(new T.SphereGeometry(0.2, 8, 8), new T.MeshBasicMaterial({ color: 0xffdda0 }), 0, 0.32, -4.02);
    const lamp = new T.PointLight(0xffce83, 0.6, 18); lamp.position.set(0, 0.4, -4); this.root.add(lamp);
    // Postal insignia is original procedural linework, not an external decal.
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
    const c = canvas.getContext('2d'); c.fillStyle = '#273e42'; c.fillRect(0, 0, 256, 64);
    c.strokeStyle = '#f2d6a2'; c.lineWidth = 3; c.strokeRect(8, 13, 48, 34); c.beginPath(); c.moveTo(8, 13); c.lineTo(32, 33); c.lineTo(56, 13); c.stroke();
    c.fillStyle = '#f2d6a2'; c.font = 'bold 28px monospace'; c.fillText('DM—07', 70, 42);
    const badge = new T.CanvasTexture(canvas);
    const sign = new T.Mesh(new T.PlaneGeometry(2.3, 0.58), new T.MeshBasicMaterial({ map: badge }));
    sign.position.set(3.9, 2.064, -0.55); sign.rotation.x = -Math.PI / 2; this.root.add(sign);
  }
  buildCockpit(camera) {
    this.cockpit = new T.Group(); camera.add(this.cockpit);
    const basic = color => new T.MeshBasicMaterial({ color });
    const add = (geo, material, x, y, z) => { const m = new T.Mesh(geo, material); m.position.set(x, y, z); this.cockpit.add(m); return m; };
    add(new T.BoxGeometry(4.2, 1.15, 0.3), basic(0x23383b), 0, -1.03, -2.8);
    add(new T.BoxGeometry(4.3, 0.09, 0.42), basic(0x986440), 0, -0.45, -2.84);
    this.needles = [];
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.93;
      add(new T.CircleGeometry(0.39, 32), basic(0xb89c68), x, -0.93, -2.62);
      add(new T.CircleGeometry(0.35, 32), basic(0x102c32), x, -0.93, -2.61);
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
      c.fillStyle = '#173339'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#e2d6a2'; c.lineWidth = 2;
      for (let tick = 0; tick < 24; tick++) {
        const a = tick / 24 * Math.PI * 2; c.beginPath(); c.moveTo(64 + Math.sin(a) * 48, 64 - Math.cos(a) * 48); c.lineTo(64 + Math.sin(a) * 55, 64 - Math.cos(a) * 55); c.stroke();
      }
      c.fillStyle = '#f6ce80'; c.font = 'bold 15px monospace'; c.textAlign = 'center'; c.fillText(['KNOTS', 'ALT', 'HDG'][i], 64, 88);
      const tex = new T.CanvasTexture(cv); add(new T.CircleGeometry(0.33, 32), new T.MeshBasicMaterial({ map: tex }), x, -0.93, -2.6);
      const pivot = new T.Group(); pivot.position.set(x, -0.93, -2.57); this.cockpit.add(pivot);
      const needle = new T.Mesh(new T.BoxGeometry(0.025, 0.29, 0.015), basic(0xffbe68)); needle.position.y = 0.1; pivot.add(needle); this.needles.push(pivot);
    }
    for (const side of [-1, 1]) {
      const strut = add(new T.BoxGeometry(0.09, 3.5, 0.09), basic(0x31494a), side * 1.86, 0.65, -2.7); strut.rotation.z = side * -0.17;
    }
    add(new T.BoxGeometry(0.06, 1.85, 0.08), basic(0x3b5050), 0, 1.1, -3.5);
    add(new T.BoxGeometry(1.85, 0.1, 2.5), basic(0xd97645), 0, -1.03, -4);
    this.cockpit.visible = false;
  }
  reset() {
    const s = CONFIG.start;
    this.position = new T.Vector3(s.x, s.y, s.z); this.previous = this.position.clone();
    this.heading = s.heading; this.speed = s.speed; this.throttle = s.throttle;
    this.fuel = 100; this.pitch = 0; this.bank = 0; this.verticalSpeed = 0; this.grounded = false;
    this.refuelTime = 0; this.glideAnnounced = false; this.syncModel(0);
  }
  update(dt, input) {
    const f = CONFIG.flight;
    this.previous.copy(this.position);
    this.throttle = clamp(this.throttle + input.throttle * f.throttleRate * dt, 0, 1);
    const powered = this.fuel > 0;
    if (powered) this.fuel = Math.max(0, this.fuel - (f.fuelBase + this.throttle * f.fuelThrottle) * dt);
    this.bank = damp(this.bank, input.turn * f.maxBank * (this.grounded ? 0.08 : 1), f.bankResponse, dt);
    const targetPitch = this.grounded ? 0 : -input.pitch * f.maxPitch;
    this.pitch = damp(this.pitch, powered ? targetPitch : clamp(targetPitch, -0.23, 0.1), f.pitchResponse, dt);
    this.heading += input.turn * f.turnRate * (0.62 + this.speed / 120) * dt * (this.grounded ? this.speed / 38 : 1);
    this.heading = (this.heading + Math.PI * 2) % (Math.PI * 2);
    let targetSpeed = powered ? f.idleSpeed + this.throttle * (f.maxSpeed - f.idleSpeed) - this.pitch * 19 : f.glideSpeed - this.pitch * 16;
    if (input.brake) targetSpeed *= this.grounded ? 0 : 0.61;
    if (this.grounded && this.throttle < 0.15) targetSpeed = 0;
    this.speed = damp(this.speed, targetSpeed, this.grounded && input.brake ? f.groundBrakeResponse : f.airResponse, dt);
    if (this.grounded) {
      this.verticalSpeed = 0;
      if (powered && this.speed > 29 && input.pitch < 0) { this.grounded = false; this.pitch = 0.14; this.position.y += 0.7; }
    } else {
      let rise = Math.sin(this.pitch) * this.speed;
      if (!powered) rise = -Math.max(2.9, f.glideSink - this.pitch * 12);
      else if (this.speed < f.stallSpeed) rise -= (f.stallSpeed - this.speed) * 0.8 + 1.5;
      else rise -= Math.max(0, 0.28 - this.throttle) * 3;
      this.verticalSpeed = damp(this.verticalSpeed, rise, f.liftResponse, dt);
      this.position.y += this.verticalSpeed * dt;
      if (this.position.y > f.ceiling) { this.position.y = f.ceiling; this.verticalSpeed = Math.min(0, this.verticalSpeed); }
    }
    this.position.x += Math.sin(this.heading) * this.speed * dt;
    this.position.z -= Math.cos(this.heading) * this.speed * dt;
    this.syncModel(dt);
  }
  syncModel(dt) {
    this.root.position.copy(this.position);
    this.root.rotation.set(this.pitch, -this.heading, -this.bank, 'YXZ');
    this.propeller.rotation.z += dt * (this.fuel > 0 ? 24 + this.throttle * 105 : 5);
    this.propDisc.visible = this.fuel > 0;
    this.needles[0].rotation.z = 2.3 - this.speed / 61 * 4.6;
    this.needles[1].rotation.z = 2.3 - this.position.y / 360 * 4.6;
    this.needles[2].rotation.z = -this.heading;
  }
}
