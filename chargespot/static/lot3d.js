// ChargeSpot – real-time 3D parking lot (three.js, runs fully offline)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const STATUS_COL = { 'Available': 0x3BE3A6, 'Occupied': 0xFF5A4E, 'Reserved': 0xF3B341, 'Out of Service': 0x8FA3A0 };
const CAR_COLS = [0xF2F4F5, 0xB23A3A, 0x1D6FA3, 0x2B2F33, 0xD9A94E, 0x6E7F86, 0x0E7A5F];

export function buildLot(container, bays, onPick) {
  const W = container.clientWidth, H = container.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x031512);
  scene.fog = new THREE.Fog(0x031512, 45, 110);

  const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 200);
  const half = Math.ceil(bays.length / 2);
  const BW = 3.2, BD = 5.6, LANE = 6.5;
  const lotW = half * BW + 4, lotD = BD * 2 + LANE + 4;
  camera.position.set(lotW * 0.38, lotW * 0.42 + 7, lotD * 0.95 + 4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.minDistance = 10; controls.maxDistance = 70;
  controls.autoRotate = true; controls.autoRotateSpeed = 0.6;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  // lights
  scene.add(new THREE.HemisphereLight(0xBFE9DC, 0x0A1A16, 1.0));
  const sun = new THREE.DirectionalLight(0xCFE3FF, 0.9);
  sun.position.set(-18, 30, 14); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40 });
  scene.add(sun);

  const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7, metalness: 0.05 }, o));

  // ground + lot surface
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), mat(0x0A231E, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
  const lot = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.3, lotD), mat(0x2E3B3D, { roughness: 0.95 }));
  lot.position.y = 0.0; lot.receiveShadow = true; scene.add(lot);
  const curb = new THREE.Mesh(new THREE.BoxGeometry(lotW + 0.6, 0.35, lotD + 0.6), mat(0x1D3B35, { emissive: 0x0B2520 }));
  curb.position.y = -0.03; scene.add(curb);

  // lane dashes
  for (let x = -lotW / 2 + 1.5; x < lotW / 2 - 1; x += 2.6) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.02, 0.18), mat(0xF3D28B, { emissive: 0x6b5520 }));
    d.position.set(x + 0.65, 0.17, 0); scene.add(d);
  }

  // number labels (canvas textures)
  function label(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.92)'; g.font = 'bold 72px Arial';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 64);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.4), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    m.rotation.x = -Math.PI / 2; return m;
  }

  const pickables = [];
  const rings = {};
  const lineMat = mat(0xFFFFFF, { emissive: 0x333333 });

  bays.forEach((b, idx) => {
    const top = idx < half, i = top ? idx : idx - half;
    const x = -lotW / 2 + 2 + BW / 2 + i * BW;
    const z = top ? -(LANE / 2 + BD / 2) : (LANE / 2 + BD / 2);
    const dir = top ? -1 : 1;           // charger side (away from the lane)
    const group = new THREE.Group(); group.position.set(x, 0.15, z); scene.add(group);

    // bay lines
    [-BW / 2, BW / 2].forEach(dx => {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, BD), lineMat); l.position.set(dx, 0.02, 0); group.add(l);
    });
    const back = new THREE.Mesh(new THREE.BoxGeometry(BW, 0.03, 0.1), lineMat); back.position.set(0, 0.02, dir * BD / 2); group.add(back);

    // floor tile (clickable) + status strip
    const col = STATUS_COL[b.status] || 0x8FA3A0;
    const tile = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.15, BD - 0.1), new THREE.MeshStandardMaterial({ color: 0x324244, transparent: true, opacity: 0.0 }));
    tile.rotation.x = -Math.PI / 2; tile.position.y = 0.03; tile.userData = b; group.add(tile); pickables.push(tile);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(BW - 0.6, 0.04, 0.22), mat(col, { emissive: col, emissiveIntensity: 1.4 }));
    strip.position.set(0, 0.04, dir * (BD / 2 - 0.45)); group.add(strip);

    const lab = label(b.label); lab.position.set(0, 0.05, -dir * (BD / 2 - 1.0)); group.add(lab);

    // charger pillar
    const pil = new THREE.Group(); pil.position.set(0, 0, dir * (BD / 2 + 0.35)); group.add(pil);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.55), mat(0xF1F5F2, { roughness: 0.35, metalness: 0.2 }));
    body.position.y = 1.2; body.castShadow = true; pil.add(body);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), mat(0x0B2A24, { emissive: 0x0F4A3E, emissiveIntensity: 0.8 }));
    screen.position.set(0, 1.75, -dir * 0.281); if (!top) screen.rotation.y = Math.PI; pil.add(screen);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.05), mat(col, { emissive: col, emissiveIntensity: 2.2 }));
    led.position.set(0, 1.28, -dir * 0.29); pil.add(led);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.65), mat(0x0E7A5F)); cap.position.y = 2.45; pil.add(cap);

    // car on occupied bays
    if (b.status === 'Occupied') {
      const car = new THREE.Group(); car.position.set(0, 0, dir * 0.3); group.add(car);
      const cc = CAR_COLS[idx % CAR_COLS.length];
      const cb = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 4.3), mat(cc, { roughness: 0.25, metalness: 0.6 }));
      cb.position.y = 0.65; cb.castShadow = true; car.add(cb);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), mat(0x10262A, { roughness: 0.1, metalness: 0.8 }));
      cab.position.set(0, 1.3, 0.1); cab.castShadow = true; car.add(cab);
      [[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.4], [0.95, -1.4]].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 18), mat(0x111111));
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.38, wz); car.add(w);
      });
      const cable = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 8, 24, Math.PI / 1.2), mat(0x3BE3A6, { emissive: 0x3BE3A6, emissiveIntensity: 1.5 }));
      cable.position.set(0.6, 1.0, dir * 2.4); cable.rotation.y = Math.PI / 2; car.add(cable);
    }
    // reserved: amber hologram outline
    if (b.status === 'Reserved') {
      const holo = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.4, 4.2), new THREE.MeshBasicMaterial({ color: 0xF3B341, transparent: true, opacity: 0.16 }));
      holo.position.set(0, 0.75, dir * 0.3); group.add(holo);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(holo.geometry), new THREE.LineBasicMaterial({ color: 0xF3B341 }));
      edges.position.copy(holo.position); group.add(edges);
    }
    // selection ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.6, 48), new THREE.MeshBasicMaterial({ color: 0x3BE3A6, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; group.add(ring);
    rings[b.id] = ring;
  });

  // solar canopies over both rows
  [-1, 1].forEach(s => {
    const z = s * (LANE / 2 + BD - 0.9);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(half * BW + 1.2, 0.25, 3.4), mat(0x0E7A5F, { roughness: 0.4 }));
    canopy.position.set(-lotW / 2 + 2 + (half * BW) / 2, 5.4, z); canopy.castShadow = true; scene.add(canopy);
    for (let k = 0; k < half; k++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(BW - 0.35, 0.06, 3.0), mat(0x0B3B5C, { roughness: 0.15, metalness: 0.7, emissive: 0x06213A }));
      p.position.set(-lotW / 2 + 2 + BW / 2 + k * BW, 5.56, z); scene.add(p);
    }
    for (let k = 0; k <= half; k += Math.max(1, Math.floor(half / 3))) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.3, 12), mat(0xDCE6E1, { metalness: 0.5 }));
      post.position.set(-lotW / 2 + 2 + k * BW, 2.7, z + s * 1.4); post.castShadow = true; scene.add(post);
    }
  });

  // palms around the lot
  function palm(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 5, 8), mat(0x8A6A3E)); trunk.position.y = 2.5; trunk.castShadow = true; g.add(trunk);
    for (let a = 0; a < 7; a++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.8, 4), mat(0x1F7A4D)); leaf.castShadow = true;
      leaf.position.set(Math.cos(a) * 1.0, 5.0, Math.sin(a) * 1.0); leaf.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); g.add(leaf);
    }
  }
  [[-lotW / 2 - 3, -lotD / 2], [lotW / 2 + 3, -lotD / 2 + 2], [-lotW / 2 - 3.5, lotD / 2 - 1], [lotW / 2 + 3.5, lotD / 2]].forEach(([x, z]) => palm(x, z));

  // city towers in the distance
  for (let k = 0; k < 14; k++) {
    const h = 10 + (k * 37 % 23);
    const t = new THREE.Mesh(new THREE.BoxGeometry(3.5, h, 3.5), mat(0x0E3F37, { emissive: 0x0A2E28, roughness: 0.3, metalness: 0.4 }));
    t.position.set(-44 + k * 6.8, h / 2, -52 - (k % 3) * 6); scene.add(t);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, h - 2), new THREE.MeshBasicMaterial({ color: 0xF3D28B, transparent: true, opacity: 0.12 }));
    win.position.set(t.position.x, h / 2, t.position.z + 1.76); scene.add(win);
  }

  // post-processing glow
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.5, 0.82));
  composer.addPass(new OutputPass());

  // picking
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let selected = null;
  function select(id) {
    if (selected && rings[selected]) rings[selected].material.opacity = 0;
    selected = id; if (rings[id]) rings[id].material.opacity = 0.95;
  }
  renderer.domElement.addEventListener('click', ev => {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(pickables)[0];
    if (hit) { select(hit.object.userData.id); onPick(hit.object.userData); }
  });
  renderer.domElement.style.cursor = 'pointer';

  window.addEventListener('resize', () => {
    const w = container.clientWidth, h = container.clientHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); composer.setSize(w, h);
  });

  const clock = new THREE.Clock();
  (function loop() {
    const t = clock.getElapsedTime();
    if (selected && rings[selected]) rings[selected].scale.setScalar(1 + Math.sin(t * 4) * 0.06);
    controls.update(); composer.render(); requestAnimationFrame(loop);
  })();

  return {
    select,
    view(kind) {
      controls.autoRotate = false;
      if (kind === 'top') camera.position.set(0.01, 48, 0.01);
      else camera.position.set(lotW * 0.38, lotW * 0.42 + 7, lotD * 0.95 + 4);
      controls.update();
    },
    spin() { controls.autoRotate = !controls.autoRotate; },
    speed(v) { controls.autoRotate = true; controls.autoRotateSpeed = v; },
  };
}
