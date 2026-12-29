// Giriş sayfasındaki manga kapısının resimleri: ay, dağlar ve kılıç ustası. Dağlar sayılardan üretilir.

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
function ridge(seed, w, h, base, peaks) {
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

const art = (w, h, body, align = 'xMidYMax') => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="${align} slice" aria-hidden="true">${body}</svg>`;

/** Giriş sayfasındaki manga kapısının arka planı: ay ve sisli dağlar. */
export function doorScene() {
  const [w, h] = [480, 620];
  const moon = '<svg class="moon" viewBox="0 0 328 328"><circle cx="164" cy="164" r="164" fill="#f3e7c9"/><g fill="#d9caa4" opacity=".45"><circle cx="84" cy="112" r="26"/><circle cx="254" cy="92" r="16"/><circle cx="262" cy="220" r="34"/></g></svg>';
  return moon + art(w, h, `${layer(ridge(5, w, h, 520, [[50, 230, 90], [390, 200, 90], [250, 90, 120]]), 300, 590, '#50689d', '#8398c0')}
    ${layer(ridge(8, w, h, 580, [[450, 210, 90], [130, 130, 80], [10, 150, 60]]), 380, 640, '#182443', '#34487a')}`);
}
