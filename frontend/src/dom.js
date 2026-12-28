const SVG = new Set(['svg', 'g', 'path', 'rect', 'line', 'text']);

/** Küçük DOM yardımcısı. Metinler hep düğüm olarak eklenir, HTML olarak yorumlanmaz. */
export function h(tag, props = {}, ...children) {
  const el = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

/**
 * Pencereyi açar. Kapanınca tarayıcı odağı eski yerine verir ve orada bir çerçeve bırakır;
 * pencere fareyle ya da dokunarak açıldıysa bu çerçeve istenmez. Klavyeyle gezende odak yerinde kalır.
 */
export function showDialog(dialog) {
  const byKeyboard = document.activeElement?.matches(':focus-visible');
  dialog.addEventListener('close', () => { if (!byKeyboard) document.activeElement?.blur(); });
  dialog.showModal();
}
