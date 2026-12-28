// Kapak resimleri: kayıtta küçük boyun adresi durur, ekranda kaplayacağı yere yeten boy yüklenir.
import { h } from './dom.js';

const WIDTHS = [240, 480, 720, 1280]; // Kataloğun sunduğu genişlikler; özgün resimden büyüğünü üretmez.
const SMALL = /^https:\/\/cdn\.mangabaka\.dev\/imgproxy\/plain\/x\d+@\d\/([\w=+-]+)$/;

/** Kapağın en az `pixels` genişliğindeki hâli. Tanınmayan adres olduğu gibi döner. */
export function coverUrl(url, pixels) {
  const key = SMALL.exec(url)?.[1];
  if (!key) return url;
  return `https://cdn.mangabaka.org/plain/w${WIDTHS.find((w) => w >= pixels * 0.95) ?? WIDTHS.at(-1)}/${key}.webp`;
}

/** Ekranda `width` piksel genişlikte duracak kapak. Büyük boy açılmazsa kayıttaki adrese döner. */
export function coverImg(url, width, props = {}) {
  const img = h('img', { alt: '', loading: 'lazy', ...props });
  img.addEventListener('error', () => { if (img.src !== url) img.src = url; }, { once: true });
  img.src = coverUrl(url, width * (globalThis.devicePixelRatio || 1));
  return img;
}
