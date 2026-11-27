import { CONFIG, clamp, rng } from './config.js';
const T = window.THREE;
const UP = new T.Vector3(0, 1, 0);

export class Archipelago {
  constructor(scene, seed = CONFIG.seed) {
    this.scene = scene; this.random = rng(seed); this.targets = []; this.clouds = []; this.birds = []; this.particles = [];
    this.materials = new Map();
    this.makeSky(); this.makeSea();
    CONFIG.islands.forEach((island, index) => this.makeIsland(island, index));
    this.makeClouds(); this.batchStaticGeometry(); this.makeParticles();
  }
  material(color, extra = {}) {
    if (Object.keys(extra).length) return new T.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, ...extra });
    if (!this.materials.has(color)) this.materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.94, flatShading: true }));
    return this.materials.get(color);
  }
  mesh(geo, color, x, y, z, parent = this.scene) {
    const m = new T.Mesh(geo, typeof color === 'number' ? this.material(color) : color);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  box(w, h, d, color, x, y, z, parent) { return this.mesh(new T.BoxGeometry(w, h, d), color, x, y, z, parent); }
  batchStaticGeometry() {
    // Bake stationary scenery by material to keep the whole archipelago inexpensive.
    this.scene.updateMatrixWorld(true);
    const moving = new Set([...this.clouds, ...this.targets.map(t => t.group)]);
    const batches = new Map();
    this.scene.traverse(object => {
      if (!object.isMesh || object.material.isShaderMaterial || Array.isArray(object.material)) return;
      for (let parent = object; parent; parent = parent.parent) if (moving.has(parent)) return;
      const key = `${object.material.uuid}/${object.castShadow}/${object.receiveShadow}`;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(object);
    });
    batches.forEach(objects => {
      if (objects.length < 2) return;
      const positions = [], normals = [], colors = [];
      objects.forEach(object => {
        const source = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone(); source.applyMatrix4(object.matrixWorld);
        const p = source.getAttribute('position'), n = source.getAttribute('normal'), c = source.getAttribute('color');
        for (let i = 0; i < p.count; i++) {
          positions.push(p.getX(i), p.getY(i), p.getZ(i)); normals.push(n.getX(i), n.getY(i), n.getZ(i));
          if (c) colors.push(c.getX(i), c.getY(i), c.getZ(i));
        }
        source.dispose(); object.removeFromParent(); object.geometry.dispose();
      });
      const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
      if (colors.length) geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geometry.computeBoundingSphere();
      const combined = new T.Mesh(geometry, objects[0].material); combined.castShadow = objects[0].castShadow; combined.receiveShadow = objects[0].receiveShadow; this.scene.add(combined);
    });
  }
  makeSky() {
    this.scene.background = new T.Color(0xe6b89e);
    this.scene.fog = new T.FogExp2(0xd8b8a3, 0.00048);
    const sky = new T.Mesh(new T.SphereGeometry(6500, 32, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: { top: { value: new T.Color(0x809eae).convertLinearToSRGB() }, horizon: { value: new T.Color(0xf0c5ac).convertLinearToSRGB() }, bottom: { value: new T.Color(0xf7d0aa).convertLinearToSRGB() } },
      vertexShader: 'varying vec3 vPosition; void main(){vPosition=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vPosition; void main(){float h=normalize(vPosition).y; vec3 col=mix(horizon,top,smoothstep(0.02,0.65,h)); col=mix(col,bottom,1.0-smoothstep(-0.25,0.02,h)); gl_FragColor=vec4(col,1.0);}',
    })); sky.frustumCulled = false; this.scene.add(sky); this.sky = sky;
    this.scene.add(new T.HemisphereLight(0xffe2c3, 0x567a7a, 0.95));
    this.sunLight = new T.DirectionalLight(0xffd4ad, 1.75); this.sunLight.position.set(-360, 460, -630);
    this.sunLight.castShadow = true; this.sunLight.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sunLight.shadow.camera, { left: -240, right: 240, top: 240, bottom: -240, near: 1, far: 1300 });
    this.sunLight.shadow.bias = -0.0005; this.sunLight.shadow.normalBias = 0.5;
    this.scene.add(this.sunLight); this.scene.add(this.sunLight.target);
    const sun = this.mesh(new T.SphereGeometry(112, 32, 20), new T.MeshBasicMaterial({ color: 0xffe0a3, fog: false }), -780, 320, -2550);
    sun.castShadow = false;
    const haloCanvas = document.createElement('canvas'); haloCanvas.width = haloCanvas.height = 128;
    const c = haloCanvas.getContext('2d'); const grad = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,214,155,.32)'); grad.addColorStop(0.35, 'rgba(255,183,133,.15)'); grad.addColorStop(1, 'rgba(255,180,125,0)');
    c.fillStyle = grad; c.fillRect(0, 0, 128, 128);
    const halo = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(haloCanvas), transparent: true, depthWrite: false, fog: false }));
    halo.position.copy(sun.position); halo.scale.set(820, 820, 1); this.scene.add(halo);
    // A distant necklace of uninhabited rocks gives the horizon a readable silhouette.
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      const m = this.mesh(new T.ConeGeometry(110 + this.random() * 90, 60 + this.random() * 100, 5), 0x8a9791, Math.sin(angle) * 2200, 0, Math.cos(angle) * 2200);
      m.scale.z = 1.8; m.castShadow = false;
    }
  }
  makeSea() {
    this.seaMaterial = new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, fogColor: { value: new T.Color(0xd8b8a3).convertLinearToSRGB() } },
      vertexShader: `varying vec3 world; uniform float time;
        void main(){ vec3 p=position; p.z+=sin(p.x*.023+time*.8)*.25+cos(p.y*.031+time*.65)*.19;
        world=(modelMatrix*vec4(p,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0); }`,
      fragmentShader: `precision highp float; varying vec3 world; uniform float time; uniform vec3 fogColor;
        void main(){ vec2 p=world.xz; float wave=sin(p.x*.055+p.y*.031+time*.8)+sin(p.y*.09-p.x*.024-time*.6);
          vec3 color=mix(vec3(.245,.465,.51),vec3(.40,.64,.66),.5+wave*.09);
          float facets=sin(floor(p.x/11.)*1.7+floor(p.y/13.)*2.5); color+=facets*.012;
          float shimmer=pow(max(0.,sin(p.y*.44+sin(p.x*.09)+time*1.5)),16.);
          float path=exp(-pow((p.x+180.+p.y*.23)/max(35.,abs(p.y)*.19),2.));
          color+=vec3(.33,.20,.08)*path*shimmer*.55;
          float fleck=step(.992,sin(p.x*.23+p.y*.087+time*.7)*sin(p.y*.31-p.x*.17)); color+=fleck*.09;
          float d=length(cameraPosition-world); float fog=1.-exp(-d*d*.00000019);
          gl_FragColor=vec4(mix(color,fogColor,clamp(fog,0.,.96)),1.); }`,
    });
    const water = new T.Mesh(new T.PlaneGeometry(18000, 18000, 100, 100), this.seaMaterial);
    water.rotation.x = -Math.PI / 2; water.position.y = -0.22; water.receiveShadow = true; this.scene.add(water); this.water = water;
  }
  shape(a, index) { return 1 + Math.sin(a * 3 + index * 2.1) * 0.055 + Math.cos(a * 5 - index * 1.3) * 0.035; }
  runwayAt(island) { return { x: island.x + island.runwayX, z: island.z + island.runwayZ, y: 3.55, halfWidth: 8, halfLength: 53, island }; }
  islandHeight(island, x, z, index) {
    const dx = (x - island.x) / island.rx, dz = (z - island.z) / island.rz;
    const a = Math.atan2(dz, dx), radius = Math.hypot(dx, dz) / this.shape(a, index);
    if (radius > 1.1) return -3;
    let h;
    if (radius > 0.82) h = 2.9 - (radius - 0.82) * 15;
    else {
      const peak = Math.exp(-((dx + 0.20) ** 2 * 5 + (dz + 0.16) ** 2 * 5.5));
      const ridge = 0.82 + 0.14 * Math.sin(x * 0.065 + z * 0.04) + 0.07 * Math.cos(z * 0.09);
      h = 3 + island.height * peak * ridge * Math.min(1, (0.89 - radius) * 5);
      if (island.type === 'volcano') {
        const r = Math.hypot((dx + 0.23) * 1.12, (dz + 0.2) * 1.16);
        h = 3 + island.height * Math.max(0, 1 - r * 1.48);
        if (r < 0.14) h -= (0.14 - r) * 210;
      }
    }
    const runway = this.runwayAt(island);
    const rx = Math.abs(x - runway.x), rz = Math.abs(z - runway.z);
    const w = clamp(Math.min((32 - rx) / 10, (72 - rz) / 13), 0, 1);
    if (w > 0) h = h * (1 - w) + 3.25 * w;
    return h;
  }
  groundHeight(x, z) {
    let height = -2;
    CONFIG.islands.forEach((island, i) => { if (Math.abs(x - island.x) < island.rx * 1.12 && Math.abs(z - island.z) < island.rz * 1.12) height = Math.max(height, this.islandHeight(island, x, z, i)); });
    return height;
  }
  onRunway(x, z, margin = 0) {
    for (const island of CONFIG.islands) {
      const r = this.runwayAt(island);
      if (Math.abs(x - r.x) <= r.halfWidth + margin && Math.abs(z - r.z) <= r.halfLength + margin) return r;
    }
    return null;
  }
  makeIsland(island, index) {
    const positions = [], colors = [];
    const rings = [0, 0.16, 0.29, 0.42, 0.55, 0.67, 0.77, 0.84, 0.91, 0.98, 1.06, 1.1];
    const segments = 64, vertices = [];
    for (let r = 0; r < rings.length; r++) {
      const row = [];
      for (let s = 0; s < segments; s++) {
        const a = s / segments * Math.PI * 2, shape = this.shape(a, index);
        const x = island.x + Math.cos(a) * island.rx * rings[r] * shape;
        const z = island.z + Math.sin(a) * island.rz * rings[r] * shape;
        row.push(new T.Vector3(x, this.islandHeight(island, x, z, index), z));
      }
      vertices.push(row);
    }
    const triangle = (a, b, c, radius) => {
      const col = new T.Color(); const variation = this.random() * 0.075;
      if (radius > 0.82) col.setHSL(0.112, 0.31, 0.7 + variation);
      else if (island.type === 'volcano' && (a.y + b.y + c.y) / 3 > 28) col.setHSL(0.07, 0.075, 0.29 + variation);
      else col.setHSL(island.type === 'forest' ? 0.25 : 0.215, 0.19, 0.43 + variation);
      col.convertSRGBToLinear();
      for (const v of [a, b, c]) { positions.push(v.x, v.y, v.z); colors.push(col.r, col.g, col.b); }
    };
    for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < segments; s++) {
      const n = (s + 1) % segments;
      triangle(vertices[r][s], vertices[r + 1][n], vertices[r + 1][s], rings[r + 1]);
      if (r) triangle(vertices[r][s], vertices[r][n], vertices[r + 1][n], rings[r + 1]);
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3)); geo.computeVertexNormals();
    const land = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: T.DoubleSide }));
    land.receiveShadow = true; land.castShadow = true; this.scene.add(land);
    // Shallow turquoise shelf and bright, irregular foam around each coast.
    const shelf = this.mesh(new T.CircleGeometry(1, 64), new T.MeshBasicMaterial({ color: 0x72b2af, transparent: true, opacity: 0.43, depthWrite: false }), island.x, -0.02, island.z);
    shelf.rotation.x = -Math.PI / 2; shelf.scale.set(island.rx * 1.19, island.rz * 1.19, 1); shelf.castShadow = false;
    for (let line = 0; line < 2; line++) {
      const points = [];
      for (let s = 0; s <= segments; s++) {
        const a = s / segments * Math.PI * 2, f = this.shape(a, index) * (1.035 + line * 0.06);
        points.push(new T.Vector3(island.x + Math.cos(a) * island.rx * f, 0.16, island.z + Math.sin(a) * island.rz * f));
      }
      this.scene.add(new T.Line(new T.BufferGeometry().setFromPoints(points), new T.LineBasicMaterial({ color: 0xf0e5c8, transparent: true, opacity: line ? 0.27 : 0.7 })));
    }
    this.makeRunway(island);
    this.makeVillage(island, index);
    if (island.type === 'lighthouse') this.makeLighthouse(island.x - 72, island.z + 27);
    if (island.type === 'volcano') {
      const x = island.x - island.rx * 0.23, z = island.z - island.rz * 0.2;
      const lava = this.mesh(new T.CircleGeometry(14, 12), new T.MeshBasicMaterial({ color: 0xec9562 }), x, this.groundHeight(x, z) + 2, z);
      lava.rotation.x = -Math.PI / 2;
    }
    for (let n = 0; n < (island.type === 'forest' ? 64 : 27); n++) {
      const x = island.x + (this.random() - 0.5) * island.rx * 1.55;
      const z = island.z + (this.random() - 0.5) * island.rz * 1.38;
      const y = this.groundHeight(x, z);
      if (y < 4 || this.onRunway(x, z, 19) || (z > island.z + 25 && Math.abs(x - island.x) < 47) || (island.type === 'volcano' && y > 35)) continue;
      this.makeTree(x, y, z, 0.7 + this.random() * 0.8);
    }
    for (let n = 0; n < 16; n++) {
      const a = this.random() * Math.PI * 2, r = 0.85 + this.random() * 0.15;
      const x = island.x + Math.cos(a) * island.rx * r, z = island.z + Math.sin(a) * island.rz * r;
      if (this.onRunway(x, z, 15)) continue;
      const rock = this.mesh(new T.IcosahedronGeometry(2 + this.random() * 4, 0), 0xa4a58e, x, Math.max(0, this.groundHeight(x, z)), z);
      rock.scale.set(1.3, 0.7, 1);
    }
    this.makeTarget(island, index);
  }
  makeRunway(island) {
    const r = this.runwayAt(island);
    this.box(19.5, 0.12, 113, 0xc4ae83, r.x, 3.3, r.z);
    this.box(15.5, 0.16, 106, 0x655a49, r.x, r.y - 0.1, r.z);
    this.box(12.3, 0.035, 100, 0x75654c, r.x, r.y, r.z);
    for (let z = -44; z <= 44; z += 11) {
      for (const side of [-1, 1]) {
        this.box(0.55, 1.2, 0.55, 0xf1dfbb, r.x + side * 9.2, 4, r.z + z);
        this.box(0.62, 0.65, 0.62, 0xe58346, r.x + side * 9.2, 4.68, r.z + z);
      }
      this.box(0.38, 0.035, 3.8, 0xd9c79e, r.x, 3.59, r.z + z);
    }
    for (const end of [-1, 1]) for (const dx of [-4, -2, 2, 4]) this.box(0.8, 0.04, 4.6, 0xf5e7c7, r.x + dx, 3.59, r.z + end * 46);
    const windsockGroup = new T.Group(); this.scene.add(windsockGroup);
    windsockGroup.position.set(r.x + 17, 3.3, r.z + 23);
    // Keep the takeoff island's windsock a small background detail.
    if (island.id === 'beacon') windsockGroup.scale.setScalar(0.45);
    this.mesh(new T.CylinderGeometry(0.14, 0.16, 9, 6), 0xd4c4a1, 0, 4.5, 0, windsockGroup);
    const windsock = this.mesh(new T.CylinderGeometry(0.4, 0.75, 4.2, 8, 1, true), 0xe47e48, 1.8, 8.7, 0, windsockGroup);
    windsock.rotation.z = -Math.PI / 2; windsock.rotation.y = -0.2;
    for (let i = 0; i < 3; i++) {
      const band = this.mesh(new T.CylinderGeometry(0.49 + i * 0.09, 0.54 + i * 0.09, 0.38, 8, 1, true), 0xf0dfbb, 0.5 + i * 1.15, 8.7, 0, windsockGroup);
      band.rotation.z = -Math.PI / 2;
    }
    const hut = this.box(8, 4.2, 7, 0xc4a77c, r.x + 24, 5.4, r.z - 25);
    hut.rotation.y = 0.1;
    this.box(9.5, 0.7, 8, 0x5c7875, r.x + 24, 7.9, r.z - 25);
    this.box(1.8, 2.8, 0.12, 0x3d5754, r.x + 24, 4.7, r.z - 21.4);
    const pump = this.box(1.8, 2.9, 1.8, 0xcb6b45, r.x + 13, 4.85, r.z - 27);
    this.box(1.4, 0.6, 1.87, 0xf4dcb1, pump.position.x, 5.55, pump.position.z);
  }
  makeVillage(island, index) {
    const colors = [0xe0c79d, 0xd9b6a0, 0xe4d8bc, 0xa9bbb1, 0xc5b897];
    const roofColors = [0xa65b43, 0x57797a, 0x9b7154];
    for (let n = 0; n < 8; n++) {
      const x = island.x - 40 + (island.type === 'volcano' ? -63 : 0) + (n % 4) * 20 + (this.random() - 0.5) * 5;
      const z = island.z + 37 + Math.floor(n / 4) * 24;
      const y = this.groundHeight(x, z); if (y < 1.5) continue;
      const w = 9 + this.random() * 4, h = 7 + this.random() * 5, d = 9 + this.random() * 4;
      const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = (this.random() - 0.5) * 0.19; this.scene.add(g);
      this.box(w + 1.2, 1, d + 1.2, 0xc3b492, 0, 0.5, 0, g);
      this.box(w, h, d, colors[(n + index) % colors.length], 0, h / 2 + 1, 0, g);
      // Triangular pitched roof with eaves.
      const roofGeo = new T.CylinderGeometry(1, 1, w + 1.6, 3, 1); roofGeo.rotateZ(Math.PI / 2); roofGeo.rotateX(Math.PI / 2);
      const roof = this.mesh(roofGeo, roofColors[(n + index) % 3], 0, h + 1.1, 0, g); roof.scale.set(1, 4.8, (d + 2) / 1.73);
      this.box(1.9, 3.8, 0.2, 0x485958, -w * 0.18, 2.9, d / 2 + 0.12, g);
      this.box(1.8, 2.1, 0.2, 0xf1c27a, w * 0.26, h * 0.58, d / 2 + 0.14, g);
      this.box(0.13, 2.1, 0.23, 0x6e7260, w * 0.26, h * 0.58, d / 2 + 0.17, g);
      if (n % 2 === 0) this.box(1.5, 4.0, 1.7, 0x9b8b73, -w * 0.25, h + 4, -d * 0.17, g);
    }
    // Jetty, mooring posts, and a small wooden fishing boat.
    const dockX = island.x - 25, dockZ = island.z + island.rz * 0.98;
    this.box(7, 0.65, 37, 0x997c58, dockX, 2.7, dockZ);
    for (let i = -2; i <= 2; i++) for (const side of [-1, 1]) this.box(0.5, 4, 0.5, 0x705d47, dockX + side * 3.5, 1.2, dockZ + i * 8);
    for (let i = 0; i < 12; i++) this.box(7.2, 0.09, 0.15, 0xb0976d, dockX, 3.08, dockZ - 17 + i * 3);
    const boat = this.mesh(new T.ConeGeometry(3, 12, 4), 0xb75d42, dockX + 10, 0.9, dockZ + 3); boat.rotation.x = -Math.PI / 2; boat.scale.y = 1.1; boat.scale.z = 0.42;
    this.box(3.4, 1.0, 5.8, 0xf0d8ae, dockX + 10, 1.8, dockZ + 4);
    this.mesh(new T.CylinderGeometry(0.09, 0.09, 9, 5), 0x655747, dockX + 10, 5.4, dockZ + 4);
    for (let n = 0; n < 3; n++) {
      const bird = new T.Group(); const material = new T.LineBasicMaterial({ color: 0x4a6264 });
      bird.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(-1.7, 0.45, 0), new T.Vector3(0, 0, 0), new T.Vector3(1.7, 0.45, 0)]), material));
      this.scene.add(bird); this.birds.push({ mesh: bird, x: island.x, z: island.z, phase: this.random() * 6.28, height: 36 + n * 4 });
    }
  }
  makeLighthouse(x, z) {
    const y = this.groundHeight(x, z);
    this.mesh(new T.CylinderGeometry(7.8, 9.4, 2.5, 8), 0xbba78a, x, y + 1.2, z);
    this.mesh(new T.CylinderGeometry(3.9, 6.4, 32, 10), 0xf2dec1, x, y + 17, z);
    for (let n = 0; n < 3; n++) this.mesh(new T.CylinderGeometry(4.3 + n * 0.55, 4.6 + n * 0.55, 3.4, 10), 0xb85e43, x, y + 29 - n * 9, z);
    this.mesh(new T.CylinderGeometry(5.9, 5.9, 1.2, 10), 0x536460, x, y + 33.6, z);
    this.mesh(new T.CylinderGeometry(3.3, 3.3, 6, 10), this.material(0xf1d59d, { emissive: 0xe8a953, emissiveIntensity: 0.45 }), x, y + 37, z);
    for (let n = 0; n < 8; n++) {
      const a = n / 8 * Math.PI * 2; this.box(0.22, 6, 0.22, 0x4f605a, x + Math.sin(a) * 3.4, y + 37, z + Math.cos(a) * 3.4);
    }
    this.mesh(new T.ConeGeometry(5.1, 4.2, 10), 0x596e68, x, y + 42, z);
    this.box(2.0, 4.7, 0.24, 0x576b64, x, y + 3.6, z + 6.1);
    const light = new T.PointLight(0xffcf82, 1.3, 45); light.position.set(x, y + 37, z); this.scene.add(light);
  }
  makeTree(x, y, z, s) {
    this.mesh(new T.CylinderGeometry(0.43 * s, 0.7 * s, 6 * s, 5), 0x756b4d, x, y + 3 * s, z);
    for (let n = 0; n < 2; n++) this.mesh(new T.ConeGeometry((4.3 - n) * s, (8.4 - n * 1.8) * s, 6), n ? 0x627f60 : 0x526e56, x, y + (8 + n * 3.6) * s, z);
  }
  makeTarget(island, index) {
    const position = new T.Vector3(island.x + (island.ringOffsetX || 0), island.ringHeight, island.z + (island.ringOffsetZ || 49));
    const group = new T.Group(); group.position.copy(position); this.scene.add(group);
    const last = index === 0 ? CONFIG.start : CONFIG.islands[index - 1];
    group.rotation.y = Math.atan2(last.x - position.x, last.z - position.z);
    const material = new T.MeshBasicMaterial({ color: CONFIG.colors.gold });
    const ring = new T.Mesh(new T.TorusGeometry(CONFIG.ringRadius, CONFIG.ringTube, 10, 64), material); group.add(ring);
    const glow = new T.Mesh(new T.TorusGeometry(CONFIG.ringRadius, 2.5, 8, 64), new T.MeshBasicMaterial({ color: 0xffad57, transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false })); group.add(glow);
    const inner = new T.Mesh(new T.TorusGeometry(CONFIG.ringRadius - 1.6, 0.09, 5, 64), new T.MeshBasicMaterial({ color: 0xffe3a3, transparent: true, opacity: 0.7 })); group.add(inner);
    for (let n = 0; n < 4; n++) {
      const a = n * Math.PI / 2;
      const bracket = this.box(1.3, 3.6, 0.8, new T.MeshBasicMaterial({ color: 0xffe3a5 }), Math.sin(a) * 15, Math.cos(a) * 15, 0, group); bracket.rotation.z = -a;
    }
    const target = { ...island, index, position, group, ring, glow, inner, delivered: false, pulse: 0 };
    this.targets.push(target);
  }
  makeClouds() {
    const cloudMaterial = this.material(0xf0d7c4);
    for (let n = 0; n < 33; n++) {
      const group = new T.Group();
      for (let p = 0; p < 5; p++) {
        const m = this.mesh(new T.IcosahedronGeometry(15 + this.random() * 13, 1), cloudMaterial, (p - 2) * 20, this.random() * 9, this.random() * 12, group);
        m.scale.set(1.3, 0.43, 0.82); m.castShadow = false;
      }
      group.position.set((this.random() - 0.5) * 3400, 175 + this.random() * 150, (this.random() - 0.5) * 3400);
      this.scene.add(group); this.clouds.push(group);
    }
  }
  makeParticles() {
    this.particlePositions = new Float32Array(300 * 3); this.particleColors = new Float32Array(300 * 3);
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(this.particlePositions, 3)); geo.setAttribute('color', new T.BufferAttribute(this.particleColors, 3));
    geo.setDrawRange(0, 0); this.particleGeo = geo;
    this.particleMesh = new T.Points(geo, new T.PointsMaterial({ size: 0.7, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    this.particleMesh.frustumCulled = false; this.scene.add(this.particleMesh);
  }
  deliver(target) {
    target.delivered = true; target.pulse = 1;
    target.ring.material.color.set(0x9fe3a4); target.glow.material.color.set(0xa1edb1); target.inner.material.color.set(0xe0f6bc);
    for (let n = 0; n < 95; n++) {
      const a = this.random() * Math.PI * 2, r = this.random() * 12;
      const local = new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(target.group.quaternion).add(target.position);
      this.particles.push({ position: local, velocity: new T.Vector3((this.random() - 0.5) * 20, (this.random() - 0.25) * 18, (this.random() - 0.5) * 20), life: 1.3 + this.random() * 1.3 });
    }
    this.particles = this.particles.slice(-300);
  }
  reset() {
    this.particles.length = 0; this.particleGeo.setDrawRange(0, 0);
    this.targets.forEach(t => {
      t.delivered = false; t.pulse = 0; t.ring.material.color.set(CONFIG.colors.gold); t.glow.material.color.set(0xffad57); t.inner.material.color.set(0xffe3a3); t.group.scale.setScalar(1);
    });
  }
  update(dt, time, planePosition) {
    this.seaMaterial.uniforms.time.value = time;
    this.sky.position.copy(planePosition); this.water.position.x = planePosition.x; this.water.position.z = planePosition.z;
    this.clouds.forEach((c, i) => { c.position.x += dt * (1.2 + i % 4 * 0.3); if (c.position.x > 2500) c.position.x = -2500; });
    this.birds.forEach(b => { const a = time * 0.15 + b.phase; b.mesh.position.set(b.x + Math.sin(a) * 74, b.height + Math.sin(a * 2) * 3, b.z + Math.cos(a) * 66); b.mesh.rotation.y = -a; b.mesh.scale.y = 0.6 + Math.sin(time * 4 + b.phase) * 0.4; });
    this.targets.forEach(t => {
      t.pulse = Math.max(0, t.pulse - dt * 0.65);
      t.glow.material.opacity = t.delivered ? 0.07 + t.pulse * 0.28 : 0.13 + Math.sin(time * 2.1 + t.index) * 0.035;
      t.glow.scale.setScalar(1 + t.pulse * 0.3);
    });
    this.particles = this.particles.filter(p => p.life > 0);
    this.particles.forEach((p, i) => {
      p.life -= dt; p.velocity.y -= dt * 3; p.position.addScaledVector(p.velocity, dt);
      this.particlePositions.set([p.position.x, p.position.y, p.position.z], i * 3);
      const alpha = Math.min(1, p.life); this.particleColors.set([alpha, alpha * 0.82, alpha * 0.45], i * 3);
    });
    this.particleGeo.setDrawRange(0, this.particles.length); this.particleGeo.attributes.position.needsUpdate = true; this.particleGeo.attributes.color.needsUpdate = true;
    // Follow the player with one shadow frustum, rather than rendering five maps.
    this.sunLight.position.set(planePosition.x - 260, 460, planePosition.z - 350);
    this.sunLight.target.position.set(planePosition.x, 0, planePosition.z);
  }
}
