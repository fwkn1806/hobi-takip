// Üç boyutlu müzik galaksisi. Sayfanın yazılarını bilmez; ne olduğunu on.* ile haber verir.
import * as THREE from 'three';
import * as SHADER from './galaxy-shaders.js';

const { RINGS, OUT, WIDE } = SHADER;
const TAU = Math.PI * 2;
const SIZE = 1.78; // Tek sıra yörüngede gezegenin çapı
const INNER = 5.3; // En içteki yörünge
const GAP = 2.55; // Yörüngeler arası, altı aya kadar
const WHITE = new THREE.Color(1, 1, 1);
const FAN = 12; // Takımyıldızda en çok gezegen
const GOLD = ['#ffc04d', '#d8542f']; // En sevdiklerimin rengi
const LINE = 64;
const TAIL = 150;

const easeOut = (x) => 1 - (1 - x) ** 4;
const easeBoth = (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** b açısının a'ya en yakın hâli. */
const near = (a, b) => a + ((((b - a) % TAU) + TAU * 1.5) % TAU) - Math.PI;
const color = (hex) => { const n = parseInt(hex.slice(1), 16); return new THREE.Color().setRGB((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, THREE.LinearSRGBColorSpace); };

/**
 * cover(song, boy) → { canvas, colors, vivid } sözü verir (galaxy-cover.js).
 * on: { pick(song), empty(), hover(song | null, x, y), landed(song), tone(renk), lost() }
 */
export function createGalaxy(canvas, { base, calm, cover, on }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // Renkler kapaktaki gibi kalsın diye dönüşüm yok.
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 600);
  scene.add(camera);
  const small = Math.min(innerWidth, innerHeight) < 600;
  const U = { time: { value: 0 }, tint: { value: color(base[0]) }, tint2: { value: color(base[1]) }, px: { value: 1 }, focus: { value: 0 }, energy: { value: 1 } };
  const want = { tint: color(base[0]), tint2: color(base[1]) };
  const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  // Hem ışık ekleyen hem arkasını örten yüzeyler (gezegen, yıldız, kapak)
  const SOLID = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const paint = (shader, uniforms, look) => new THREE.ShaderMaterial({ ...shader, uniforms: { ...U, ...uniforms }, ...look });

  /* ---------- Uzay ---------- */
  const cloud = new THREE.WebGLRenderTarget(small ? 1024 : 2048, small ? 512 : 1024, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, depthBuffer: false });
  {
    const once = new THREE.Scene();
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial(SHADER.nebula));
    once.add(sheet);
    renderer.setRenderTarget(cloud);
    renderer.render(once, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    renderer.setRenderTarget(null);
    sheet.geometry.dispose();
    sheet.material.dispose();
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), paint(SHADER.sky, { map: { value: cloud.texture } }, { side: THREE.BackSide, depthWrite: false, depthTest: false }));
  sky.renderOrder = -10;
  scene.add(sky);

  function points(n, shader, fill) {
    const g = new THREE.BufferGeometry();
    const at = new Float32Array(n * 3);
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const p = fill(i); at.set(p.at, i * 3); a.set(p.a, i * 4); }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('a', new THREE.BufferAttribute(a, 4));
    const m = new THREE.Points(g, paint(shader, {}, GLOW));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) / 1.6; };
  const stars = points(small ? 1700 : 4200, SHADER.stars, () => {
    const z = Math.random() * 2 - 1;
    const t = Math.random() * TAU;
    const q = Math.sqrt(1 - z * z);
    const b = Math.random() ** 7;
    return { at: [Math.cos(t) * q * 280, z * 280, Math.sin(t) * q * 280], a: [1.7 + b * 5.6, 0.5 + b * 0.5, Math.random() * 40, Math.random()] };
  });
  stars.renderOrder = -9;

  /* ---------- Yörüngeler ---------- */
  let count = 0;
  let gap = GAP;
  const orbit = (k) => INNER + k * gap;
  const radius = Array.from({ length: RINGS }, (_, k) => INNER + k * GAP);
  const radiusTo = [...radius];
  const ringOn = radius.map(() => 0);
  const ringTo = radius.map(() => 0);
  const bandWidth = { value: 1 };
  const disc = new THREE.Mesh(new THREE.RingGeometry(1.4, OUT, 240, 1), paint(SHADER.disc, { radii: { value: radius }, lit: { value: ringOn }, band0: bandWidth }, { ...GLOW, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2;
  disc.renderOrder = -5;
  scene.add(disc);

  const DUST = small ? 11000 : 34000;
  const dust = points(DUST, SHADER.dust, (i) => {
    const r = 1.9 + Math.random() ** 0.72 * 21;
    const loose = Math.random() < 0.35;
    return {
      at: [r, gauss() * (0.16 + 1.1 * Math.exp(-r * 0.42)) * (loose ? 2.4 : 1), 0],
      a: [Math.log(r) * 1.9 + (i % 2 ? Math.PI : 0) + gauss() * (loose ? 2.6 : 0.62), 0.028 + Math.random() * 0.035 + Math.random() ** 16 * 0.2, 0.3 + Math.random() * 0.6, Math.random()],
    };
  });
  dust.renderOrder = -4;
  const dustColor = new THREE.BufferAttribute(new Float32Array(DUST * 3), 3);
  dust.geometry.setAttribute('col', dustColor);
  /** Yıldız tozu, galaksideki kapakların renklerini taşır. */
  function dye() {
    const all = items.filter((i) => i.colors).flatMap((i) => [i.colors[0], i.colors[0], i.colors[1]]).map(color);
    if (!all.length) all.push(...base.map(color));
    for (let i = 0; i < DUST; i++) { const c = all[Math.floor(Math.random() * all.length)]; dustColor.setXYZ(i, c.r, c.g, c.b); }
    dustColor.needsUpdate = true;
  }

  const sun = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), paint(SHADER.sun, {}, SOLID));
  scene.add(sun);

  /* ---------- Gezegenler ---------- */
  const facePlane = new THREE.PlaneGeometry(WIDE, WIDE);
  const poolPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  let items = [];
  let level = 'normal';

  function texture(source, n) {
    const c = Object.assign(document.createElement('canvas'), { width: n, height: n });
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(source, 0, 0, n, n);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    return t;
  }

  function createItem(song) {
    const bob = Math.random() * TAU;
    const it = { song, ring: 0, angle: 0, to: 0, rad: 0, side: 0, sideTo: 0, fit: 1, fitTo: 1, bob, dim: 1, glow: 0, size: 1, lift: 0, web: 0, spot: new THREE.Vector3(), spotTo: new THREE.Vector3(), big: 1, bigTo: 1, show: 0, spin: 0, s: 1, sharp: '', at: new THREE.Vector3() };
    it.face = new THREE.Mesh(facePlane, paint(SHADER.planet, {
      map: { value: null }, dim: { value: 1 }, glow: { value: 0 }, halo: { value: 1 }, own: { value: new THREE.Color(1, 1, 1) }, show: { value: 0 }, turn: { value: 0 },
      sunDir: { value: new THREE.Vector3(0, 0, 1) }, ringed: { value: 0 }, lean: { value: 0.28 + Math.sin(bob * 3) * 0.22 },
    }, SOLID));
    it.face.userData.it = it;
    it.face.visible = false;
    it.pool = new THREE.Mesh(poolPlane, paint(SHADER.pool, { col: { value: new THREE.Color(1, 1, 1) }, o: { value: 0 } }, GLOW));
    it.pool.renderOrder = -3;
    it.pool.visible = false;
    scene.add(it.pool, it.face);
    return it;
  }
  function drop(it) {
    scene.remove(it.pool, it.face);
    it.gone = true;
    it.map?.dispose();
    it.face.material.dispose();
    it.pool.material.dispose();
  }

  const ORDER = ['', 'small', 'normal', 'large'];
  const PIXELS = { small: 176, normal: small ? 224 : 320, large: small ? 320 : 512 };
  let dyeing;
  /** Kapağı yükler. Gezegen ancak yüzü hazır olunca görünür; daha büyük boy sonradan sessizce yerine geçer. */
  async function dress(it, size) {
    if (ORDER.indexOf(it.asked ?? '') >= ORDER.indexOf(size)) return it.wait;
    it.asked = size;
    it.wait = cover(it.song, size).then((face) => {
      if (it.gone || ORDER.indexOf(it.sharp) >= ORDER.indexOf(size)) return;
      it.sharp = size;
      it.map?.dispose();
      Object.assign(it, { map: texture(face.canvas, PIXELS[size]), canvas: face.canvas, colors: face.colors, vivid: face.vivid });
      it.face.material.uniforms.map.value = it.map;
      it.face.material.uniforms.own.value = color(it.colors[0]);
      it.pool.material.uniforms.col.value = color(it.colors[0]);
      if (!it.ready) { it.ready = true; it.face.visible = it.pool.visible = true; if (start === 1 && !it.comet) it.size = 0.4; }
      clearTimeout(dyeing);
      dyeing = setTimeout(dye, 350);
      retone();
    });
    return it.wait;
  }

  /** Bir aya n gezegen sığdırır: az şarkıda tek sıra, çok şarkıda birkaç sıralı gezegen kuşağı. */
  function belt(n, r, width, big) {
    let best = { lanes: 1, d: 0 };
    for (let lanes = 1; lanes <= 6; lanes++) {
      const along = (TAU * r) / Math.ceil(n / lanes) / 1.13;
      const across = lanes === 1 ? big : (width / lanes) * 1.12;
      const d = Math.min(big, along, across);
      if (d > best.d + 0.02) best = { lanes, d };
    }
    return best;
  }
  function arrange() {
    const focus = mode.kind === 'ring' ? mode.k : -1;
    for (let k = 0; k < count; k++) {
      const mine = items.filter((i) => i.ring === k);
      const wide = focus === k ? 4.6 : gap * 0.86;
      const big = focus === k ? SIZE * 1.12 : (gap / GAP) ** 0.8 * SIZE * (1 + (count <= 6 ? k * 0.045 : 0));
      const { lanes, d } = belt(mine.length, radiusTo[k], wide, big);
      const per = Math.ceil(mine.length / lanes);
      mine.forEach((it, i) => {
        const lane = i % lanes;
        it.sideTo = (lane - (lanes - 1) / 2) * (wide / lanes);
        it.fitTo = d / SIZE;
        it.haloTo = Math.min(1, 18 / mine.length); // Kalabalıkta ışıklar üst üste binip ortayı beyazlatmasın.
        it.to = near(it.to, ((Math.floor(i / lanes) + lane / lanes) / per) * TAU + k * 0.83);
        if (it.fresh) { it.fresh = false; it.angle = it.to; it.rad = radiusTo[k]; it.side = it.sideTo; it.fit = it.fitTo; it.halo = it.haloTo; }
      });
    }
  }

  /* ---------- Ay adları: halkanın ön kenarında kıvrılır ---------- */
  let labels = [];
  function label(k, text) {
    const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 128 });
    const x = c.getContext('2d');
    x.font = "800 104px 'Sofia Sans Extra Condensed Variable', 'Arial Narrow', sans-serif";
    x.fillStyle = '#fff';
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    x.fillText(text, 512, 68);
    const map = new THREE.CanvasTexture(c);
    map.anisotropy = 16;
    const tall = 0.62 * clamp(gap / GAP, 0.72, 1);
    const r = orbit(k);
    const g = new THREE.PlaneGeometry(tall * 8, tall, 40, 1).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i) / r; const q = r + p.getZ(i); p.setXYZ(i, Math.sin(a) * q, 0, Math.cos(a) * q); }
    const m = new THREE.Mesh(g, paint(SHADER.label, { map: { value: map }, o: { value: 0 } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.position.y = 0.02;
    m.renderOrder = -1;
    m.userData = { k, r, text };
    scene.add(m);
    return m;
  }

  /* ---------- Takımyıldız çizgisi ve kuyruklu yıldızın izi ---------- */
  function dots(n, size) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('o', new THREE.BufferAttribute(new Float32Array(n), 1));
    const m = new THREE.Points(g, paint(SHADER.trail, { col: { value: new THREE.Color(1, 1, 1) }, size: { value: size } }, { ...GLOW, depthTest: false }));
    m.frustumCulled = false;
    m.renderOrder = 6;
    m.visible = false;
    scene.add(m);
    return m;
  }
  const line = dots(LINE * FAN, 1.5);
  const tail = dots(TAIL, 2.6);
  let web = [];
  let webOn = 0;
  let scored = false;

  /* ---------- Öne çıkan kapak ve içinden kayan plak (kameraya bağlı) ---------- */
  const hero = new THREE.Group();
  const front = paint(SHADER.front, { map: { value: null }, tilt: { value: new THREE.Vector2() }, open: { value: 0 }, turn: { value: 0 } }, SOLID);
  const box = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), front);
  const record = new THREE.Mesh(new THREE.CircleGeometry(0.485, 128), paint(SHADER.record, { turn: { value: 0 }, tilt: front.uniforms.tilt }, { transparent: true, side: THREE.DoubleSide }));
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), paint(SHADER.aura, { o: { value: 0 } }, GLOW));
  record.position.z = -0.02;
  aura.position.z = -0.35;
  aura.renderOrder = 4;
  record.renderOrder = 5;
  box.renderOrder = 6;
  hero.add(aura, record, box);
  hero.visible = false;
  camera.add(hero);
  let big = null; // Öne gelen (ya da geri dönen) gezegen
  let pick = null; // Açık şarkı
  let flight = 0;
  let flightTo = 0;
  let out = 0;
  let bigMap = null;
  function wear(source) {
    bigMap?.dispose();
    bigMap = new THREE.CanvasTexture(source);
    bigMap.anisotropy = 8;
    front.uniforms.map.value = bigMap;
  }

  /* ---------- Bakış ---------- */
  const cam = { yaw: -0.5, pitch: 0.44, dist: 27, x: 0, y: 0, speed: 0 };
  const aim = { pitch: 0.44, dist: 27, x: 0, y: 0 };
  let zoom = 1;
  let lean = 0; // Kullanıcının dikey eğimi
  let W = 1;
  let H = 1;
  let spin = 0;
  let paused = calm;
  let drag = null;
  let hover = null;
  let mouse = { x: 0, y: 0, in: false };
  let start = calm ? 1 : 0;
  let held = !calm; // İlk kapaklar gelene kadar açılış bekler
  let comet = null;
  let mode = { kind: 'all' };
  let quality = 2;
  let asleep = false;
  const eye = new THREE.PerspectiveCamera(); // Takımyıldız dizilirken bakışın varacağı yer
  const tilt = new THREE.Vector2();
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const turnOf = new THREE.Euler(0, 0, 0, 'YXZ');

  function resize() {
    W = canvas.clientWidth || 1;
    H = canvas.clientHeight || 1;
    const px = Math.min(devicePixelRatio || 1, quality);
    renderer.setPixelRatio(px);
    renderer.setSize(W, H, false);
    U.px.value = px * clamp(H / 900, 0.7, 1.4);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    frame();
    if (mode.kind === 'web') spread();
  }

  function look(who, yaw, pitch, dist, x, y) {
    const view = 2 * dist * Math.tan((camera.fov * Math.PI) / 360);
    who.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    who.lookAt(0, 0, 0);
    who.translateX(x * view * camera.aspect);
    who.translateY(y * view);
    who.updateMatrixWorld();
  }
  /** Yazıların kapladığı yere göre galaksiyi kaydırır. */
  function frame() {
    const tall = H >= W;
    const { kind } = mode;
    const wide = tall ? clamp((0.92 * H) / W, 1, 2.1) : 1;
    const reach = clamp((orbit(Math.max(count, 3) - 1) + 5) / 23, 0.68, 1.18);
    aim.dist = (kind === 'ring' ? 17.5 : kind === 'web' ? 21 : 27 * reach) * (tall ? 0.72 + 0.28 * wide : 1);
    aim.pitch = mode.best && tall ? 0.72 : kind === 'ring' ? 0.3 : kind === 'web' ? 0.36 : 0.44;
    aim.x = tall || pick ? 0 : kind === 'all' ? -0.055 : -0.04;
    aim.y = mode.best ? (tall ? -0.335 : 0.1) : tall ? (kind === 'web' ? -0.1 : -0.17) : kind === 'web' ? 0.015 : kind === 'ring' ? -0.095 : -0.05;
    if (pick) { aim.dist *= 1.12; aim.x = tall ? 0 : 0.16; }
  }
  const seat = (it, size) => { it.bigTo = size; if (it.web < 0.01) { it.spot.copy(it.spotTo); it.big = size; } };
  /** Takımyıldızın gezegenleri öne dizilir. */
  function spread() {
    if (mode.best) { crown(); return; }
    // Sanatçının şarkıları yan yana, eskiden yeniye.
    const tall = H >= W;
    const n = web.length;
    const gap = tall ? Math.min(2.6, 4.3 / Math.max(1, n - 1)) : Math.min(4.6, 13 / Math.max(1, n));
    const size = Math.min(tall ? 1.12 : 1.6, (gap * (tall ? 1.25 : 0.74)) / SIZE);
    const cos = Math.cos(cam.yaw);
    const sin = Math.sin(cam.yaw);
    web.forEach((it, i) => {
      const x = (i - (n - 1) / 2) * gap;
      it.spotTo.set(cos * x + sin * 6, (tall ? 2.2 : 2.9) + (i % 2 ? -1 : 1) * (tall ? 1.1 : 0.55), -sin * x + cos * 6);
      seat(it, size);
    });
  }
  /** En sevdiklerim: birinci ortada en büyük. Geniş ekranda ötekiler iki yana, dik ekranda altına sıralanır. */
  function crown() {
    const list = mode.list.map(find).filter(Boolean);
    const n = list.length;
    const spots = [];
    if (H >= W) {
      // 1, 2, 3, 4 kişilik basamaklar; çizgiler kesişmesin diye sıra yılan gibi döner.
      const steps = [];
      for (let i = 0, row = 1; i < n; i += row, row++) steps.push(list.slice(i, i + row));
      const tallest = H * 0.52;
      const need = steps.reduce((sum, _, k) => sum + [0.31, 0.235, 0.2, 0.18][k] * W + 34, 0);
      const fit = Math.min(1, tallest / need);
      let y = H * 0.1 + (tallest - need * fit) / 2;
      steps.forEach((row, k) => {
        const d = [0.31, 0.235, 0.2, 0.18][k] * W * fit;
        const gap = Math.min(d * 1.75, (W * 0.9) / row.length);
        row.forEach((it, i) => spots.push([it, W / 2 + (k === 2 ? -1 : 1) * (i - (row.length - 1) / 2) * gap, y + d / 2 + (k && i % 2 ? 0.1 : -0.04) * d, d]));
        y += d + 34 * fit;
      });
      web = list;
    } else {
      const gap = Math.min((W * 0.9) / Math.max(n, 1), H * 0.27);
      const most = Math.min(H * 0.18, gap * 1.22);
      const zig = Math.max(most * 0.26, 0.5 * Math.sqrt(Math.max(0, (most + H * 0.03) ** 2 - gap * gap)));
      // Sıra ortadan iki yana açılır: 4 2 1 3 5. Takımyıldızın çizgisi soldan sağa gider.
      web = [];
      list.forEach((it, i) => { if (i % 2) web.unshift(it); else web.push(it); });
      const mid = web.indexOf(list[0]);
      web.forEach((it, i) => {
        const far = Math.abs(i - mid);
        spots.push([it, W / 2 + (i - (n - 1) / 2) * gap, H * 0.33 + (far % 2 ? 1 : -1) * zig + (far ? far * H * 0.008 : -0.12 * most), far ? most * (1.03 - far * 0.05) : Math.min(H * 0.25, gap * 1.5)]);
      });
    }
    // Ekrandaki yerler, bakışın varacağı noktaya göre uzaya çevrilir.
    look(eye, cam.yaw, aim.pitch, aim.dist, aim.x, aim.y);
    const z = aim.dist - 6.5;
    const unit = (2 * z * Math.tan((camera.fov * Math.PI) / 360)) / H;
    for (const [it, x, y, d] of spots) {
      eye.localToWorld(it.spotTo.set((x - W / 2) * unit, (H / 2 - y) * unit, -z));
      seat(it, (d * unit) / SIZE);
    }
  }
  function heroSpot() {
    const tall = H >= W;
    const z = 6;
    const unit = (2 * z * Math.tan((camera.fov * Math.PI) / 360)) / H;
    const px = tall ? Math.min(W * 0.56, H * 0.34) : Math.min(H * 0.54, W * 0.34);
    return { s: px * unit, x: (W * (tall ? 0.41 : 0.28) - W / 2) * unit, y: (H / 2 - H * (tall ? 0.3 : 0.47)) * unit, z: -z };
  }

  /* ---------- Fare ve parmak ---------- */
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  function hit(x, y) {
    point.set((x / W) * 2 - 1, 1 - (y / H) * 2);
    ray.setFromCamera(point, camera);
    const faces = items.filter((i) => i.ready && i.show > 0.5 && i.dim > 0.3).map((i) => i.face);
    // Küçük gezegenlere dokunmak kolay olsun diye tutma alanı biraz geniştir.
    return ray.intersectObjects(faces, false).find((h) => Math.hypot(h.uv.x - 0.5, h.uv.y - 0.5) * WIDE < (h.object.userData.it.s < 1 ? 0.7 : 0.54))?.object.userData.it ?? null;
  }
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const fingers = new Map();
  let pinch = 0;
  const spreadOf = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, spot(e));
    if (fingers.size === 2) { pinch = spreadOf() * zoom; drag = null; } else drag = { ...spot(e), moved: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = spot(e);
    mouse = { ...p, in: e.pointerType === 'mouse' };
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, p);
    if (fingers.size === 2) { zoom = clamp(pinch / spreadOf(), 0.4, 1.7); return; }
    if (!drag) return;
    const dx = p.x - drag.x;
    const dy = p.y - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = p.x;
    drag.y = p.y;
    if (drag.moved < 6) return;
    cam.speed = -dx * 0.0042 * 60;
    cam.yaw -= dx * 0.0042;
    lean = clamp(lean + dy * 0.003, -0.34, 0.72);
  });
  const lift = (e) => {
    fingers.delete(e.pointerId);
    if (e.type === 'pointerup' && drag && drag.moved < 6) { const it = hit(drag.x, drag.y); if (it) on.pick(it.song); else on.empty(); }
    drag = null;
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => { mouse.in = false; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(clamp(e.deltaY, -120, 120) * 0.0011), 0.4, 1.7); }, { passive: false });
  // Ekran kartı sahneyi düşürürse sayfa galaksiyi yeniden kurar.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!asleep) { asleep = true; on.lost(); } });

  /* ---------- Her kare ---------- */
  let last = 0;
  let slow = 0;
  let seen = 0;
  function tick(now) {
    if (asleep) return;
    requestAnimationFrame(tick);
    const raw = (now - last) / 1000;
    last = now;
    if (document.hidden) return;
    const dt = clamp(raw, 0, 0.05);
    // Bilgisayar zorlanıyorsa çözünürlük düşer, hareket takılmaz.
    if (++seen > 40 && quality > 1) {
      slow = damp(slow, raw > 0.027 ? 1 : 0, 1.4, dt);
      if (slow > 0.8) { quality = Math.max(1, quality - 0.5); slow = 0; seen = 0; resize(); }
    }
    if (!calm) U.time.value += dt * (paused ? 0.25 : 1);
    if (start < 1 && !held) start = Math.min(1, start + dt / 2.6);
    const boom = easeOut(start);
    const away = 1 - easeBoth(start);
    if (!paused && !drag) spin += dt * (pick ? 0.012 : 0.042);
    if (!drag) { cam.yaw += cam.speed * dt; cam.speed = damp(cam.speed, 0, 3.2, dt); }
    const soft = calm ? 60 : 3.4;
    cam.dist = damp(cam.dist, aim.dist * zoom, soft, dt);
    cam.pitch = damp(cam.pitch, clamp(aim.pitch + lean, 0.08, 1.25), soft * 1.3, dt);
    cam.x = damp(cam.x, aim.x, soft, dt);
    cam.y = damp(cam.y, aim.y, soft, dt);
    U.tint.value.lerp(want.tint, 1 - Math.exp(-soft * dt));
    U.tint2.value.lerp(want.tint2, 1 - Math.exp(-soft * dt));
    U.focus.value = damp(U.focus.value, pick ? 1 : 0, soft, dt);
    U.energy.value = damp(U.energy.value, pick ? 0.62 : mode.best ? 0.5 : mode.kind === 'web' ? 0.7 : 1, soft, dt);
    bandWidth.value = damp(bandWidth.value, gap / GAP, soft, dt);
    for (let k = 0; k < RINGS; k++) { radius[k] = damp(radius[k], radiusTo[k], soft, dt); ringOn[k] = damp(ringOn[k], ringTo[k], soft, dt); }

    const yaw = cam.yaw - away * 2.1;
    const pitch = cam.pitch + away * 0.55;
    const dist = cam.dist * (1 + away * 3.4);
    look(camera, yaw, pitch, dist, cam.x, cam.y);
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    sun.quaternion.copy(camera.quaternion);
    sun.scale.setScalar((1 + Math.sin(U.time.value * 1.7) * 0.012) * (0.35 + 0.65 * boom));

    const over = mouse.in && !drag && start === 1 && !pick ? hit(mouse.x, mouse.y) : null;
    if (over !== hover) { hover = over; canvas.style.cursor = over ? 'pointer' : 'grab'; }
    items.forEach((it, i) => moveItem(it, i, dt, soft));
    for (const m of labels) {
      const { k, r } = m.userData;
      const mine = mode.kind === 'ring' && mode.k === k;
      m.rotation.y = yaw + (mine ? 0 : W > H ? 0.3 : 0);
      m.scale.setScalar((radius[k] + 0.98 * bandWidth.value) / r);
      m.material.uniforms.o.value = damp(m.material.uniforms.o.value, pick || mine || mode.best ? 0 : mode.kind === 'all' ? 0.82 : 0.16, 5, dt) * (start < 1 ? boom : 1);
    }
    drawWeb(dt);
    drawHero(dt);
    drawScores();
    if (hover) { v0.copy(hover.at).setY(hover.at.y + hover.s * 0.56).project(camera); on.hover(hover.song, ((v0.x + 1) / 2) * W, ((1 - v0.y) / 2) * H); } else on.hover(null);
    renderer.render(scene, camera);
  }

  function moveItem(it, i, dt, soft) {
    if (!it.ready) return;
    const k = it.ring;
    const inWeb = web.includes(it);
    const lit = mode.kind === 'all' || (mode.kind === 'ring' && mode.k === k) || (mode.kind === 'web' && inWeb);
    const chosen = pick === it;
    const grow = start < 1 ? easeOut(clamp((start * 2.6 - 0.25 - k * 0.11 - (i % 9) * 0.05) / 1.5, 0, 1)) : 1;
    it.angle = damp(it.angle, it.to, 2.6, dt);
    it.rad = damp(it.rad, radiusTo[k], soft, dt);
    it.side = damp(it.side, it.sideTo, soft, dt);
    it.fit = damp(it.fit, it.fitTo, soft, dt);
    it.halo = damp(it.halo, mode.kind === 'web' && inWeb ? 1 : it.haloTo, soft, dt);
    it.dim = damp(it.dim, pick ? (inWeb && !chosen ? 0.8 : 0.1) : lit ? 1 : 0.1, 5, dt);
    it.glow = damp(it.glow, hover === it ? 1 : inWeb && !pick ? (mode.best ? 0.85 : 0.55) : 0, 9, dt);
    it.lift = damp(it.lift, hover === it ? 0.22 : 0, 4, dt);
    it.web = damp(it.web, mode.kind === 'web' && inWeb && !pick ? 1 : 0, calm ? 60 : 3, dt);
    it.size = damp(it.size, hover === it ? 1.14 : mode.kind === 'ring' && !lit ? 0.8 : mode.kind === 'web' && !inWeb ? 0.5 : 1, 7, dt);
    // Takımyıldızın önüne düşen sönük gezegenler çekilir.
    const front = mode.kind === 'web' && !inWeb && it.at.distanceTo(camera.position) < aim.dist - 2;
    it.show = chosen ? 0 : damp(it.show, front ? 0 : 1, 6, dt);

    const a = it.angle + spin * (INNER / it.rad) ** 0.5 + (1 - grow) * 1.6;
    const r = (it.rad + it.side) * grow;
    const s = SIZE * (it.fit + (it.big - it.fit) * it.web) * it.size * (0.25 + 0.75 * grow);
    const room = Math.min(1, s / SIZE);
    it.at.set(Math.cos(a) * r, 0.3 * room + s / 2 + it.lift + Math.sin(U.time.value * 0.7 + it.bob) * 0.07 + (i % 2) * 0.16 * room, -Math.sin(a) * r);
    if (it.web > 0.001) {
      it.spot.lerp(it.spotTo, 1 - Math.exp(-soft * dt));
      it.big = damp(it.big, it.bigTo, soft, dt);
      it.at.lerp(v0.copy(it.spot).setY(it.spot.y + Math.sin(U.time.value * 0.6 + it.bob) * 0.1), it.web);
    }
    if (comet?.it === it) flyComet(it, dt);
    it.s = s;
    it.spin = damp(it.spin, hover === it ? 0 : Math.sin(U.time.value * 0.32 + it.bob) * 0.42, 5, dt);
    it.face.position.copy(it.at);
    it.face.quaternion.copy(camera.quaternion);
    it.face.scale.setScalar(s);
    const f = it.face.material.uniforms;
    f.sunDir.value.set(-it.at.x, 0.4 - it.at.y, -it.at.z).normalize().transformDirection(camera.matrixWorldInverse);
    if (it.web > 0.01) f.sunDir.value.lerp(v0.set(-0.2, 0.5, 0.85), it.web * 0.7).normalize();
    f.dim.value = it.dim;
    f.glow.value = it.glow;
    f.halo.value = 0.35 + 0.65 * it.halo;
    f.show.value = it.show * Math.min(1, grow * 1.6);
    f.turn.value = it.spin;
    it.pool.position.set(it.at.x, 0.015, it.at.z);
    it.pool.scale.setScalar(s * 3.4);
    it.pool.material.uniforms.o.value = (0.34 * room * it.halo + it.glow * 0.4) * it.dim * it.show * grow * (1 - it.web) * (comet?.it === it ? 0 : 1);
  }

  function drawWeb(dt) {
    webOn = damp(webOn, web.length > 1 && (mode.kind === 'web' || pick) ? 1 : 0, 3, dt);
    line.visible = webOn > 0.01;
    if (!line.visible) return;
    const p = line.geometry.attributes.position;
    const o = line.geometry.attributes.o;
    for (let i = 0; i < FAN; i++) {
      const a = web[i];
      const b = web[i + 1];
      const skip = !a?.ready || !b?.ready || a === pick || b === pick;
      const edge = skip ? 0 : Math.min(0.45, ((a.s + b.s) * 0.25 + 0.1) / a.at.distanceTo(b.at));
      for (let j = 0; j < LINE; j++) {
        const n = i * LINE + j;
        if (skip) { o.array[n] = 0; continue; }
        const t = j / (LINE - 1);
        v0.lerpVectors(a.at, b.at, edge + t * (1 - 2 * edge)).toArray(p.array, n * 3);
        const run = (U.time.value * 0.22 - (i + t) / (web.length - 1) + 9) % 1;
        o.array[n] = webOn * (0.62 + Math.exp(-run * run * 70) * 0.9) * (pick ? 0.35 : 1);
      }
    }
    p.needsUpdate = o.needsUpdate = true;
    line.material.uniforms.col.value.copy(U.tint.value).lerp(WHITE, 0.45);
  }

  /** En sevdiklerimin altındaki puanların ekrandaki yeri. */
  function drawScores() {
    const open = mode.best && !pick;
    if (!open && !scored) return;
    scored = open;
    on.scores(open ? web.map((it) => {
      v1.set(0, -0.54 * it.s, 0).applyQuaternion(camera.quaternion).add(it.at).project(camera);
      return { id: it.song.id, x: ((v1.x + 1) / 2) * W, y: ((1 - v1.y) / 2) * H, o: it.ready ? clamp((it.web - 0.75) / 0.2, 0, 1) : 0 };
    }) : []);
  }

  function drawHero(dt) {
    const fast = calm ? 40 : 1;
    flight = flightTo > flight ? Math.min(1, flight + (dt / 1.05) * fast) : Math.max(0, flight - (dt / 0.6) * fast);
    if (!flight && !flightTo) { if (hero.visible) { hero.visible = false; big = null; } return; }
    if (!big) return;
    hero.visible = true;
    const e = flightTo ? easeOut(flight) : easeBoth(flight);
    const to = heroSpot();
    camera.worldToLocal(v1.copy(big.at));
    hero.position.set(v1.x + (to.x - v1.x) * e, v1.y + (to.y - v1.y) * e + Math.sin(e * Math.PI) * 0.5, v1.z + (to.z - v1.z) * e);
    hero.scale.setScalar(big.s + (to.s - big.s) * e);
    const mx = mouse.in ? (mouse.x / W) * 2 - 1 : Math.sin(U.time.value * 0.5) * 0.35;
    const my = mouse.in ? (mouse.y / H) * 2 - 1 : Math.cos(U.time.value * 0.4) * 0.3;
    tilt.set(damp(tilt.x, mx * 0.3, 5, dt), damp(tilt.y, my * 0.2, 5, dt));
    front.uniforms.tilt.value.copy(tilt);
    hero.quaternion.setFromEuler(turnOf.set(tilt.y * e, (tilt.x + 0.16) * e, 0));
    const un = clamp((flight - 0.5) / 0.42, 0, 1);
    front.uniforms.open.value = un * un * (3 - 2 * un);
    front.uniforms.turn.value = big.spin * (1 - e) - (calm ? 0 : (1 - e) * TAU);
    aura.material.uniforms.o.value = e * e;
    out = damp(out, flightTo && flight > 0.86 ? 1 : 0, calm ? 60 : flightTo ? 4.2 : 12, dt);
    record.position.x = out * 0.47;
    if (!paused) record.material.uniforms.turn.value -= dt * 1.9;
  }

  /** Yeni şarkı uzaktan kuyruklu yıldız gibi gelip yörüngesine oturur. */
  function flyComet(it, dt) {
    comet.t = Math.min(1, comet.t + dt / 2);
    const e = easeBoth(comet.t);
    const end = it.at.clone();
    const mid = end.clone().multiplyScalar(1.6).setY(7);
    it.at.set(0, 0, 0).addScaledVector(comet.from, (1 - e) ** 2).addScaledVector(mid, 2 * e * (1 - e)).addScaledVector(end, e * e);
    it.dim = it.glow = it.show = 1;
    it.size = 1 + (1 - e) * 1.2;
    comet.path.unshift(it.at.clone());
    comet.path.length = Math.min(comet.path.length, 40);
    const p = tail.geometry.attributes.position;
    const o = tail.geometry.attributes.o;
    for (let i = 0; i < TAIL; i++) {
      const f = (i / TAIL) * (comet.path.length - 1);
      const a = comet.path[Math.floor(f)];
      const loose = (i / TAIL) * 0.55;
      v0.lerpVectors(a, comet.path[Math.ceil(f)] ?? a, f % 1);
      p.setXYZ(i, v0.x + Math.sin(i * 12.9) * loose, v0.y + Math.sin(i * 78.2) * loose, v0.z + Math.cos(i * 37.7) * loose);
      o.array[i] = (1 - i / TAIL) * 0.8 * Math.min(1, (1 - comet.t) * 5);
    }
    p.needsUpdate = o.needsUpdate = true;
    tail.visible = comet.t < 1;
    if (comet.t === 1) { comet = null; it.comet = false; on.landed(it.song); }
  }

  /* ---------- Renk: açık şarkının, ayın ya da sanatçının en canlı kapağı ---------- */
  function retone() {
    const pool = pick ? [pick] : mode.kind === 'ring' ? items.filter((i) => i.ring === mode.k) : mode.kind === 'web' ? web : [];
    const best = pool.filter((i) => i.colors).reduce((a, b) => (a && a.vivid >= b.vivid ? a : b), null);
    const [a, b] = mode.best && !pick ? GOLD : best?.colors ?? base;
    want.tint = color(a);
    want.tint2 = color(b);
    on.tone(a);
  }
  const find = (song) => items.find((i) => i.song.id === song.id) ?? null;

  function rings() {
    const focus = mode.kind === 'ring' ? mode.k : -1;
    let j = 0;
    for (let k = 0; k < RINGS; k++) {
      if (k >= count) { radiusTo[k] = orbit(k); ringTo[k] = !count && k < 3 ? 0.4 : 0; continue; }
      radiusTo[k] = focus < 0 ? orbit(k) : k === focus ? 5.7 + (items.filter((i) => i.ring === k).length > 24 ? 0.9 : 0) : 10.9 + j++ * Math.min(2.3, 13 / count);
      ringTo[k] = focus >= 0 && k !== focus ? 0.3 : 1;
    }
  }
  /** Büyük görünen gezegenlere daha keskin kapak. */
  function sharpen() {
    const list = mode.kind === 'web' ? web : mode.kind === 'ring' ? items.filter((i) => i.ring === mode.k) : [];
    if (list.length <= 30) for (const it of list) dress(it, 'large');
  }

  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  dye();
  resize();
  cam.dist = aim.dist;
  canvas.style.cursor = 'grab';
  const run = () => { last = performance.now(); seen = 0; requestAnimationFrame(tick); };
  run();

  return {
    /** list: [{ song, ring, ringed }] eskiden yeniye değil, istenen sırada; names: yörünge adları. arriving: kuyruklu yıldızla gelecek şarkının numarası. */
    set(list, names, arriving) {
      const old = new Map(items.map((i) => [i.song.id, i]));
      count = names.length;
      gap = count <= 6 ? GAP : (12.75 + (count - 6) * 0.75) / (count - 1);
      level = list.length <= 24 ? 'large' : list.length <= 80 ? 'normal' : 'small';
      if (mode.kind === 'ring' && mode.k >= count) mode = { kind: 'all' };
      items = list.map(({ song, ring, ringed }) => {
        const it = old.get(song.id) ?? Object.assign(createItem(song), { fresh: true });
        const changed = it.song.cover !== song.cover || it.song.title !== song.title;
        old.delete(song.id);
        Object.assign(it, { song, ring });
        it.face.material.uniforms.ringed.value = ringed ? 1 : 0;
        if (changed) Object.assign(it, { asked: '', sharp: '' });
        return it;
      });
      for (const it of old.values()) { if (pick === it || big === it) { pick = big = null; flight = flightTo = 0; hero.visible = false; } if (hover === it) hover = null; if (comet?.it === it) { comet = null; tail.visible = false; } drop(it); }
      web = web.filter((it) => items.includes(it));
      rings();
      arrange();
      if (labels.map((m) => m.userData.text).join() !== names.join()) {
        for (const m of labels) { scene.remove(m); m.geometry.dispose(); m.material.uniforms.map.value.dispose(); m.material.dispose(); }
        labels = names.map((text, k) => label(k, text));
      }
      frame();
      const it = arriving && items.find((i) => i.song.id === arriving);
      if (it && !it.ready) it.comet = true;
      const first = items.map((i) => dress(i, i === it ? 'normal' : level));
      if (it?.comet) {
        it.wait.then(() => {
          if (calm) { it.comet = false; on.landed(it.song); return; }
          comet = { it, t: 0, path: [], from: new THREE.Vector3(34, 20, -30).applyAxisAngle(new THREE.Vector3(0, 1, 0), cam.yaw) };
        });
      }
      if (held) { const go = () => { held = false; }; Promise.all(first).then(go); setTimeout(go, 1500); }
    },
    /** view: { kind: 'all' } | { kind: 'ring', k } | { kind: 'web', list, best }. best: liste yüksek puandan düşüğe gelir ve altın renkli çizilir. */
    show(view) {
      mode = view;
      web = view.kind === 'web' ? view.list.slice(-FAN).map(find).filter(Boolean) : pick ? web : [];
      zoom = 1;
      lean = 0;
      frame();
      if (view.kind === 'web') spread();
      rings();
      arrange();
      sharpen();
      retone();
    },
    open(song) {
      const it = find(song);
      if (!it) return;
      if (big && big !== it) { big.show = 0; flight = 0; out = 0; }
      pick = big = it;
      flightTo = 1;
      hover = null;
      if (mode.kind !== 'web') web = items.filter((i) => i.song.creator && i.song.creator === song.creator).slice(0, FAN);
      if (it.canvas) wear(it.canvas);
      dress(it, 'large').then(() => { if (big === it && it.canvas) { wear(it.canvas); retone(); } });
      retone();
      frame();
    },
    close() {
      if (!pick) return;
      pick = null;
      flightTo = 0;
      retone();
      frame();
      // Şarkı açıkken bakış yana kayar; takımyıldız asıl bakışa göre yeniden dizilir.
      if (mode.kind === 'web') spread(); else web = [];
    },
    turn(d) { cam.speed = d * 1.5; },
    get paused() { return paused; },
    pause(p) { paused = p; },
    skip() { held = false; start = 1; },
    /** Başka sayfaya geçince çizim durur, dönünce kaldığı yerden sürer. */
    sleep() { asleep = true; },
    wake() { if (asleep) { asleep = false; run(); } },
    dispose() {
      asleep = true;
      watch.disconnect();
      clearTimeout(dyeing);
      items.forEach(drop);
      cloud.dispose();
      bigMap?.dispose();
      renderer.dispose();
    },
    /** Yalnızca denemeler için: gezegenin ekrandaki yeri. */
    where(song) { const it = find(song); v0.copy(it.at).project(camera); return { x: ((v0.x + 1) / 2) * W, y: ((1 - v0.y) / 2) * H, s: it.s, ready: !!it.ready }; },
  };
}
