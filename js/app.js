import { LocEngine, STYLES, COLOURS } from './engine.js';
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const PHONE = '27817764045', view = $('view'), glass = view.parentElement;
let eng, src = null, live = null, own = false, until = 0, looping = false, hold = false, token = 0;
const loadImg = u => new Promise((r, j) => { const i = new Image; i.onload = () => r(i); i.onerror = j; i.src = u; });
const nameOf = c => (COLOURS.find(x => x.c === c) || {}).name;
const say = (h, p) => { $('infoH').textContent = h; $('infoP').textContent = p; for (const k of ['infoI', 'infoS', 'infoD']) $(k).hidden = true; if (!$('info').open) $('info').showModal(); };
const busy = (t, p) => { $('busy').hidden = !t; if (t) { $('busyT').textContent = t; $('busyB').style.width = Math.max(4, (p || 0) * 100) + '%'; } };
const breathe = () => new Promise(r => setTimeout(r, 30));

/* ---------- the mirror ---------- */
function loop() {
  if (!looping) return; const now = performance.now();
  if (now > until || document.hidden || live) { looping = false; if (!live && eng && src) { eng.fast = false; eng.wind = 0; eng.draw(hold); } return; }
  eng.wind = Math.min(1, (until - now) / 2500); eng.step(); eng.draw(hold); requestAnimationFrame(loop);
}
function wake(ms) { if (!src || live) return; if (calm) { eng.draw(hold); return; } until = Math.max(until, performance.now() + ms); eng.fast = true; if (!looping) { looping = true; requestAnimationFrame(loop); } }
function show(s, keep) { src = s; eng.live = false; eng.setPhoto(s.img, s.w, s.h, s.lm, s.mask); eng.grow(); eng.draw(); glass.style.aspectRatio = ''; glass.classList.add('on'); $('still').hidden = true; if (!keep) wake(5000); shot(); }
function label() {
  const o = eng ? eng.opt : { style: 'loose', colour: COLOURS[0].c }, st = STYLES.find(s => s.id === o.style), bits = [nameOf(o.colour), o.tips && nameOf(o.tips) + ' tips', o.length > 1.1 ? 'extra long' : o.length < .85 ? 'shorter' : '', o.thick > 1.15 ? 'thick' : o.thick < .9 ? 'thin' : '', o.cuffs && 'gold cuffs'].filter(Boolean);
  $('lookName').textContent = $('tkName').textContent = st.name; $('tkBits').textContent = bits.join(', ');
  for (const b of $('styles').children) b.setAttribute('aria-pressed', b.dataset.k === o.style); for (const b of $('cols').children) b.setAttribute('aria-pressed', b.dataset.k === o.colour); for (const b of $('tips').children) b.setAttribute('aria-pressed', b.dataset.k === (o.tips || ''));
  $('len').value = o.length; $('thk').value = o.thick; $('cuffs').checked = o.cuffs; message();
  return st.name + ', ' + bits.join(', ').toLowerCase();
}
let shotT; function shot() { clearTimeout(shotT); shotT = setTimeout(() => { if (!live && src) try { $('tkImg').src = small(300, .8); } catch (e) {} }, 500); }
function small(w, q) { const c = document.createElement('canvas'); c.width = w; c.height = w * view.height / view.width; c.getContext('2d').drawImage(view, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); }
function change(o) { if (!eng) return; eng.set(o); label(); if (live) return; if (src) { eng.draw(); wake(3500); if (o.style && !calm) eng.nudge(.03); shot(); } }

/* ---------- choices ---------- */
$('styles').innerHTML = STYLES.map(s => `<button type="button" data-k="${s.id}" aria-pressed="${s.id === 'loose'}"><img src="img/style-${s.id}.jpg" alt="" loading="lazy"><span>${s.name}</span></button>`).join('');
$('cols').innerHTML = COLOURS.map(c => `<button type="button" data-k="${c.c}" aria-label="${c.name}" title="${c.name}" style="background:${c.c}"></button>`).join('');
$('tips').innerHTML = `<button type="button" class="none" data-k="" aria-label="No tips colour" title="Same colour"></button>` + COLOURS.slice(3).map(c => `<button type="button" data-k="${c.c}" aria-label="${c.name} tips" title="${c.name}" style="background:${c.c}"></button>`).join('');
const pick = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) f(b.dataset.k, b); });
pick('styles', k => change({ style: k })); pick('cols', k => change({ colour: k })); pick('tips', k => change({ tips: k || null }));
for (const [id, k] of [['len', 'length'], ['thk', 'thick']]) { let t; $(id).addEventListener('input', e => { const v = +e.target.value; clearTimeout(t); t = setTimeout(() => change({ [k]: v }), 90); }); }
$('cuffs').addEventListener('change', e => change({ cuffs: e.target.checked }));
$('lucky').addEventListener('click', () => { const r = a => a[Math.random() * a.length | 0], o = eng.opt; let s; do s = r(STYLES).id; while (s === o.style); change({ style: s, colour: r(COLOURS).c, tips: Math.random() < .5 ? r(COLOURS.slice(3)).c : null, length: .75 + Math.random() * .5, thick: .85 + Math.random() * .5, cuffs: Math.random() < .5 }); $('styles').querySelector(`[data-k=${s}]`).scrollIntoView({ block: 'nearest', inline: 'center' }); });

/* sample faces: already measured, so they need no download */
const S = {}; const FACES = ['a', 'b', 'c', 'd'];
$('faces').innerHTML = FACES.map((f, i) => `<button type="button" data-k="${f}" aria-label="Sample face ${i + 1}" aria-pressed="${!i}"><img src="img/face-${f}.jpg" alt=""></button>`).join('') + '<span>Or play with a sample face</span>';
const facesOff = k => { for (const b of $('faces').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.k === k); };
async function sample(k) { const t = ++token; stopLive(); S.lm = S.lm || await (await fetch('img/faces.json')).json(); const [img, mask] = await Promise.all([loadImg(`img/face-${k}.jpg`), loadImg(`img/mask-${k}.png`)]); if (t !== token) return; own = false; facesOff(k); show({ img, mask, w: img.width, h: img.height, lm: S.lm[k] }); $('wall').hidden = true; note(); }
pick('faces', k => sample(k).catch(() => say('That did not load', 'Please check your connection and try again.')));
const note = t => $('lookNote').textContent = t || 'Swipe across the dreads to swing them';

/* ---------- touch ---------- */
let px = null; view.addEventListener('pointerdown', e => { px = e.clientX; }); addEventListener('pointerup', () => px = null); addEventListener('pointercancel', () => px = null);
view.addEventListener('pointermove', e => { if (!src || live || calm) return; if (px === null && e.pointerType !== 'mouse') return; const l = px === null ? e.movementX : e.clientX - px; if (px !== null) px = e.clientX; eng.nudge(Math.max(-.05, Math.min(.05, -l / view.clientWidth * (px === null ? .12 : .4)))); wake(3500); });
const b4 = v => e => { e.preventDefault(); if (!src || live) return; hold = v; eng.draw(hold); };
$('before').addEventListener('pointerdown', b4(true)); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) $('before').addEventListener(n, b4(false));
$('before').addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') b4(true)(e); }); $('before').addEventListener('keyup', b4(false)); $('before').addEventListener('contextmenu', e => e.preventDefault());

/* ---------- your own photo ---------- */
let next = null; const gate = f => { next = f; $('go').textContent = f === openCam ? 'Open my camera' : 'Choose a photo'; $('ask').showModal(); };
$('own').addEventListener('click', () => gate(() => $('file').click())); $('live').addEventListener('click', () => live ? stopLive(true) : gate(openCam));
$('adult').addEventListener('change', e => $('go').disabled = !e.target.checked); $('no').addEventListener('click', () => $('ask').close()); $('go').addEventListener('click', () => { $('ask').close(); next(); });
$('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) usePhoto(f); });
glass.addEventListener('dragover', e => e.preventDefault()); glass.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) gate(() => usePhoto(f)); });
async function usePhoto(file) {
  let bm; try { bm = await createImageBitmap(file); } catch (e) { const u = URL.createObjectURL(file); try { bm = await loadImg(u); } catch (x) { return say('We could not open that picture', 'Please try a JPG or PNG, or take a new selfie.'); } }
  const k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = bm.width * k; c.height = bm.height * k; c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); await read(c);
}
async function read(c) {
  const t = ++token; stopLive(); $('mirror').scrollIntoView({ block: 'center' });
  try {
    busy('Warming up the mirror', 0); const F = await import('./face.js'); await F.loadFace(p => busy('Warming up the mirror', p)); busy('Finding your face', 1); await breathe();
    const lm = await F.findFace(c); if (t !== token) return;
    if (!lm) { busy(); return say('We could not see a face', 'Try a photo where you look straight at the camera, in good light, with nothing over your face.'); }
    busy('Growing your dreads', 1); await breathe(); const mask = await F.findMasks(c, c.width, c.height, F.headBox(lm, c.width, c.height)); if (t !== token) return;
    own = true; facesOff(''); show({ img: c, mask, w: c.width, h: c.height, lm }); busy(); $('wall').hidden = true;
    const turn = Math.abs(lm[454][2] - lm[234][2]) / Math.hypot(lm[454][0] - lm[234][0], lm[454][2] - lm[234][2]);
    note(turn > .5 ? 'Tip: a photo looking straight ahead works best' : eng.fringe > .22 ? 'Tip: move your fringe off your forehead for a better result' : '');
  } catch (e) { console.error(e); busy(); say('The mirror could not start', 'Please check your connection and try again. An up to date Chrome or Safari works best.'); }
}

/* ---------- live mirror ---------- */
async function openCam() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return say('No camera here', 'This page is not allowed to use the camera. Use a photo instead.');
  const t = ++token, v = $('cam'); let st;
  try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }, audio: false }); } catch (e) { return say('The camera is off', 'Allow the camera for this site and try again, or use a photo instead.'); }
  try {
    v.srcObject = st; await v.play(); busy('Warming up the mirror', 0); const F = await import('./face.js'); await F.loadFace(p => busy('Warming up the mirror', p)); if (t !== token) { st.getTracks().forEach(x => x.stop()); return; }
    const w = 602, h = 700, c = document.createElement('canvas'), m = document.createElement('canvas'); c.width = w; c.height = h; m.width = m.height = 256; const x = c.getContext('2d', { willReadFrequently: true });
    const me = live = { st, c, F }; eng.live = true; eng.H = null; let grown = false, n = 0, s0 = null, lost = 0; $('snap').hidden = false; $('before').hidden = true; $('live').textContent = 'Stop camera'; note('Move your head and watch them swing'); $('still').hidden = true; glass.classList.add('on'); facesOff(''); own = true; $('mirror').scrollIntoView({ block: 'center' });
    const tick = async () => {
      if (live !== me) return; const vw = v.videoWidth, vh = v.videoHeight;
      if (vw && !document.hidden) {
        const k = Math.max(w / vw, h / vh); x.save(); x.translate(w, 0); x.scale(-1, 1); x.drawImage(v, (w - vw * k) / 2, (h - vh * k) / 2, vw * k, vh * k); x.restore();
        const lm = await F.findFace(c, true); if (live !== me) return;
        if (lm) { busy(); lost = 0; s0 = s0 ? s0.map((p, i) => p.map((a, j) => a + (lm[i][j] - a) * .6)) : lm; const nm = n++ % 4 === 0 ? await F.findMasks(c, w, h, F.headBox(lm, w, h), m) : null; if (live !== me) return; eng.setPhoto(c, w, h, s0, nm, true); if (!grown) { eng.grow(); grown = true; } eng.wind = .4; eng.step(); eng.step(); eng.draw(); }
        else { if (++lost > 20) s0 = null; eng.size(w, h); eng.ctx.drawImage(c, 0, 0); busy(n ? '' : 'Looking for your face', 1); }
      } requestAnimationFrame(tick);
    }; tick();
  } catch (e) { console.error(e); st.getTracks().forEach(x => x.stop()); busy(); live = null; say('The mirror could not start', 'Please check your connection and try again, or use a photo.'); }
}
function stopLive(back) { if (!live) return; live.st.getTracks().forEach(x => x.stop()); live = null; eng.live = false; eng.H = null; $('snap').hidden = true; $('before').hidden = false; $('live').textContent = 'Live mirror'; busy(); note(); if (back) { if (src) { show(src); } else sample('a'); } }
$('snap').addEventListener('click', () => { if (!live) return; const c = document.createElement('canvas'); c.width = live.c.width; c.height = live.c.height; c.getContext('2d').drawImage(live.c, 0, 0); read(c); });

/* ---------- all ten at once ---------- */
$('all').addEventListener('click', async () => {
  if (live || !src) return say('Take the picture first', 'Press "Take the picture", then we can show you all 10 styles.'); const b = $('all'); b.disabled = true; until = 0; const keep = { ...eng.opt }, t = token; $('grid').innerHTML = ''; $('wall').hidden = false; $('wall').querySelector('h2').textContent = own ? 'All 10 on you' : 'All 10 styles'; $('wall').scrollIntoView({ block: 'start' });
  const c = document.createElement('canvas'), e2 = S.book || (S.book = new LocEngine(c)); e2.fast = true; Object.assign(e2.opt, keep); e2.setPhoto(src.img, src.w, src.h, src.lm, src.mask);
  for (const st of STYLES) { if (t !== token) break; e2.opt.style = st.id; e2.maskTexture(); e2.grow(); e2.draw(); const k = document.createElement('canvas'); k.width = 400; k.height = 400 * e2.h / e2.w; k.getContext('2d').drawImage(e2.out, 0, 0, k.width, k.height); const q = document.createElement('button'); q.type = 'button'; q.innerHTML = `<img alt=""><span>${st.name}</span>`; q.firstChild.src = k.toDataURL('image/jpeg', .85); q.addEventListener('click', () => { change({ style: st.id }); $('mirror').scrollIntoView({ block: 'center' }); }); $('grid').append(q); await breathe(); }
  b.disabled = false; wake(1500);
});

/* ---------- keep it, book it ---------- */
async function card() {
  if (live) return null; const c = document.createElement('canvas'), w = 1080, h = 1350, x = c.getContext('2d'); c.width = w; c.height = h; x.fillStyle = '#ffc629'; x.fillRect(0, 0, w, h);
  const k = Math.max(w / view.width, 1130 / view.height); x.save(); x.beginPath(); x.rect(0, 0, w, 1130); x.clip(); x.drawImage(view, (w - view.width * k) / 2, 0, view.width * k, view.height * k); x.restore();
  try { x.drawImage(await loadImg('img/logo.svg'), 48, 1160, 136, 152); } catch (e) {} x.fillStyle = '#17110e'; x.font = '400 50px "Bowlby One",sans-serif'; x.fillText('Dreads by Daniel', 214, 1230); x.font = '600 34px Figtree,sans-serif'; x.fillText($('lookName').textContent + '. Durban CBD, 081 776 4045', 214, 1286, 820); return new Promise(r => c.toBlob(r, 'image/jpeg', .92));
}
$('save').addEventListener('click', async () => {
  if (live) return say('Take the picture first', 'Press "Take the picture" on the mirror, then save it.'); eng.fast = false; eng.draw(); const b = await card(), f = new File([b], 'my-dreads.jpg', { type: 'image/jpeg' }), u = URL.createObjectURL(b);
  say('Your new look', 'Press and hold the picture to save it, or use a button below.'); $('infoI').src = u; $('infoI').hidden = false; $('infoD').href = u; $('infoD').hidden = false;
  if (navigator.canShare && navigator.canShare({ files: [f] })) { $('infoS').hidden = false; $('infoS').onclick = () => navigator.share({ files: [f], text: 'What do you think of my dreads?' }).catch(() => {}); }
});
$('infoX').addEventListener('click', () => $('info').close());
$('priv').addEventListener('click', () => say('Your photo stays with you', 'The mirror runs inside your own phone. Your photo is not uploaded, not stored and not seen by us. Close the page and it is gone. If you save the picture or send it on WhatsApp, that is your choice.'));
$('bookLook').addEventListener('click', () => { shot(); $('book').scrollIntoView(); });
function message() {
  const home = $('w-home').checked, d = $('f-day').value, day = d ? new Date(d + 'T12:00').toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  const t = [`Hi Daniel${$('f-name').value.trim() ? ', this is ' + $('f-name').value.trim() : ''}.`, `I need: ${$('f-need').value}.`, `The look I like: ${$('tkName').textContent} (${$('tkBits').textContent}).`, home ? `House call${$('f-area').value.trim() ? ' in ' + $('f-area').value.trim() : ''}.` : 'I will come to the shop.', day && `Day: ${day}.`, 'What will it cost, and are you free?'].filter(Boolean).join('\n');
  $('areaL').hidden = !home; $('send').href = `https://wa.me/${PHONE}?text=${encodeURIComponent(t)}`;
}
$('form').addEventListener('input', message); $('form').addEventListener('submit', e => e.preventDefault());
{ const d = new Date; $('f-day').min = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

try { eng = new LocEngine(view); label(); sample('a').catch(e => console.error(e)); }
catch (e) { console.error(e); message(); for (const k of ['own', 'live', 'all', 'lucky', 'save']) $(k).disabled = true; note('This browser cannot run the mirror. Try Chrome or Safari.'); }
window.__m = { get eng() { return eng; }, read, usePhoto };
