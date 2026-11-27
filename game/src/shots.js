import { CONFIG, clamp } from './config.js';

const STEP = 1 / 60;
// Each capture advances a fixed number of real simulation ticks, never wall time.
const SHOTS = Object.freeze({ panorama: 225, takeoff: 105, ring: 372, cockpit: 210 });

function nearestTarget(game) {
  const position = game.plane.position;
  return game.world.targets.filter(target => !target.delivered).reduce((nearest, target) =>
    !nearest || position.distanceToSquared(target.position) < position.distanceToSquared(nearest.position) ? target : nearest, null);
}

function autopilot(game, takeoff = false) {
  const p = game.plane, f = CONFIG.flight, target = nearestTarget(game);
  if (!target) throw new Error('截图航线没有可用的投递目标。');
  game.activeTarget = target;
  // Roll straight along the runway until rotation; steering while grounded can
  // leave the narrow strip before the aircraft has enough airspeed for takeoff.
  if (p.grounded) return { turn: 0, pitch: p.speed > 29 ? -0.7 : 0, throttle: 1, brake: false };
  // The takeoff capture stays on the runway heading after rotation, with level
  // wings and a gentle climb, instead of banking toward the first delivery ring.
  if (takeoff) return { turn: 0, pitch: -0.1 / f.maxPitch, throttle: 1, brake: false };

  const desiredHeading = Math.atan2(target.position.x - p.position.x, p.position.z - target.position.z);
  const error = Math.atan2(Math.sin(desiredHeading - p.heading), Math.cos(desiredHeading - p.heading));
  const turnRate = f.turnRate * (0.62 + p.speed / 120);
  let altitude = target.position.y;
  // Sample ahead, not only under the plane, leaving room to climb over hills.
  for (let distance = 0; distance <= 120; distance += 15) {
    const x = p.position.x + Math.sin(p.heading) * distance;
    const z = p.position.z - Math.cos(p.heading) * distance;
    altitude = Math.max(altitude, game.world.groundHeight(x, z) + 25);
  }
  const rise = clamp((altitude - p.position.y) * 0.7 - p.verticalSpeed * 0.45, -7, 9);
  const desiredPitch = Math.asin(clamp(rise / Math.max(p.speed, f.stallSpeed), -0.8, 0.8));
  return {
    turn: clamp(error * 2.4 / turnRate, -1, 1),
    pitch: clamp(-desiredPitch / f.maxPitch, -1, 1),
    throttle: clamp((0.65 - p.throttle) * 5, -1, 1),
    brake: false,
  };
}

export function stageShot(name, game) {
  if (!Object.hasOwn(SHOTS, name)) throw new Error(`未知截图镜头：${name}`);
  if (game.shotFrozen || game.worldTime !== 0) throw new Error('截图镜头必须从全新世界开始。');
  document.documentElement.dataset.shot = name;
  game.start(true);
  game.worldTime = 0;
  if (name === 'takeoff') {
    // This is the initial condition, not a teleport to a finished composition:
    // start stationary on an existing runway and use the normal takeoff rules.
    const runway = game.world.runwayAt(CONFIG.islands[0]), p = game.plane;
    p.position.set(runway.x, runway.y + CONFIG.flight.minAltitude, runway.z + runway.halfLength - 8);
    p.previous.copy(p.position); p.heading = 0; p.speed = 0; p.throttle = 1; p.grounded = true;
    p.syncModel(0);
  }
  if (name === 'cockpit') game.toggleCamera();
  game.updateCamera(STEP, true);
  for (let frame = 1; frame <= SHOTS[name]; frame++) {
    game.simulate(STEP, autopilot(game, name === 'takeoff'));
    if (game.state !== 'flying') throw new Error(`截图航线未完成：${name}，第 ${frame} 帧。`);
    game.worldTime = frame * STEP;
    game.world.update(STEP, game.worldTime, game.plane.position);
    game.updateCamera(STEP);
  }
  if (name === 'panorama') {
    // Raise only the frozen viewpoint: parallax lowers the nearby plane clear
    // of the distant ring while preserving the dawn horizon and island framing.
    game.camera.position.y += 4;
    game.camera.updateMatrixWorld();
  }
  if (name === 'takeoff') {
    // Frame the newly airborne plane from the windsock side, keeping the
    // runway and its marker poles in view without changing the chase camera.
    const p = game.plane.position;
    game.camera.position.set(p.x + 20, p.y + 8, p.z + 24);
    game.camera.up.set(0, 1, 0);
    game.camera.lookAt(p.x + 4, p.y + 0.5, p.z - 3);
    game.camera.updateMatrixWorld();
  }
  // HUD is populated after the camera settles. No transient messages or delivery
  // flashes are allowed to cover the frozen scene, even if a route is extended.
  game.hud.toastTime = 0; game.hud.flashTime = 0;
  document.getElementById('toast').classList.remove('show');
  document.getElementById('delivery-flash').style.opacity = 0;
  game.hud.update(0, game);
  if (name === 'takeoff') {
    // Runway proximity is expected just after liftoff; hide the warning only
    // in this frozen capture, leaving normal-flight alerts unchanged.
    game.hud.elements.warning.textContent = '';
    game.hud.elements.warning.classList.add('hidden');
  }
  game.input.clear(); game.audio.update(0, 0, false);
  game.shotFrozen = true;
  game.renderer.render(game.scene, game.camera);
}
