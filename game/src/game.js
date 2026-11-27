import { CONFIG, clamp } from './config.js';
import { Archipelago } from './world.js';
import { MailPlane } from './plane.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { FlightAudio } from './audio.js';
import { stageShot } from './shots.js';
const T = window.THREE;
const $ = id => document.getElementById(id);
const RECORD_KEY = 'dawn-mail-run.records.v1';

export class DawnMailRun {
  constructor() {
    if (!T) throw new Error('本地 Three.js 未加载，请通过本地 HTTP 服务器打开 game/。');
    const params = new URLSearchParams(window.location.search);
    this.shot = params.get('shot'); this.shotFrozen = false;
    const seed = Number(params.get('seed'));
    this.seed = params.has('seed') && Number.isInteger(seed) ? seed | 0 : this.shot ? 1 : CONFIG.seed;
    T.ColorManagement.legacyMode = false;
    this.scene = new T.Scene();
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.outputEncoding = T.sRGBEncoding;
    this.renderer.toneMapping = T.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.setClearColor(0xd8b8a3, 1);
    this.renderer.domElement.setAttribute('aria-label', '黎明海岛上空的水上邮机');
    $('scene').appendChild(this.renderer.domElement);
    this.camera = new T.PerspectiveCamera(CONFIG.flight.cameraFov, 1, 0.1, 9500); this.scene.add(this.camera);
    this.world = new Archipelago(this.scene, this.seed); this.plane = new MailPlane(this.scene, this.camera);
    this.audio = new FlightAudio(); this.hud = new HUD(this.world); this.input = new Input(code => this.action(code));
    this.state = 'title'; this.elapsed = 0; this.worldTime = 0; this.delivered = 0; this.score = 0; this.cockpitMode = false;
    this.activeTarget = this.world.targets[0]; this.lastTime = performance.now();
    this.desiredCamera = new T.Vector3(); this.lookAt = new T.Vector3(); this.cameraLook = new T.Vector3();
    this.segment = new T.Line3(); this.intersection = new T.Vector3();
    this.best = this.loadBest(); this.bindUI(); this.resize(); this.updateCamera(1, true);
    this.world.update(0, 0, this.plane.position); this.renderer.render(this.scene, this.camera);
    this.hud.state('title'); $('loading').classList.add('hidden'); $('start-button').disabled = false;
    window.addEventListener('resize', () => this.resize());
    this.renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); this.pause(true); this.hud.toast('图形设备暂停', '请刷新页面重新开始。', 60); });
    this.frame = this.frame.bind(this);
    if (this.shot) stageShot(this.shot, this);
    else requestAnimationFrame(this.frame);
  }
  loadBest() {
    const fallback = { score: 0, delivered: 0, time: null };
    try {
      const data = JSON.parse(localStorage.getItem(RECORD_KEY));
      if (!data || !Number.isFinite(data.score) || !Number.isFinite(data.delivered)) return fallback;
      return { score: clamp(data.score, 0, 500), delivered: clamp(data.delivered, 0, 5), time: Number.isFinite(data.time) && data.time >= 0 ? data.time : null };
    } catch { return fallback; }
  }
  bindUI() {
    const click = (id, fn) => $(id).addEventListener('click', e => { e.stopPropagation(); if (this.shot) return; this.audio.unlock(); fn(); $(id).blur(); });
    click('start-button', () => this.start()); click('restart-button', () => this.start());
    click('resume-button', () => this.pause(false)); click('title-button', () => this.title());
    click('pause-title-button', () => this.title()); click('pause-button', () => this.pause());
    click('camera-button', () => this.toggleCamera()); click('mute-button', () => this.hud.muted(this.audio.toggleMute()));
    $('title-screen').addEventListener('pointerdown', e => { if (this.shot || e.target.closest('button')) return; this.audio.unlock(); this.start(); });
  }
  action(code) {
    if (this.shot) return;
    if (code !== 'Blur') this.audio.unlock();
    if (code === 'KeyM') { this.hud.muted(this.audio.toggleMute()); return; }
    if (code === 'KeyC') { this.toggleCamera(); return; }
    if (code === 'Blur') { if (this.state === 'flying') this.pause(true); return; }
    if (this.state === 'title') {
      if (['Enter', 'Space', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) this.start();
      return;
    }
    if (this.state === 'result') { if (code === 'KeyR') this.start(); else if (code === 'Enter') this.title(); return; }
    if (code === 'KeyP' || code === 'Escape') this.pause();
    else if (this.state === 'paused' && code === 'Enter') this.title();
  }
  start(silent = false) {
    if (this.shotFrozen) return;
    this.world.reset(); this.plane.reset(); this.input.clear(); this.elapsed = 0; this.score = 0; this.delivered = 0;
    this.activeTarget = this.world.targets[0]; this.cockpitMode = false; this.hud.camera(false);
    this.plane.root.visible = true; this.plane.cockpit.visible = false; this.state = 'flying'; this.hud.state('flying');
    this.updateCamera(1, true); this.hud.update(0, this); this.lastTime = performance.now();
    if (!silent) this.hud.toast('晨间邮航 · 起飞顺利', '保持航向，飞穿前方金环  /  W S 油门 · ↑ ↓ 俯仰', 4.5);
  }
  title() {
    if (this.shotFrozen) return;
    this.state = 'title'; this.world.reset(); this.plane.reset(); this.input.clear();
    this.cockpitMode = false; this.plane.root.visible = true; this.plane.cockpit.visible = false;
    this.hud.camera(false); this.hud.state('title'); this.updateCamera(1, true);
    this.audio.update(0, 0, false);
  }
  pause(force) {
    if (this.shot) return;
    if (!['flying', 'paused'].includes(this.state)) return;
    const paused = force === undefined ? this.state === 'flying' : force;
    this.state = paused ? 'paused' : 'flying'; this.input.clear(); this.hud.state(this.state); this.lastTime = performance.now();
  }
  toggleCamera() {
    if (this.shotFrozen) return;
    if (this.state === 'title' || this.state === 'result') return;
    this.cockpitMode = !this.cockpitMode; this.plane.root.visible = !this.cockpitMode; this.plane.cockpit.visible = this.cockpitMode;
    this.hud.camera(this.cockpitMode); this.updateCamera(1, true);
  }
  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h); this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 74 : CONFIG.flight.cameraFov; this.camera.updateProjectionMatrix();
    if (this.hud && this.activeTarget) this.hud.updateTarget(this.activeTarget, this.plane.position, this.camera);
    if (this.hud) this.hud.layoutCockpit(this.cockpitMode, this.camera);
    if (this.shotFrozen) this.renderer.render(this.scene, this.camera);
  }
  updateCamera(dt, snap = false) {
    const p = this.plane, forward = new T.Vector3(Math.sin(p.heading), 0, -Math.cos(p.heading));
    if (this.cockpitMode) {
      const offset = new T.Vector3(0, 1.45, -1.48).applyQuaternion(p.root.quaternion);
      this.camera.position.copy(p.position).add(offset); this.camera.quaternion.copy(p.root.quaternion);
    } else {
      this.desiredCamera.copy(p.position).addScaledVector(forward, -CONFIG.flight.cameraDistance);
      this.desiredCamera.y += CONFIG.flight.cameraHeight;
      if (this.state === 'title') { this.desiredCamera.x -= 11; this.desiredCamera.y += 2; }
      this.lookAt.copy(p.position).addScaledVector(forward, 29); this.lookAt.y += 0.5;
      if (this.state === 'title') this.lookAt.x -= 4;
      this.camera.position.lerp(this.desiredCamera, snap ? 1 : 1 - Math.exp(-4.8 * dt));
      if (snap) this.cameraLook.copy(this.lookAt); else this.cameraLook.lerp(this.lookAt, 1 - Math.exp(-5 * dt));
      this.camera.up.set(Math.sin(p.bank * 0.045), 1, 0); this.camera.lookAt(this.cameraLook);
    }
    this.camera.updateMatrixWorld();
    if (snap) this.hud.layoutCockpit(this.cockpitMode, this.camera);
  }
  simulate(dt, controls) {
    if (this.state !== 'flying') return;
    this.elapsed += dt;
    if (this.elapsed >= CONFIG.duration) { this.elapsed = CONFIG.duration; this.finish(false, '天已亮，晨间投递窗口关闭了。下一次，让问候早一点抵达。'); return; }
    this.plane.update(dt, controls);
    this.checkCollision(dt);
    if (this.state !== 'flying') return;
    this.checkDelivery();
    if (this.plane.fuel <= 0 && !this.plane.glideAnnounced) {
      this.plane.glideAnnounced = true; this.hud.toast('燃油耗尽 · 发动机停止', '仍可转向、控制俯仰；飞机正在可控滑翔。', 5);
    }
    if (Math.hypot(this.plane.position.x, this.plane.position.z) > 4600) this.finish(false, '邮机离开了海岛航区。海风太远，下一班请循航线返回。');
  }
  checkDelivery() {
    const p = this.plane;
    for (const target of this.world.targets) {
      if (target.delivered) continue;
      const normal = new T.Vector3(0, 0, 1).applyQuaternion(target.group.quaternion);
      const a = p.previous.clone().sub(target.position).dot(normal), b = p.position.clone().sub(target.position).dot(normal);
      if (a * b > 0 || Math.abs(a - b) < 1e-7) continue;
      this.intersection.copy(p.previous).lerp(p.position, a / (a - b));
      if (this.intersection.distanceTo(target.position) > CONFIG.ringRadius - 1.7) continue;
      this.world.deliver(target); this.delivered++; this.score += 100; this.audio.deliver(); this.hud.delivery(target, this.delivered);
      this.activeTarget = this.world.targets.find(t => !t.delivered) || null;
      if (this.delivered === this.world.targets.length) { this.finish(true); return; }
    }
  }
  checkCollision(dt) {
    const p = this.plane, f = CONFIG.flight;
    const runway = this.world.onRunway(p.position.x, p.position.z, p.grounded ? 2 : 0);
    const terrain = this.world.groundHeight(p.position.x, p.position.z);
    const surface = runway ? runway.y : Math.max(0, terrain);
    if (p.grounded) {
      if (!runway) { this.finish(false, '邮机冲出了土跑道。着陆后按住空格，稳稳刹住再补给。'); return; }
      p.position.y = surface + f.minAltitude;
      if (p.fuel <= 0) { this.finish(false, '燃油耗尽，邮机已迫降。下一次记得提前在土跑道补给。'); return; }
      if (p.speed < 3) {
        p.refuelTime += dt;
        if (p.refuelTime >= f.refuelSeconds) {
          p.fuel = 100;
          if (p.refuelTime - dt < f.refuelSeconds) { this.audio.refuel(); this.hud.toast('补给完成 · 燃油 100%', '松开刹车，W 加油门；空速超过 57 KT 后按 ↑ 起飞。', 5); }
        }
      } else p.refuelTime = 0;
    } else if (p.position.y <= surface + f.minAltitude) {
      const smoothLanding = runway && p.fuel > 0 && p.speed < f.landingSpeed && p.verticalSpeed > -f.landingSink && Math.abs(p.bank) < 0.48;
      if (smoothLanding) {
        p.grounded = true; p.position.y = surface + f.minAltitude; p.verticalSpeed = 0; p.pitch = 0; p.bank = 0; p.refuelTime = 0;
        this.hud.toast('平稳着陆 · 欢迎补给', '按住 SPACE 刹车，停稳 2 秒加满油。', 4);
      } else {
        const reason = p.fuel <= 0 ? '燃油耗尽，邮机已迫降。下次请提前在土跑道停稳补给。' : runway ? '着陆冲击过大。请减小下降率，保持机翼平稳再接地。' : terrain > 0 ? '邮机触碰了岛上的地形。抬头爬升，为山丘留出安全高度。' : '邮机落入了海面。保持空速，留意海拔与下降姿态。';
        this.finish(false, reason);
      }
    }
    p.syncModel(0);
  }
  finish(won, reason = '') {
    if (this.state !== 'flying') return;
    // Capture staging must never open a result modal or write player records.
    if (this.shot) throw new Error(reason || '截图航线已结束，请检查固定模拟步数。');
    this.state = 'result'; this.input.clear();
    const newBest = this.score > this.best.score || (won && (this.best.time === null || this.elapsed < this.best.time));
    this.best.score = Math.max(this.best.score, this.score); this.best.delivered = Math.max(this.best.delivered, this.delivered);
    if (won && (this.best.time === null || this.elapsed < this.best.time)) this.best.time = this.elapsed;
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(this.best)); } catch { /* Private browsing can disable persistence. */ }
    this.hud.result({ won, reason, score: this.score, delivered: this.delivered, elapsed: this.elapsed, best: this.best, newBest });
    this.hud.state('result'); this.audio.update(0, 0, false);
    if (won) this.audio.win(); else this.audio.fail();
    $('delivery-flash').style.opacity = 0;
  }
  frame(now) {
    if (this.shotFrozen) return;
    const dt = Math.max(0, Math.min(0.2, (now - this.lastTime) / 1000)); this.lastTime = now;
    if (this.state === 'flying') {
      const controls = this.input.read(); let remaining = dt;
      while (remaining > 0.00001 && this.state === 'flying') { const step = Math.min(1 / 60, remaining); this.simulate(step, controls); remaining -= step; }
      this.worldTime += dt; this.world.update(dt, this.worldTime, this.plane.position);
      this.updateCamera(dt); this.hud.update(dt, this);
    } else if (this.state === 'title') {
      this.worldTime += dt; this.plane.syncModel(dt); this.world.update(dt, this.worldTime, this.plane.position); this.updateCamera(dt);
    }
    this.audio.update(this.plane.throttle, this.plane.speed, this.state === 'flying', this.plane.fuel > 0);
    this.renderer.render(this.scene, this.camera); requestAnimationFrame(this.frame);
  }
}

export let game;
try { game = new DawnMailRun(); }
catch (error) {
  console.error(error); $('loading').classList.add('hidden'); $('fatal').classList.remove('hidden');
  $('fatal-message').textContent = `无法初始化三维场景。请使用支持 WebGL 的桌面 Chrome，并通过本地 HTTP 服务器打开 game/。${error.message || ''}`;
}
