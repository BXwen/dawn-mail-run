import { CONFIG, clamp } from './config.js';
const T = window.THREE;
const $ = id => document.getElementById(id);
export const formatTime = time => `${String(Math.floor(Math.max(0, time) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, time) % 60)).padStart(2, '0')}`;
const SVG = 'http://www.w3.org/2000/svg';

export class HUD {
  constructor(world) {
    this.world = world; this.elements = {}; this.toastTime = 0; this.flashTime = 0; this.projected = new T.Vector3();
    ['time-value', 'speed-value', 'altitude-value', 'heading-value', 'cardinal', 'compass-value', 'fuel-fill', 'fuel-value', 'throttle-value', 'flight-mode', 'delivered-value', 'target-label', 'target-name', 'target-distance', 'target-state', 'compass-ticker', 'warning', 'refuel', 'refuel-progress', 'refuel-text'].forEach(id => this.elements[id] = $(id));
    this.stops = world.targets.map((target, i) => {
      const row = document.createElement('div'); row.className = 'route-stop';
      row.innerHTML = `<i class="stop-dot"></i><span class="stop-name">${target.name}</span><span class="stop-order">0${i + 1}</span>`;
      $('route-stops').appendChild(row); return row;
    });
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let degree = -360; degree <= 720; degree += 15) {
      const tick = document.createElement('div'); tick.className = `compass-tick${degree % 45 === 0 ? ' major' : ''}`;
      tick.style.left = `${(degree + 360) * 3}px`;
      if (degree % 45 === 0) { const label = document.createElement('em'); label.textContent = names[((degree / 45) % 8 + 8) % 8]; tick.appendChild(label); }
      this.elements['compass-ticker'].appendChild(tick);
    }
    this.makeMap();
  }
  makeMap() {
    const svg = $('route-map');
    const el = (tag, attrs, parent = svg) => {
      const n = document.createElementNS(SVG, tag); Object.entries(attrs).forEach(([key, value]) => n.setAttribute(key, value)); parent.appendChild(n); return n;
    };
    this.mapPoint = (x, z) => ({ x: 28 + (x + 420) / 1420 * 140, y: 15 + (z + 680) / 1340 * 126 });
    for (let i = 0; i < 5; i++) { el('line', { x1: 0, y1: 20 + i * 30, x2: 180, y2: 20 + i * 30, stroke: '#aac7b3', opacity: '.07' }); el('line', { x1: 18 + i * 36, y1: 0, x2: 18 + i * 36, y2: 156, stroke: '#aac7b3', opacity: '.07' }); }
    this.world.targets.forEach(t => { const p = this.mapPoint(t.x, t.z); el('ellipse', { cx: p.x, cy: p.y, rx: t.rx / 1420 * 135, ry: t.rz / 1340 * 125, fill: '#8caa94', 'fill-opacity': '.22', stroke: '#a4bca0', 'stroke-opacity': '.4', 'stroke-width': '.7', transform: `rotate(-16 ${p.x} ${p.y})` }); });
    const points = [this.mapPoint(CONFIG.start.x, CONFIG.start.z), ...this.world.targets.map(t => this.mapPoint(t.x, t.z))];
    el('polyline', { points: points.map(p => `${p.x},${p.y}`).join(' '), fill: 'none', stroke: '#edc18a', 'stroke-width': '.8', 'stroke-dasharray': '2.5 3', opacity: '.65' });
    this.mapDots = this.world.targets.map(t => { const p = this.mapPoint(t.x, t.z); return el('circle', { cx: p.x, cy: p.y, r: 3.2, fill: '#233e45', stroke: '#f5c689', 'stroke-width': '1.4' }); });
    this.mapPlane = el('g', {}); el('path', { d: 'M0,-6 L4,5 L0,2 L-4,5 Z', fill: '#ffe2ae', stroke: '#203c43', 'stroke-width': '.8' }, this.mapPlane);
  }
  state(state) {
    $('title-screen').classList.toggle('hidden', state !== 'title');
    $('hud').classList.toggle('hidden', state === 'title' || state === 'result');
    $('pause-screen').classList.toggle('hidden', state !== 'paused');
    $('result-screen').classList.toggle('hidden', state !== 'result');
    if (state === 'title') { $('delivery-flash').style.opacity = 0; this.toastTime = 0; $('toast').classList.remove('show'); }
  }
  toast(title, subtitle, duration = 4) {
    const toast = $('toast'); toast.querySelector('strong').textContent = title; toast.querySelector('small').textContent = subtitle;
    this.toastTime = duration; toast.classList.add('show');
  }
  delivery(target, delivered) {
    this.toast(`✓ ${target.name} · 邮件送达`, `+100 POINTS   /   ${String(delivered).padStart(2, '0')} OF 05 DELIVERED`, 3.6);
    this.flashTime = 0.6; $('delivery-flash').style.opacity = 0.85;
  }
  camera(cockpit) { $('camera-button').textContent = cockpit ? 'C 驾驶舱视角' : 'C 追逐视角'; }
  layoutCockpit(cockpit, camera) {
    const panel = document.querySelector('.instruments');
    $('hud').classList.toggle('cockpit-mode', cockpit);
    ['width', 'left', 'bottom'].forEach(property => panel.style.removeProperty(property));
    if (!cockpit) return;
    const w = window.innerWidth, h = window.innerHeight, margin = w > 900 ? 30 : 18;
    const focal = h / (2 * Math.tan(camera.fov * Math.PI / 360));
    // KNOTS is the leftmost camera-local dial, centered at (-.93, -.93, -2.6).
    // Reserve the entire cluster, including its rims and needles, with padding.
    const available = w / 2 - (0.93 + 0.43) * focal / 2.56 - margin - 16;
    if (available >= 280) {
      panel.style.width = `${Math.min(w > 900 ? 457 : 408, available)}px`;
    } else {
      // On narrow screens, place flight data above the entire dial cluster,
      // beside the route panel, rather than squeezing it over the instruments.
      const route = document.querySelector('.route-panel').getBoundingClientRect();
      const left = route.right + 12;
      const dialTop = h / 2 + (0.93 - 0.43) * focal / 2.62;
      panel.style.left = `${left}px`;
      panel.style.width = `${Math.max(1, Math.min(408, w - left - margin))}px`;
      panel.style.bottom = `${Math.max(65, h - dialTop + 12)}px`;
    }
  }
  muted(value) { $('mute-button').textContent = value ? 'M 已静音' : 'M 声音开'; }
  update(dt, game) {
    const p = game.plane, e = this.elements;
    const hdg = (Math.round(p.heading * 180 / Math.PI) + 360) % 360;
    e['time-value'].textContent = formatTime(CONFIG.duration - game.elapsed);
    $('time-panel').classList.toggle('urgent', CONFIG.duration - game.elapsed < 45);
    e['speed-value'].textContent = String(Math.round(p.speed * 1.94384)).padStart(3, '0');
    e['altitude-value'].textContent = String(Math.max(0, Math.round(p.position.y))).padStart(3, '0');
    e['heading-value'].textContent = String(hdg).padStart(3, '0'); e['compass-value'].textContent = `${String(hdg).padStart(3, '0')}°`;
    e['cardinal'].textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(hdg / 45) % 8];
    const width = e['compass-ticker'].parentElement.clientWidth;
    e['compass-ticker'].style.transform = `translateX(${width / 2 - 1080 - p.heading * 180 / Math.PI * 3}px)`;
    e['fuel-fill'].style.width = `${p.fuel}%`; e['fuel-fill'].style.background = p.fuel < 25 ? '#f49773' : '#efc185';
    e['fuel-value'].textContent = `${Math.ceil(p.fuel)}%`; e['throttle-value'].textContent = `THR ${Math.round(p.throttle * 100)}%`;
    e['delivered-value'].textContent = `${String(game.delivered).padStart(2, '0')} / 05`;
    e['flight-mode'].textContent = p.grounded ? '着陆 · ON GROUND' : p.fuel <= 0 ? '滑翔 · GLIDING' : p.speed < CONFIG.flight.stallSpeed ? '失速 · STALL' : p.verticalSpeed > 2 ? '爬升 · CLIMB' : p.verticalSpeed < -2 ? '下降 · DESCENT' : '巡航 · CRUISE';
    let warning = '';
    if (p.fuel <= 0) warning = '燃油耗尽 · 保持滑翔，寻找迫降地点';
    else if (p.grounded) warning = p.speed < 3 ? (p.refuelTime >= CONFIG.flight.refuelSeconds ? '补给完成 · W 加油门，↑ 抬头起飞' : '保持刹车 · 补给中') : '按住 SPACE 停稳 · W 加油门，↑ 抬头起飞';
    else if (p.speed < CONFIG.flight.stallSpeed + 1) warning = '空速过低 · 松开减速，W 增加油门';
    else if (game.world.groundHeight(p.position.x, p.position.z) + 15 > p.position.y) warning = '地形接近 · ↑ 抬头爬升 / 跑道低速着陆';
    else if (p.fuel < 25) warning = '低燃油 · 在土跑道着陆，按住 SPACE 停稳 2 秒';
    e.warning.textContent = warning; e.warning.classList.toggle('hidden', !warning);
    e.refuel.classList.toggle('hidden', !(p.grounded && p.speed < 3 && p.fuel < 99.95));
    e['refuel-progress'].style.width = `${p.refuelTime / CONFIG.flight.refuelSeconds * 100}%`;
    e['refuel-text'].textContent = `保持停稳 ${Math.max(0, CONFIG.flight.refuelSeconds - p.refuelTime).toFixed(1)} 秒`;
    const active = game.activeTarget;
    this.stops.forEach((stop, i) => { stop.classList.toggle('done', this.world.targets[i].delivered); stop.classList.toggle('active', active && i === active.index); });
    this.mapDots.forEach((dot, i) => { dot.setAttribute('fill', this.world.targets[i].delivered ? '#b4e4a7' : '#233e45'); dot.setAttribute('stroke', this.world.targets[i].delivered ? '#b4e4a7' : '#efc185'); });
    const map = this.mapPoint(p.position.x, p.position.z);
    this.mapPlane.setAttribute('transform', `translate(${clamp(map.x, 7, 173)} ${clamp(map.y, 7, 149)}) rotate(${hdg})`);
    this.updateTarget(active, p.position, game.camera);
    if (this.toastTime > 0) { this.toastTime -= dt; if (this.toastTime <= 0) $('toast').classList.remove('show'); }
    if (this.flashTime > 0) { this.flashTime -= dt; if (this.flashTime < 0.4) $('delivery-flash').style.opacity = 0; }
  }
  updateTarget(target, position, camera) {
    const label = this.elements['target-label']; label.classList.toggle('hidden', !target); if (!target) return;
    this.elements['target-name'].textContent = target.name;
    const distance = position.distanceTo(target.position);
    this.elements['target-distance'].textContent = distance > 1000 ? `${(distance / 1000).toFixed(2)} km` : `${Math.round(distance)} m`;
    this.projected.copy(target.position); this.projected.y += CONFIG.ringRadius + 5; this.projected.project(camera);
    const w = window.innerWidth, h = window.innerHeight;
    const labelWidth = label.offsetWidth || 175, labelHeight = label.offsetHeight || 74;
    const minX = labelWidth / 2 + (w > 900 ? 230 : 18), maxX = w - labelWidth / 2 - 18;
    const minY = Math.min(h * 0.37, 120 + labelHeight), maxY = Math.max(minY, h - (w < 620 ? 230 : 205));
    let x = (this.projected.x + 1) * w / 2, y = (-this.projected.y + 1) * h / 2;
    const behind = this.projected.z > 1;
    if (behind) {
      const delta = target.position.clone().sub(position); const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      x = delta.dot(right) > 0 ? maxX : minX; y = h * 0.49;
    }
    const edge = behind || x < minX || x > maxX || y < minY || y > maxY;
    label.classList.toggle('edge', edge); this.elements['target-state'].textContent = edge ? '转向目标 · NEXT DELIVERY' : '下一站 · NEXT DELIVERY';
    label.style.left = `${clamp(x, minX, maxX)}px`; label.style.top = `${clamp(y, minY, maxY)}px`;
    label.querySelector('.target-arrow').textContent = behind ? (x > w / 2 ? '→' : '←') : '⌄';
  }
  result({ won, reason, score, delivered, elapsed, best, newBest }) {
    $('result-eyebrow').textContent = won ? 'MORNING DISPATCH COMPLETE' : 'FLIGHT LOG / DAWN MAIL SERVICE';
    $('result-icon').textContent = won ? '✓' : '↘';
    $('result-heading').textContent = won ? '问候，已全部送达。' : '这趟邮路，先到这里。';
    $('result-message').textContent = won ? '第一缕晨光抵达前，你把海岛连在了一起。' : reason;
    $('result-score').textContent = score;
    $('result-delivered').textContent = `${delivered} / 5`; $('result-time').textContent = formatTime(elapsed);
    $('best-line').textContent = `${newBest ? '✦ 新纪录  ·  ' : ''}最佳得分 ${best.score}  /  最多送达 ${best.delivered} 封${best.time !== null ? `  /  最快通关 ${formatTime(best.time)}` : ''}`;
  }
}
