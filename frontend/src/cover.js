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

/**
 * Çerçeveli kapak. Çerçevenin oranı 2:3'tür; ondan çok farklı orandaki kapak kırpılmaz,
 * kendi oranında durur ve arkasını bulanık hâli doldurur.
 */
export function framedCover(url, width, props = {}) {
  const frame = h('span', { class: 'cover-frame' }, coverImg(url, width, { ...props, onload: (e) => {
    const { naturalWidth: w, naturalHeight: tall, currentSrc } = e.target;
    if (w / tall > 0.55 && w / tall < 0.8) return;
    frame.classList.add('odd');
    frame.style.setProperty('--art', `url("${currentSrc}")`);
  } }));
  return frame;
}

/** Rafta duran kapak: kırpılmaz, gerçek oranında durur ve rafa altından oturur. */
export const standingCover = (url, width) => coverImg(url, width, { class: 'standing', draggable: 'false' });

/** Ekranda `width` piksel genişlikte duracak kapak. Büyük boy açılmazsa kayıttaki adrese döner. */
export function coverImg(url, width, props = {}) {
  const img = h('img', { alt: '', loading: 'lazy', ...props });
  img.addEventListener('error', () => { if (img.src !== url) img.src = url; }, { once: true });
  img.src = coverUrl(url, width * (globalThis.devicePixelRatio || 1));
  return img;
}
