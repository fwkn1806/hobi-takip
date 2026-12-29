// Anahtarlı istekler. Adreste anahtar bulunabildiği için hata iletilerine adres yazılmaz.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Refused extends Error {
  constructor(status, reason = '') { super(`HTTP ${status}${reason && ` ${reason}`}`); this.status = status; this.reason = reason; }
}

/** Google hatanın nedenini kısa bir kodla yazar (ör. accessNotConfigured); yazmayan sunucuda boş kalır. */
async function reasonOf(res) {
  try {
    const { error } = await res.json();
    const code = error.details?.find((d) => d.reason)?.reason ?? error.errors?.[0]?.reason ?? '';
    return /^\w{1,60}$/.test(code) ? code : '';
  } catch {
    return '';
  }
}

/** JSON (ya da read 'text' ise düz yazı) ister. Geçici hatalarda üç kez dener; 401 ve 403 anahtarın kabul edilmediğini gösterir, zorlanmaz. */
export async function ask(url, init = {}, read = 'json') {
  for (let attempt = 1; ; attempt++) {
    let problem;
    let status;
    try {
      const res = await fetch(url, { ...init, headers: { 'User-Agent': 'hobi-takip/1.0', ...init.headers }, signal: AbortSignal.timeout(25000) });
      if (res.ok) return await res[read]();
      if ([400, 401, 403].includes(res.status)) throw new Refused(res.status, await reasonOf(res));
      status = res.status;
      problem = `HTTP ${status}`;
    } catch (e) {
      if (e instanceof Refused) throw e;
      problem = e.name === 'TimeoutError' ? 'yanıt gelmedi' : 'bağlantı kurulamadı';
    }
    if (attempt === 3) throw Object.assign(new Error(problem), { status });
    await wait(2000 * attempt);
  }
}
