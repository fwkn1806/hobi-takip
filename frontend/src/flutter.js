// Rüzgârda dalgalanan kumaş: resim ince dikey dilimlere bölünür, dilimler bağlı uçtan uzaklaştıkça daha çok salınır.

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
// Bütün kumaşlar aynı karede çizilir; telefonda pili yormamak için daha seyrek.
const BEAT = matchMedia('(pointer: coarse)').matches ? 50 : 33;

/**
 * pin: kumaşın bağlı olduğu uç ('left' | 'right'). reach: serbest ucun salınımı, resim yüksekliğinin payı.
 * hold: bağlı uçta hiç oynamayan pay. Tuval, resmin iki katı yüksekliktedir; resim ortasında durur.
 */
export function flutter(src, { pin, reach = .16, hold = .06, beat = 2.6 }) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');
  const image = new Image();
  const cloth = document.createElement('canvas'); // Resmin ekrandaki boya küçültülmüş hâli
  cloth.width = 0;
  let frame = 0;
  let last = 0;
  let going = false;
  let ready = false;

  const draw = (time) => {
    const { width: w, height: h } = cloth;
    const wide = devicePixelRatio > 1.5 ? 2 : 1; // Kalın dilim kenarları tırtıklar
    pen.clearRect(0, 0, w, h * 2);
    for (let x = 0; x < w; x += wide) {
      const far = Math.max(0, ((pin === 'left' ? x : w - x) / w - hold) / (1 - hold));
      const wave = Math.sin(TAU * (far * 1.15 - time / beat)) + .38 * Math.sin(TAU * (far * 2.3 - time / (beat * .57)) + 1);
      pen.drawImage(cloth, x, 0, wide, h, x, h / 2 + wave * reach * h * far ** 1.25, wide, h);
    }
  };
  /** Kumaşı göründüğü boyda hazırlar; gerekenden büyük çizmek telefonu yorar. */
  const fit = () => {
    if (!ready) return;
    const shown = canvas.clientWidth * Math.min(devicePixelRatio, 2) || image.naturalWidth;
    const width = Math.min(image.naturalWidth, Math.ceil(shown / 24) * 24);
    if (width === cloth.width) return;
    cloth.width = width;
    cloth.height = Math.round(width * image.naturalHeight / image.naturalWidth);
    const brush = cloth.getContext('2d');
    brush.imageSmoothingQuality = 'high';
    brush.drawImage(image, 0, 0, cloth.width, cloth.height);
    canvas.width = cloth.width;
    canvas.height = cloth.height * 2;
    draw(.35 * beat);
  };
  const step = (now) => {
    frame = going && canvas.isConnected && !calm.matches ? requestAnimationFrame(step) : 0;
    const turn = Math.floor(now / BEAT);
    if (turn === last || document.hidden) return;
    last = turn;
    draw(now / 1000);
  };
  const start = () => {
    going = true;
    fit();
    if (!cloth.width || frame) return;
    if (calm.matches) draw(.35 * beat); else frame = requestAnimationFrame(step);
  };
  // Küçültme bir kez yapılır; resim çözülmeden yapılırsa kumaş boş kalır.
  image.src = src;
  image.decode().then(() => { ready = true; fit(); if (going) start(); }, () => { /* Resim gelmediyse karakter atkısız durur. */ });
  addEventListener('resize', () => { if (going) fit(); });
  calm.addEventListener('change', () => { if (going) start(); });
  return { el: canvas, start, stop() { going = false; } };
}
