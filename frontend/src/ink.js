// Mürekkep resimleri: dağ, bambu, erik dalı, kılıç ve kılıç ustası.
// Hepsi sayılardan üretilir; bu dosyaya kullanıcı verisi girmez.

export function hash(text) {
  let n = 7;
  for (const c of text) n = (n * 33 + c.codePointAt(0)) >>> 0;
  return n;
}

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => n.toFixed(1);

/** Sivri tepeli bir dağ sırası. peaks: [merkez, yükseklik, genişlik]. */
export function ridge(seed, w, h, base, peaks) {
  const r = random(seed);
  const step = w / 150;
  const bumps = Array.from({ length: 4 }, (_, o) => ({ n: Array.from({ length: 220 }, r), size: 26 / 2.1 ** o, gain: 0.6 ** o }));
  const noise = (i) => bumps.reduce((s, b) => {
    const p = i / b.size;
    const k = Math.floor(p);
    const t = (p - k) ** 2 * (3 - 2 * (p - k));
    return s + (b.n[k % 220] * (1 - t) + b.n[(k + 1) % 220] * t - 0.5) * b.gain;
  }, 0);
  let d = `M0 ${h}`;
  for (let i = 0; i <= 150; i++) {
    const x = i * step;
    let up = 0;
    for (const [cx, tall, wide] of peaks) {
      const t = Math.abs(x - cx) / wide;
      if (t < 1) up = Math.max(up, tall * (1 - t ** 1.35) ** 1.25);
    }
    d += `L${f(x)} ${f(base - up - noise(i) * (h * 0.03 + up * 0.3))}`;
  }
  return `${d}L${w} ${h}Z`;
}

/** Dağ sırasının x noktasındaki yüksekliği; usta tam tepeye bassın diye. */
function crest(path, x) {
  let best = [Infinity, 0];
  for (const [, px, py] of path.matchAll(/L([\d.-]+) ([\d.-]+)/g)) {
    const gap = Math.abs(px - x);
    if (gap < best[0]) best = [gap, Number(py)];
  }
  return best[1];
}

let ids = 0;
/** Tepesi koyu, eteği sise karışan bir katman. */
function layer(d, top, bottom, color, mist, end = 1) {
  const id = `ink${ids++}`;
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${bottom}"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${mist}" stop-opacity="${end}"/></linearGradient><path d="${d}" fill="url(#${id})"/>`;
}

/** Ayak ucu (0,0) noktasında duran, yaklaşık 130 birim boyunda, hasır şapkalı kılıç ustası. */
export function master(ink, sash) {
  return `<g fill="${ink}">
    <path class="sash" d="M6-63C20-70 30-58 44-64S66-72 78-66C68-60 60-54 48-54S24-50 7-56Z" fill="${sash}"/>
    <path class="hair" d="M3-104C16-106 26-98 38-101C33-94 22-90 6-92Z"/>
    <path d="M-28-105C-14-113-6-126 0-129C6-126 14-113 28-105C10-99-10-99-28-105Z"/>
    <ellipse cy="-99" rx="6.5" ry="8"/>
    <path d="M-5-94C-13-92-18-86-17-76L-11-60C-14-42-20-20-19 0L-9-3L-2 0L7-3C18-2 30-9 45-12C33-24 19-42 11-60L16-77C16-87 12-92 5-94Z"/>
    <path d="M-13-89C-24-80-29-68-28-55L-19-53C-18-62-12-70-6-76Z"/>
    <path d="M-28-58L-19-52L-21-49L-30-55Z"/><path d="M-20-54L-12-69L-9.500-67.500L-18-52Z"/>
    <path d="M-27.500-54L-23-51L-60 5Z"/>
  </g>`;
}

/** Çiçekli erik dalı; verilen noktadan verilen yöne büyür. */
export function plum(seed, x, y, angle, size, { bark, petal, heart }) {
  const r = random(seed);
  const wood = [];
  const flowers = [];
  const grow = (px, py, a, len, thick) => {
    let cx = px; let cy = py; let ang = a;
    const parts = 5;
    for (let i = 0; i < parts; i++) {
      ang += (r() - 0.5) * 0.75;
      const nx = cx + Math.cos(ang) * (len / parts);
      const ny = cy + Math.sin(ang) * (len / parts);
      const t = thick * (1 - i / (parts + 2));
      wood.push(`<path d="M${f(cx)} ${f(cy)}L${f(nx)} ${f(ny)}" stroke-width="${f(Math.max(t, 0.9))}"/>`);
      cx = nx; cy = ny;
      if (thick > size * 0.012 && i > 0 && r() < 0.8) grow(cx, cy, ang + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), len * (0.35 + r() * 0.22), t * 0.5);
      if (thick <= size * 0.03 && r() < 0.62) flowers.push([cx + (r() - 0.5) * 6, cy + (r() - 0.5) * 6, size * (0.022 + r() * 0.016)]);
    }
  };
  grow(x, y, angle, size, size * 0.04);
  const bloom = flowers.map(([bx, by, s]) => {
    const turn = r() * 6;
    const petals = Array.from({ length: 5 }, (_, i) => `<circle cx="${f(bx + Math.cos(turn + i * 1.257) * s * 0.8)}" cy="${f(by + Math.sin(turn + i * 1.257) * s * 0.8)}" r="${f(s * 0.68)}"/>`).join('');
    return `${petals}<circle cx="${f(bx)}" cy="${f(by)}" r="${f(s * 0.32)}" fill="${heart}"/>`;
  }).join('');
  return `<g stroke="${bark}" stroke-linecap="round" fill="none">${wood.join('')}</g><g fill="${petal}">${bloom}</g>`;
}

function bamboo(seed, w, h, ink) {
  const r = random(seed);
  let out = '';
  for (const [x, thick, shade] of [[w * 0.86, 9, 0.28], [w * 0.62, 13, 0.55], [w * 0.77, 17, 0.9]]) {
    const lean = (r() - 0.5) * 26;
    let y = h + 10;
    const at = (py) => x + lean * (1 - py / h);
    out += `<g opacity="${shade}" fill="${ink}">`;
    while (y > -20) {
      const len = 44 + r() * 26;
      const [a, b] = [at(y), at(y - len)];
      out += `<path d="M${f(a - thick / 2)} ${f(y)}Q${f(a - thick * 0.38)} ${f(y - len / 2)} ${f(b - thick / 2)} ${f(y - len + 3)}H${f(b + thick / 2)}Q${f(a + thick * 0.38)} ${f(y - len / 2)} ${f(a + thick / 2)} ${f(y)}Z"/>`;
      y -= len;
      if (y < h * 0.72 && r() < 0.75) {
        const side = r() < 0.6 ? -1 : 1;
        for (let k = 0; k < 4; k++) {
          const turn = side < 0 ? 180 - 34 + k * 24 - r() * 12 : -10 + k * 24 + r() * 12;
          const s = 0.8 + r() * 0.6;
          out += `<path transform="translate(${f(b)} ${f(y)}) rotate(${f(turn)}) scale(${f(s)})" d="M0 0Q16-8 52 3Q18 9 0 0Z"/>`;
        }
      }
    }
    out += '</g>';
  }
  return out;
}

const INK = '#1b1d24';
const RED = '#b3262a';
const art = (w, h, body, align = 'xMidYMax') => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="${align} slice" aria-hidden="true">${body}</svg>`;
const mist = (d, top, bottom, a) => `<g opacity="${a}">${layer(d, top, bottom, INK, INK, 0)}</g>`;

/** Dikey parşömen resmi; seri adına göre beş konudan biri. */
export function scrollArt(name, theme = hash(name) % 5) {
  const seed = hash(name);
  const [w, h] = [260, 380];
  const r = random(seed);
  const flip = theme === 0 && r() < 0.5 ? `transform="translate(${w} 0) scale(-1 1)"` : '';
  const far = mist(ridge(seed, w, h, 300, [[50 + r() * 40, 120, 60], [190, 160 + r() * 30, 70]]), 130, 320, 0.3);
  const near = mist(ridge(seed + 1, w, h, 350, [[215, 130, 80], [20, 60 + r() * 40, 70]]), 210, 390, 0.75);
  const peak = ridge(seed + 2, w, h, 356, [[176, 128, 60]]);
  const themes = [
    () => `<circle cx="78" cy="118" r="30" fill="${RED}"/>${far}${near}`,
    () => bamboo(seed, w, h, INK),
    () => `${far}${plum(seed, w + 6, 112 + r() * 20, 3, 250, { bark: INK, petal: '#c8434a', heart: '#f0d9a8' })}`,
    () => `<circle cx="168" cy="130" r="62" fill="none" stroke="${INK}" stroke-width="7" opacity=".2"/>${far}${mist(peak, 220, 390, 0.95)}<g transform="translate(176 ${f(crest(peak, 176) + 3)}) scale(.62)">${master(INK, RED)}</g>`,
    () => `${far}${mist(ridge(seed + 3, w, h, 352, [[140, 26, 150]]), 320, 390, 0.85)}<g transform="translate(184 276) rotate(7) scale(.8)"><path d="M-4.500 0L-5.500-168L0-180V0Z" fill="#6d7078"/><path d="M4.500 0L5.500-168L0-180V0Z" fill="${INK}" transform="translate(0 0)"/><g transform="translate(0 -172)"><path d="M-22-4Q0 6 22-4L19 5Q0 13-19 5Z" fill="${INK}"/><rect x="-3.500" y="-46" width="7" height="44" fill="${INK}"/><circle cy="-50" r="6.500" fill="${INK}"/><path d="M0-52C12-44 20-26 15-2L24 26L14 22L9 30L8 2C10-18 6-36 0-46Z" fill="${RED}"/></g></g>`,
  ];
  return art(w, h, `<g ${flip}>${themes[theme]()}</g>`);
}

/** Yatay el parşömeni: ana serinin geniş manzarası. Kapağın arkasında kalacaksa usta ve güneş çizilmez. */
export function handscrollArt(name, figure = true) {
  const seed = hash(name);
  const [w, h] = [1200, 380];
  const peak = ridge(seed + 2, w, h, 390, [[950, 182, 105], [1200, 80, 120], [560, 34, 160]]);
  return art(w, h, `${figure ? `<circle cx="905" cy="128" r="58" fill="${RED}"/>` : ''}
    ${mist(ridge(seed, w, h, 300, [[560, 120, 110], [720, 190, 120], [1080, 210, 130], [330, 60, 130]]), 90, 320, 0.26)}
    ${mist(ridge(seed + 1, w, h, 340, [[640, 110, 120], [1160, 190, 110], [800, 80, 90]]), 150, 360, 0.5)}
    ${mist(peak, 215, 400, 0.95)}
    ${figure ? `<g transform="translate(950 ${f(crest(peak, 950) + 5)}) scale(.98)">${master(INK, RED)}</g>` : ''}`, 'xMaxYMax');
}

const NIGHT = { bark: '#070b16', petal: '#c93a44', heart: '#f3d9a4' };

/** Sayfanın üstündeki gece manzarası. */
export function nightScene() {
  const [w, h] = [1600, 760];
  const peak = ridge(42, w, h, 780, [[1140, 330, 150], [1330, 150, 120], [60, 130, 170], [820, 60, 170]]);
  return art(w, h, `
    <radialGradient id="halo"><stop offset=".44" stop-color="#b9cbff" stop-opacity=".42"/><stop offset="1" stop-color="#b9cbff" stop-opacity="0"/></radialGradient>
    <circle cx="1140" cy="300" r="400" fill="url(#halo)"/><circle cx="1140" cy="300" r="178" fill="#f3e7c9"/>
    <g fill="#d9caa4" opacity=".5"><circle cx="1090" cy="250" r="34"/><circle cx="1196" cy="222" r="20"/><circle cx="1206" cy="350" r="42"/><circle cx="1070" cy="352" r="16"/></g>
    ${layer(ridge(11, w, h, 560, [[180, 230, 150], [420, 170, 130], [700, 260, 150], [930, 150, 110], [1400, 280, 170]]), 290, 600, '#50689d', '#8398c0')}
    ${layer(ridge(23, w, h, 630, [[60, 260, 150], [330, 190, 120], [560, 230, 130], [860, 170, 120], [1290, 160, 100], [1560, 300, 160]]), 360, 700, '#25365f', '#5a719f')}
    ${layer(ridge(37, w, h, 700, [[240, 170, 130], [480, 110, 110], [720, 190, 130], [980, 120, 90], [1460, 230, 140]]), 480, 760, '#15213f', '#2c3f6b')}
    ${layer(peak, 440, 760, '#0a1020', '#0e1626')}
    <g transform="translate(1140 ${f(crest(peak, 1140) + 6)}) scale(1.12)">${master('#0a1020', '#c93a44')}</g>
    ${plum(19, 1625, 40, 2.62, 460, NIGHT)}`);
}

/** Giriş sayfasındaki manga kapısının arka planı: ay ve sisli dağlar. */
export function doorScene() {
  const [w, h] = [480, 620];
  const moon = '<svg class="moon" viewBox="0 0 328 328"><circle cx="164" cy="164" r="164" fill="#f3e7c9"/><g fill="#d9caa4" opacity=".45"><circle cx="84" cy="112" r="26"/><circle cx="254" cy="92" r="16"/><circle cx="262" cy="220" r="34"/></g></svg>';
  return moon + art(w, h, `${layer(ridge(5, w, h, 520, [[50, 230, 90], [390, 200, 90], [250, 90, 120]]), 300, 590, '#50689d', '#8398c0')}
    ${layer(ridge(8, w, h, 580, [[450, 210, 90], [130, 130, 80], [10, 150, 60]]), 380, 640, '#182443', '#34487a')}`);
}
