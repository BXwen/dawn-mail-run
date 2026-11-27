export const CONFIG = Object.freeze({
  title: '黎明邮路 / Dawn Mail Run',
  seed: 41973,
  duration: 240,
  ringRadius: 15,
  ringTube: 0.85,
  start: { x: 0, y: 66, z: 170, heading: 0, speed: 39, throttle: 0.65 },
  flight: {
    idleSpeed: 17, maxSpeed: 61, stallSpeed: 22, glideSpeed: 31, glideSink: 4.4,
    airResponse: 0.48, groundBrakeResponse: 2.6, bankResponse: 3.1, pitchResponse: 2.6, liftResponse: 2.4,
    turnRate: 0.66, maxBank: 0.72, maxPitch: 0.32,
    throttleRate: 0.29, fuelBase: 0.32, fuelThrottle: 0.7,
    landingSpeed: 44, landingSink: 8.5, refuelSeconds: 2,
    cameraDistance: 24, cameraHeight: 8, cameraFov: 58,
    minAltitude: 1.9, ceiling: 360,
  },
  colors: {
    sea: 0x548f9d, sand: 0xead7ad, grass: 0x8f9e70,
    orange: 0xdb6638, gold: 0xffc366, green: 0xa9e2a3,
    ink: 0x203b43, cream: 0xffe8ba,
  },
  islands: [
    { id: 'beacon', name: '灯塔岛', english: 'BEACON ISLE', x: 0, z: -160, rx: 145, rz: 124, height: 27, type: 'lighthouse', ringHeight: 66, runwayX: 78, runwayZ: 0 },
    { id: 'shore', name: '海岸村', english: 'AMBER COAST', x: 465, z: -540, rx: 154, rz: 118, height: 39, type: 'village', ringHeight: 75, runwayX: 82, runwayZ: 0 },
    { id: 'volcano', name: '火山岛', english: 'EMBER ISLAND', x: 850, z: 20, rx: 160, rz: 141, height: 109, type: 'volcano', ringHeight: 70, ringOffsetX: -95, ringOffsetZ: 65, runwayX: 98, runwayZ: 22 },
    { id: 'fishing', name: '渔村', english: 'TIDELINE BAY', x: 340, z: 510, rx: 142, rz: 112, height: 25, type: 'fishing', ringHeight: 59, runwayX: 77, runwayZ: 0 },
    { id: 'green', name: '绿岛', english: 'FERN HAVEN', x: -360, z: 310, rx: 154, rz: 133, height: 43, type: 'forest', ringHeight: 72, runwayX: 84, runwayZ: 0 },
  ],
});

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
export function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
