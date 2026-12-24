/* Reads the face and hair on the visitor's own device (Google MediaPipe, Apache 2.0). Loaded only when someone uses their own photo. */
const FILES = [['ai/vision_wasm_internal.wasm', 13793926], ['ai/face_landmarker.bin', 3758596], ['ai/hair.bin', 781618], ['ai/person.bin', 0]];
let ready, mode = 'IMAGE';
export function loadFace(onProgress) {
  return ready || (ready = (async () => {
    const got = FILES.map(() => 0), total = FILES.reduce((a, f) => a + f[1], 250000), base = new URL('../', import.meta.url);
    const bufs = await Promise.all(FILES.map(async ([p], i) => {
      const r = await fetch(new URL(p, base)); if (!r.ok) throw new Error('load ' + p);
      if (!r.body) return new Uint8Array(await r.arrayBuffer());
      const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[i] += value.length; onProgress && onProgress(Math.min(1, got.reduce((a, b) => a + b, 0) / total)); }
      const o = new Uint8Array(got[i]); let k = 0; for (const q of parts) { o.set(q, k); k += q.length; } return o;
    }));
    const V = await import('../ai/vision.js'), wasm = URL.createObjectURL(new Blob([bufs[0]], { type: 'application/wasm' }));
    const fs = { wasmLoaderPath: new URL('ai/vision_wasm_internal.js', base).href, wasmBinaryPath: wasm };
    const seg = b => V.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetBuffer: b, delegate: 'CPU' }, outputCategoryMask: false, outputConfidenceMasks: true, runningMode: 'IMAGE' });
    const face = await V.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetBuffer: bufs[1], delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 3 });
    return { face, hair: await seg(bufs[2]), person: await seg(bufs[3]) };
  })().catch(e => { ready = null; throw e; }));
}
export async function findFace(src, video) {
  const m = await loadFace(), want = video ? 'VIDEO' : 'IMAGE';
  if (mode !== want) { await m.face.setOptions({ runningMode: want }); mode = want; }
  const r = video ? m.face.detectForVideo(src, performance.now()) : m.face.detect(src), f = r.faceLandmarks; if (!f.length) return null;
  const big = f.map(l => [Math.abs(l[454].x - l[234].x), l]).sort((a, b) => b[0] - a[0])[0][1];
  return big.map(q => [q.x, q.y, q.z]);
}
const small = document.createElement('canvas'), sx = small.getContext('2d', { willReadFrequently: true });
export async function findMasks(src, w, h, box, out) { /* box: square around the head, so small faces are read just as well */
  const m = await loadFace(), N = 256; small.width = small.height = N; sx.fillStyle = '#777'; sx.fillRect(0, 0, N, N);
  sx.drawImage(src, -box.x * N / box.s, -box.y * N / box.s, w * N / box.s, h * N / box.s);
  const read = (s, i) => { const r = s.segment(small), k = r.confidenceMasks[Math.min(i, r.confidenceMasks.length - 1)], a = k.getAsFloat32Array().slice(); r.confidenceMasks.forEach(q => q.close()); return a; };
  const H = read(m.hair, 1), P = read(m.person, 0), t = document.createElement('canvas'); t.width = t.height = N; const c = t.getContext('2d'), d = c.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { d.data[i * 4] = H[i] * 255; d.data[i * 4 + 1] = P[i] * 255; d.data[i * 4 + 3] = 255; } c.putImageData(d, 0, 0);
  const o = out || document.createElement('canvas'); if (!out) { const k = Math.min(1, 1024 / Math.max(w, h)); o.width = w * k; o.height = h * k; } const x = o.getContext('2d', { willReadFrequently: true }), kx = o.width / w, ky = o.height / h;
  x.fillStyle = '#000'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingQuality = 'high'; x.drawImage(t, box.x * kx, box.y * ky, box.s * kx, box.s * ky); return o;
}
export function headBox(l, w, h) { const W = Math.hypot((l[454][0] - l[234][0]) * w, (l[454][1] - l[234][1]) * h), cx = (l[454][0] + l[234][0]) / 2 * w, cy = (l[10][1] + l[152][1]) / 2 * h, s = W * 3.3; return { x: cx - s / 2, y: cy - s * .5, s }; }
