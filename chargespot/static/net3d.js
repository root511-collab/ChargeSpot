// ChargeSpot – animated city charging-network background for the sign-in pages
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function buildNetwork(canvasHost, stations) {
  const R = rng(2026);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(canvasHost.clientWidth, canvasHost.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  canvasHost.appendChild(renderer.domElement);
  const narrow = () => canvasHost.clientWidth < 980;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x021310);
  scene.fog = new THREE.FogExp2(0x021310, 0.0068);
  const camera = new THREE.PerspectiveCamera(34, canvasHost.clientWidth / canvasHost.clientHeight, 0.1, 400);

  scene.add(new THREE.HemisphereLight(0x9FE9D0, 0x02110E, 0.55));
  const key = new THREE.DirectionalLight(0xBFEFE0, 0.6); key.position.set(-30, 50, 20); scene.add(key);

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x03201B, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  // road grid
  const SIZE = 200, STEP = 10;
  const roads = [];
  const roadMat = new THREE.MeshBasicMaterial({ color: 0x0C4F41 });
  const majorMat = new THREE.MeshBasicMaterial({ color: 0x19A57F });
  for (let v = -SIZE / 2; v <= SIZE / 2; v += STEP) {
    const major = Math.abs(v) % 30 === 0;
    const m = major ? majorMat : roadMat, w = major ? 0.35 : 0.14;
    const a = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, w), m); a.rotation.x = -Math.PI / 2; a.position.set(0, 0.02, v); scene.add(a);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, SIZE), m); b.rotation.x = -Math.PI / 2; b.position.set(v, 0.02, 0); scene.add(b);
    roads.push({ axis: 'x', c: v, major }, { axis: 'z', c: v, major });
  }

  // station positions (lat/lon → city coordinates, snapped next to a road crossing)
  const la = stations.map(s => s.lat), lo = stations.map(s => s.lon);
  const minLa = Math.min(...la), maxLa = Math.max(...la), minLo = Math.min(...lo), maxLo = Math.max(...lo);
  const nodes = stations.map(s => {
    const x = ((s.lon - minLo) / ((maxLo - minLo) || 1) - 0.5) * 80;
    const z = -((s.lat - minLa) / ((maxLa - minLa) || 1) - 0.5) * 70;
    return { ...s, x: Math.round(x / STEP) * STEP + 2.5, z: Math.round(z / STEP) * STEP + 2.5 };
  });
  const near = (x, z) => nodes.some(n => Math.abs(n.x - x) < 7 && Math.abs(n.z - z) < 7);

  // buildings (instanced), taller toward the centre
  const blocks = [];
  for (let gx = -SIZE / 2; gx < SIZE / 2; gx += STEP) for (let gz = -SIZE / 2; gz < SIZE / 2; gz += STEP) {
    const n = 1 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const w = 2 + R() * 3.2, d = 2 + R() * 3.2;
      const x = gx + 1.2 + w / 2 + R() * (STEP - 2.4 - w), z = gz + 1.2 + d / 2 + R() * (STEP - 2.4 - d);
      if (near(x, z)) continue;
      const dist = Math.hypot(x, z);
      const h = (1.2 + R() * 3.2) * (1 + Math.max(0, 1 - dist / 50) * 2.6) * (R() < 0.05 ? 1.8 : 1);
      blocks.push({ x, z, w, d, h });
    }
  }
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
  const bMat = new THREE.MeshStandardMaterial({ color: 0x1A5A4D, roughness: 0.55, metalness: 0.15, emissive: 0x06241E });
  const inst = new THREE.InstancedMesh(bGeo, bMat, blocks.length);
  const M = new THREE.Matrix4(), C = new THREE.Color();
  blocks.forEach((b, i) => {
    M.compose(new THREE.Vector3(b.x, 0, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d)); inst.setMatrixAt(i, M);
    C.setHSL(0.45 + R() * 0.04, 0.35, 0.16 + R() * 0.12); inst.setColorAt(i, C);
  });
  scene.add(inst);
  // rooftop lights on the tall towers
  const capGeo = new THREE.BoxGeometry(1, 0.12, 1);
  blocks.filter(b => b.h > 11).forEach(b => {
    const cap = new THREE.Mesh(capGeo, new THREE.MeshBasicMaterial({ color: R() < 0.5 ? 0x3BE3A6 : 0xF3C46B }));
    cap.scale.set(b.w * 1.02, 1, b.d * 1.02); cap.position.set(b.x, b.h, b.z); scene.add(cap);
  });
  // window glow strips on mid/tall buildings
  const winGeo = new THREE.PlaneGeometry(1, 1);
  blocks.filter(b => b.h > 6).forEach(b => {
    for (let y = 2; y < b.h - 1; y += 2.2) {
      if (R() < 0.45) continue;
      const wm = new THREE.Mesh(winGeo, new THREE.MeshBasicMaterial({ color: R() < 0.8 ? 0xF6D79A : 0x9FF3D2, transparent: true, opacity: 0.18 + R() * 0.35 }));
      wm.scale.set(b.w * 0.8, 0.35, 1); wm.position.set(b.x, y, b.z + b.d / 2 + 0.02); scene.add(wm);
    }
  });

  // charging hubs: light column + expanding rings
  const COLS = { low: 0x3BE3A6, busy: 0xF3B341, full: 0xFF5A4E };
  const beamTex = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    return new THREE.CanvasTexture(c); })();
  const rings = [];
  nodes.forEach((n, i) => {
    const col = COLS[n.load >= 50 ? 'full' : n.load >= 25 ? 'busy' : 'low'];
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: col, map: beamTex, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(n.x, 13, n.z); scene.add(beam);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 1.2, 24), new THREE.MeshStandardMaterial({ color: 0xE9F5F0, emissive: col, emissiveIntensity: 0.8, metalness: 0.4, roughness: 0.3 }));
    core.position.set(n.x, 0.6, n.z); scene.add(core);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 20), new THREE.MeshBasicMaterial({ color: col })); orb.position.set(n.x, 1.8, n.z); scene.add(orb);
    for (let k = 0; k < 2; k++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.set(n.x, 0.08, n.z); scene.add(r); rings.push({ m: r, phase: (i * 0.37 + k * 0.5) % 1 });
    }
  });

  // energy arcs between neighbouring hubs with travelling pulses
  const arcs = [];
  nodes.forEach((a, i) => {
    const near2 = nodes.map((b, j) => ({ b, j, d: Math.hypot(a.x - b.x, a.z - b.z) })).filter(o => o.j > i).sort((p, q) => p.d - q.d).slice(0, 2);
    near2.forEach(({ b, d }) => {
      const mid = new THREE.Vector3((a.x + b.x) / 2, 8 + d * 0.35, (a.z + b.z) / 2);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, 2, a.z), mid, new THREE.Vector3(b.x, 2, b.z));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(60)),
        new THREE.LineBasicMaterial({ color: 0x3BE3A6, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending }));
      scene.add(line);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), new THREE.MeshBasicMaterial({ color: 0xC8FFE9 }));
      scene.add(p); arcs.push({ curve, p, t: R(), s: 0.12 + R() * 0.12 });
    });
  });

  // traffic: light particles flowing along the roads
  const CARS = 900, pos = new Float32Array(CARS * 3), cols = new Float32Array(CARS * 3), cars = [];
  for (let i = 0; i < CARS; i++) {
    const r = roads[Math.floor(R() * roads.length)], lane = (R() < 0.5 ? -1 : 1);
    cars.push({ r, lane, t: R() * SIZE - SIZE / 2, s: (r.major ? 9 : 5) * (0.6 + R() * 0.8) * lane });
    const c = new THREE.Color(R() < 0.55 ? 0x7CF0C4 : (R() < 0.6 ? 0xFFE2A6 : 0xFF7A6B)); cols.set([c.r, c.g, c.b], i * 3);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  scene.add(new THREE.Points(tg, new THREE.PointsMaterial({ size: 1.3, map: dot, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));

  // post-processing
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(canvasHost.clientWidth, canvasHost.clientHeight), 0.85, 0.55, 0.25);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  const mouse = { x: 0, y: 0 };
  window.addEventListener('pointermove', e => { mouse.x = e.clientX / window.innerWidth - 0.5; mouse.y = e.clientY / window.innerHeight - 0.5; });
  window.addEventListener('resize', () => {
    const w = canvasHost.clientWidth, h = canvasHost.clientHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); composer.setSize(w, h);
  });

  camera.filmOffset = narrow() ? 0 : -3; camera.updateProjectionMatrix();
  const clock = new THREE.Clock(); let ang = 0.55;
  (function loop() {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    ang += dt * 0.035;
    const rad = 118;
    camera.position.set(Math.cos(ang) * rad + mouse.x * 10, 66 - mouse.y * 8, Math.sin(ang) * rad);
    camera.lookAt(0, 0, 0);
    cars.forEach((c, i) => {
      c.t += c.s * dt; if (c.t > SIZE / 2) c.t -= SIZE; if (c.t < -SIZE / 2) c.t += SIZE;
      const off = c.lane * 0.28;
      if (c.r.axis === 'x') pos.set([c.t, 0.25, c.r.c + off], i * 3); else pos.set([c.r.c + off, 0.25, c.t], i * 3);
    });
    tg.attributes.position.needsUpdate = true;
    rings.forEach(r => { const p = (t * 0.45 + r.phase) % 1; r.m.scale.setScalar(1 + p * 5); r.m.material.opacity = (1 - p) * 0.8; });
    arcs.forEach(a => { a.t = (a.t + a.s * dt) % 1; a.p.position.copy(a.curve.getPoint(a.t)); });
    composer.render(); requestAnimationFrame(loop);
  })();
}
