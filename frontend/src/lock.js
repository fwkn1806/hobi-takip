// Steam kitaplığı herkese açık bir dosyada, ama şifreli durur. Kilidi yalnızca hesabının kodu açar.
// Toplayıcı (backend/games) dosyayı seal ile kapatır, site open ile açar.
const enc = new TextEncoder();
const toText = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function keyOf(code) {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(`hobi-takip:${code.trim()}`));
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(value, code) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(code), enc.encode(JSON.stringify(value)));
  return { iv: toText(iv), data: toText(new Uint8Array(data)) };
}

/** Kod uymuyorsa ya da dosya bozuksa null döner. */
export async function open(box, code) {
  try {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(box.iv) }, await keyOf(code), toBytes(box.data));
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
}
