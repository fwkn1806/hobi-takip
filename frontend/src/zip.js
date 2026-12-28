// Küçük zip okuyucu: Google'dan inen arşiv açılmadan seçilebilsin diye içindeki JSON dosyalarını okur.

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Arşivdeki .json dosyalarının içerikleri. Arşiv değilse null döner. */
export async function readZip(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  // Arşivin dizini sondadır; sonundaki açıklama en çok 65535 bayttır.
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) return null;
  const files = [];
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const [method, size, nameLength, extra, comment, start] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true), view.getUint32(at + 42, true)];
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (/\.json$/i.test(name) && (method === 0 || method === 8)) {
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const body = bytes.subarray(from, from + size);
      files.push(new TextDecoder().decode(method === 8 ? await inflate(body) : body));
    }
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

/** Seçilen dosyaların (zip ya da json) içindeki JSON değerleri; okunamayanlar atlanır. */
export async function readJsonFiles(files) {
  const texts = [];
  for (const file of files) {
    const buffer = await file.arrayBuffer();
    texts.push(...(await readZip(buffer) ?? [new TextDecoder().decode(buffer)]));
  }
  return texts.flatMap((t) => {
    try { return [JSON.parse(t)]; } catch { return []; }
  });
}
