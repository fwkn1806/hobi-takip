// Anahtarlı istekler. Adreste anahtar bulunabildiği için hata iletilerine adres yazılmaz.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Refused extends Error {
  constructor(status) { super(`HTTP ${status}`); this.status = status; }
}

/** JSON (ya da read 'text' ise düz yazı) ister. Geçici hatalarda üç kez dener; 401 ve 403 anahtarın kabul edilmediğini gösterir, zorlanmaz. */
export async function ask(url, init = {}, read = 'json') {
  for (let attempt = 1; ; attempt++) {
    let problem;
    try {
      const res = await fetch(url, { ...init, headers: { 'User-Agent': 'hobi-takip/1.0', ...init.headers }, signal: AbortSignal.timeout(25000) });
      if (res.ok) return await res[read]();
      if ([400, 401, 403].includes(res.status)) throw new Refused(res.status);
      problem = `HTTP ${res.status}`;
    } catch (e) {
      if (e instanceof Refused) throw e;
      problem = e.name === 'TimeoutError' ? 'yanıt gelmedi' : 'bağlantı kurulamadı';
    }
    if (attempt === 3) throw new Error(problem);
    await wait(2000 * attempt);
  }
}
