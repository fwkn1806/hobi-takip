// Gezegenlerin yüzü: şarkının YouTube kapağı kareye kırpılır ve ana renkleri bulunur. Kapağı olmayan şarkıya bir yüz çizilir.
import { videoOf } from './music-model.js';

// YouTube'un hazır boyları. Büyük olan her videoda bulunmaz, o zaman sıradaki denenir.
const FILES = { small: ['mqdefault'], normal: ['sddefault', 'hqdefault'], large: ['maxresdefault', 'sddefault', 'hqdefault'] };

const load = (src) => new Promise((ok, no) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  // Olmayan boyun yerine YouTube 120 piksellik gri bir görsel verir.
  img.onload = () => (img.naturalWidth > 200 ? ok(img) : no(new Error('kapak yok')));
  img.onerror = () => no(new Error('kapak yüklenemedi'));
  img.src = src;
});

/** Ortadaki kare. Albüm kapağı 16:9 karenin ortasında durur; bazı boylarda üstte ve altta siyah şerit vardır. */
function square(img, max) {
  const side = Math.min((img.naturalWidth * 9) / 16, img.naturalHeight);
  const n = Math.min(max, Math.round(side));
  const canvas = Object.assign(document.createElement('canvas'), { width: n, height: n });
  const x = canvas.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, n, n);
  return canvas;
}

const hex = (h, s, v) => {
  const f = (n) => { const k = (n + (((h % 1) + 1) % 1) * 6) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); };
  return `#${f(5)}${f(3)}${f(1)}`;
};
function hsv(r, g, b) {
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((h / 6) + 1) % 1, v ? d / v : 0, v];
}

/** Kapağın en canlı iki rengi, parlak hâlleriyle. vivid: kapağın ne kadar renkli olduğu. Siyah-beyaz kapak soluk mavi ışık alır. */
function tone(canvas) {
  const n = 48;
  const x = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true });
  x.drawImage(canvas, 0, 0, n, n);
  const data = x.getImageData(0, 0, n, n).data;
  const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
  let vivid = 0;
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const [h, s, v] = hsv(...rgb);
    const w = s ** 1.6 * v ** 1.1;
    const bin = bins[Math.floor(h * 24) % 24];
    vivid += w / (n * n);
    bin[3] += w;
    rgb.forEach((c, k) => { bin[k] += c * w; });
  }
  if (vivid < 0.035) return { colors: ['#b9c9e6', '#8f7f9e'], vivid };
  const smooth = bins.map((b, i) => b[3] + 0.6 * (bins[(i + 23) % 24][3] + bins[(i + 1) % 24][3]));
  const best = (list) => list.reduce((a, b) => (smooth[b] > smooth[a] ? b : a));
  const all = bins.map((_, i) => i).filter((i) => bins[i][3] > 0);
  const main = best(all);
  const colorOf = (i, v) => { const [r, g, b, w] = bins[i]; const [h, s] = hsv(r / w, g / w, b / w); return { h, hex: hex(h, Math.min(0.82, Math.max(0.42, s)), v) }; };
  const first = colorOf(main, 0.98);
  const far = all.filter((i) => Math.min(Math.abs(i - main), 24 - Math.abs(i - main)) >= 3);
  const other = far.length ? best(far) : null;
  return { colors: [first.hex, other !== null && smooth[other] > 0.07 * smooth[main] ? colorOf(other, 0.8).hex : hex(first.h + 0.09, 0.6, 0.72)], vivid };
}

/** Kapaksız şarkı: iki renkli bulut kuşakları ve üstünde adı. Aynı şarkı hep aynı yüzü alır. */
function drawn(song) {
  let seed = 7;
  for (const c of song.id + song.title) seed = (seed * 31 + c.codePointAt(0)) >>> 0;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const h = random();
  const n = 480;
  const canvas = Object.assign(document.createElement('canvas'), { width: n, height: n });
  const x = canvas.getContext('2d');
  x.fillStyle = hex(h, 0.72, 0.62);
  x.fillRect(0, 0, n, n);
  for (let y = 0; y < n;) {
    const tall = 14 + random() * 62;
    const [a, b, c] = [random() * 14, random() * 14, random() * 7];
    x.fillStyle = hex(h + (random() - 0.5) * 0.16, 0.45 + random() * 0.4, 0.38 + random() * 0.55);
    x.globalAlpha = 0.75;
    x.beginPath();
    x.moveTo(0, y);
    for (let i = 0; i <= n; i += 12) x.lineTo(i, y + Math.sin(i / 70 + c) * a);
    for (let i = n; i >= 0; i -= 12) x.lineTo(i, y + tall + Math.sin(i / 55 + c * 2) * b);
    x.fill();
    y += tall * 0.8;
  }
  x.globalAlpha = 1;
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const font = (size) => { x.font = `900 ${size}px 'Sofia Sans Extra Condensed Variable', 'Arial Narrow', sans-serif`; };
  const wrap = (size) => {
    font(size);
    const lines = [''];
    for (const word of song.title.split(/\s+/)) {
      const next = `${lines.at(-1)} ${word}`.trim();
      if (x.measureText(next).width > n * 0.72 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
    }
    return lines;
  };
  let size = 132;
  let lines = wrap(size);
  while (size > 34 && (lines.length * size > n * 0.66 || lines.some((l) => x.measureText(l).width > n * 0.76))) lines = wrap(size -= 7);
  lines = lines.slice(0, Math.floor((n * 0.8) / size));
  x.shadowColor = 'rgb(0 0 0 / .55)';
  x.shadowBlur = 22;
  lines.forEach((l, i) => x.fillText(l, n / 2, n / 2 + (i - (lines.length - 1) / 2) * size * 0.9));
  return { canvas, ...tone(canvas) };
}

/** size: small | normal | large. Dönen: { canvas, colors, vivid, drawn }. Kapak bulunamazsa çizilen yüz döner, hata vermez. */
export async function coverOf(song, size) {
  const video = videoOf(song);
  for (const file of video ? FILES[size] : []) {
    try {
      const canvas = square(await load(`https://i.ytimg.com/vi/${video}/${file}.jpg`), 720);
      return { canvas, ...tone(canvas), drawn: false };
    } catch { /* sıradaki boy */ }
  }
  return { ...drawn(song), drawn: true };
}

