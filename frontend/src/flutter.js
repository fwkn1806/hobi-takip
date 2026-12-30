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
  const cloth = new Image();
  let frame = 0;
  let last = 0;

  const draw = (time) => {
    const { width: w, height: h } = cloth;
    const wide = w > 400 ? 3 : 2;
    pen.clearRect(0, 0, w, h * 2);
    for (let x = 0; x < w; x += wide) {
      const far = Math.max(0, ((pin === 'left' ? x : w - x) / w - hold) / (1 - hold));
      const wave = Math.sin(TAU * (far * 1.15 - time / beat)) + .38 * Math.sin(TAU * (far * 2.3 - time / (beat * .57)) + 1);
      pen.drawImage(cloth, x, 0, wide, h, x, h / 2 + wave * reach * h * far ** 1.25, wide, h);
    }
  };
  const step = (now) => {
    frame = canvas.isConnected && !calm.matches ? requestAnimationFrame(step) : 0;
    const turn = Math.floor(now / BEAT);
    if (turn === last || document.hidden) return;
    last = turn;
    draw(now / 1000);
  };
  const start = () => {
    if (!cloth.width || frame) return;
    if (calm.matches) draw(.35 * beat); else frame = requestAnimationFrame(step);
  };
  cloth.onload = () => { canvas.width = cloth.width; canvas.height = cloth.height * 2; start(); };
  cloth.src = src;
  calm.addEventListener('change', start);
  return { el: canvas, start };
}
