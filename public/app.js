import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from 'vision';
import { handle, initVoice, stopVoice, say, startVoice } from './assistant.js';
import { classify } from './gestures.js';
import { createMechanical } from './mechanical.js';

const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100); camera.position.z = 8;
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.position.z = Math.max(8, 5.2 / camera.aspect); camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const R = Math.random;
const sprite = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = g.createRadialGradient(32,32,0,32,32,32); f.addColorStop(0,'#fff'); f.addColorStop(.25,'#ffffffaa'); f.addColorStop(1,'#fff0'); g.fillStyle = f; g.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();

function points(list, color, size, opacity = 0.9) {
  const g = new THREE.BufferGeometry().setFromPoints(list);
  return new THREE.Points(g, new THREE.PointsMaterial({ ...add, color, size, opacity, map: sprite }));
}

const shell = (n, a, b) => Array.from({ length: n }, () => new THREE.Vector3().randomDirection().multiplyScalar(a + R() * (b - a)));

function core(color) {
  const g = new THREE.Group();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ ...add, map: sprite, color })); glow.scale.setScalar(2.4);
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 2), new THREE.MeshBasicMaterial({ ...add, color, wireframe: true }));
  g.add(glow, heart, points(shell(500, 0.5, 2.1), color, 0.06));
  for (let i = 0; i < 16; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8 + R() * 1.3, i % 6 ? 0.004 : 0.014, 3, 80, i % 3 ? Math.PI * 2 : 1 + R() * 4), new THREE.MeshBasicMaterial({ ...add, color, opacity: 0.25 + R() * 0.6 }));
    ring.rotation.set(R() * 6, R() * 6, R() * 6); ring.userData.spin = (R() - 0.5) * 0.9; g.add(ring);
  }
  g.userData.pulse = glow;
  return g;
}

function body() {
  const list = [], v = (x, y) => new THREE.Vector3(x, y, 0);
  const bone = (a, b, r, n = 140) => { for (let i = 0; i < n; i++) list.push(a.clone().lerp(b, R()).add(new THREE.Vector3().randomDirection().multiplyScalar(r))); };
  for (let i = 0; i < 500; i++) { const p = new THREE.Vector3().randomDirection(); list.push(p.set(p.x * 0.27, p.y * 0.34 + 1.85, p.z * 0.29)); }
  bone(v(0, 1.5), v(0, 0), 0.05, 350);
  for (let i = 0; i < 9; i++) { const w = 0.3 + 0.2 * Math.sin((i + 1) / 10 * Math.PI), y = 1.35 - i * 0.1;
    for (let j = 0; j < 90; j++) { const t = R() * Math.PI * 2; list.push(new THREE.Vector3(Math.cos(t) * w, y - 0.06 * Math.sin(t), Math.sin(t) * w * 0.6)); } }
  for (const s of [-1, 1]) {
    bone(v(0, 1.45), v(s * 0.6, 1.4), 0.03);
    bone(v(s * 0.6, 1.4), v(s * 0.75, 0.6), 0.05); bone(v(s * 0.75, 0.6), v(s * 0.85, -0.15), 0.04); bone(v(s * 0.85, -0.15), v(s * 0.9, -0.45), 0.08);
    bone(v(0, 0), v(s * 0.32, -0.15), 0.09); bone(v(s * 0.3, -0.15), v(s * 0.34, -1.15), 0.07, 220);
    bone(v(s * 0.34, -1.15), v(s * 0.36, -2.1), 0.05, 200); bone(v(s * 0.36, -2.1), v(s * 0.5, -2.2), 0.05, 60);
  }
  return new THREE.Group().add(points(list, 0x72e6ff, 0.05));
}

const mech = createMechanical(THREE);
const models = { mechanical: mech.group, orb: core(0xff2b45), blue: core(0x2b8cff), body: body(), field: new THREE.Group().add(points(shell(1000, 0.4, 3.5), 0xc9d6ff, 0.07)) };
const root = new THREE.Group(), dust = points(shell(350, 4, 14), 0x8d95a3, 0.05, 0.5);
scene.add(root, dust);
for (const m of Object.values(models)) { m.traverse(o => o.material && (o.userData.base = o.material.opacity)); m.userData.w = 0; root.add(m); }

let mode = 'orb', size = 1;
const goal = { x: 0, y: 0, rx: 0, ry: 0, rz: 0 };
const scaleBy = f => size = THREE.MathUtils.clamp(size * f, 0.4, 2.5);

function setMode(m) {
  mode = m;
  document.documentElement.style.setProperty('--accent', m === 'orb' ? '#ff3b4e' : '#2b8cff');
  $('mechanical-tools').hidden = m !== 'mechanical';
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
}

function reset() { size = 1; Object.assign(goal, { x: 0, y: 0, rx: 0, ry: 0, rz: 0 }); }
setMode('orb');

let stream, landmarker, run = 0, busy = false, frame = 0, last = 0, seen = -1, lastDetect = 0, prev = null, two = null, fps = 0, frames = 0, since = 0, selected = true;
const video = $('video');
const status = (c, t) => { $('cam').textContent = c; $('track').textContent = t; };

async function startCamera() {
  if (stream || busy) return;
  busy = true; const id = ++run;
  status('Requesting permission', 'Waiting');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera needs localhost or HTTPS');
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360, facingMode: 'user' } });
    if (id !== run) return s.getTracks().forEach(t => t.stop());
    stream = s; video.hidden = false; video.srcObject = s; await video.play();
    status('Camera active', 'Loading hand model');
    if (!landmarker) {
      const files = await FilesetResolver.forVisionTasks('/mp/wasm');
      const make = delegate => HandLandmarker.createFromOptions(files, {
        baseOptions: { delegate, modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task' },
        runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
      landmarker = await make('GPU').catch(e => { console.warn(e); return make('CPU'); });
    }
    if (id === run) { status('Camera active', 'No hand detected'); $('toggle').textContent = 'Stop camera'; }
  } catch (e) {
    console.error(e);
    if (id === run) {
      stopCamera(); status('Camera off', 'Tracking error');
      say({ NotAllowedError: 'Camera permission was denied. Allow it in your browser’s site settings, then press Start camera.', NotFoundError: 'No camera found. Manual controls still work.', NotReadableError: 'The camera is in use by another app. Close it and try again.' }[e.name] || `Tracking could not start: ${e.message}. Manual controls still work.`);
    }
  } finally { busy = false; }
}

function stopCamera() {
  run++; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; video.hidden = true; prev = two = null;
  $('cursor').hidden = true; $('hands').textContent = 0; $('gesture').textContent = 'None';
  $('toggle').textContent = 'Start camera'; status('Camera off', 'Off');
}

let stable = [], candidate = [];

function track(now) {
  if (!stream || !landmarker || video.readyState < 2 || video.currentTime === seen || now - lastDetect < 45) return;
  seen = video.currentTime; lastDetect = now;
  const hands = landmarker.detectForVideo(video, now).landmarks.sort((a, b) => b[0].x - a[0].x);
  $('hands').textContent = hands.length;
  $('track').textContent = hands.length ? 'Hand detected' : 'No hand detected';
  const list = hands.map((p, i) => {
    const raw = classify(p.map(q => ({ x: q.x * 4 / 3, y: q.y, z: q.z * 4 / 3 })), stable[i] === 'pinch');
    const c = candidate[i] = candidate[i]?.g === raw ? { g: raw, n: candidate[i].n + 1 } : { g: raw, n: 1 };
    if (c.n >= 2) stable[i] = raw;
    const at = raw === 'pinch' ? p[5] : p[9];
    return { g: stable[i] || 'none', x: 1 - at.x, y: at.y, tip: p[8] };
  });
  $('cursor').hidden = !list.length;
  if (!list.length) { stable = []; candidate = []; prev = two = null; $('gesture').textContent = 'None'; return; }
  const [a, b] = list, held = list.some(h => h.g === 'fist');
  $('cursor').style.left = (1 - a.tip.x) * innerWidth + 'px'; $('cursor').style.top = a.tip.y * innerHeight + 'px';
  let label = list.map(h => h.g).join(' + ');
  if (held) { prev = two = null; label = 'Fist: holding'; }
  else if (b) {
    prev = null;
    if (selected) {
      const dx = (b.x - a.x) * 4 / 3, dy = b.y - a.y, dist = Math.max(Math.hypot(dx, dy), 0.05), ang = Math.atan2(dy, dx);
      two ||= { dist, ang, size, rz: goal.rz };
      size = THREE.MathUtils.clamp(two.size * dist / two.dist, 0.4, 2.5);
      goal.rz = two.rz - Math.atan2(Math.sin(ang - two.ang), Math.cos(ang - two.ang));
      label = 'Two hands: scale and twist';
    }
  } else {
    two = null;
    const k = +$('sens').value;
    if (a.g === 'point') {
      const s = root.position.clone().project(camera);
      selected = Math.hypot((1 - a.tip.x) * 2 - 1 - s.x, 1 - a.tip.y * 2 - s.y) < 0.6;
    }
    if (selected && prev && prev.g === a.g) {
      const dx = a.x - prev.x, dy = a.y - prev.y;
      if (a.g === 'pinch') { goal.x = THREE.MathUtils.clamp(goal.x + dx * 9 * k, -4 * Math.min(1, camera.aspect), 4 * Math.min(1, camera.aspect)); goal.y = THREE.MathUtils.clamp(goal.y - dy * 6 * k, -2.5, 2.5); }
      if (a.g === 'open') { goal.ry += dx * 8 * k; goal.rx += dy * 6 * k; }
    }
    prev = a;
  }
  $('gesture').textContent = label + (selected ? '' : ' (point at object to select)');
}

function loop(now) {
  frame = requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  try { track(now); } catch (e) { console.error(e); stopCamera(); status('Camera off', 'Tracking error'); say('Hand tracking stopped. Press Start camera to retry.'); }
  const k = 1 - Math.exp(-22 * dt), mix = THREE.MathUtils.lerp;
  root.position.x = mix(root.position.x, goal.x, k); root.position.y = mix(root.position.y, goal.y, k);
  for (const a of ['x', 'y', 'z']) root.rotation[a] = mix(root.rotation[a], goal['r' + a], k);
  root.scale.setScalar(mix(root.scale.x, size * (selected ? 1 : 0.92), k));
  dust.rotation.y += dt * 0.02;
  for (const [name, m] of Object.entries(models)) {
    const w = m.userData.w = mix(m.userData.w, name === mode ? 1 : 0, k / 2);
    m.visible = w > 0.01;
    m.scale.setScalar(0.8 + 0.2 * w);
    m.traverse(o => { if (o.material) o.material.opacity = o.userData.base * w; if (o.userData.spin) o.rotateY(o.userData.spin * dt); });
    if (name !== 'body' && name !== 'mechanical') m.rotation.y += dt * 0.08;
    m.userData.pulse?.scale.setScalar(2.4 + Math.sin(now / 400) * 0.25);
  }
  mech.update(dt);
  const metrics=mech.metrics();
  $('machine-rpm').textContent='Gear speed: '+metrics.rpm+' RPM · '+(metrics.running?'RUNNING':'STOPPED');
  renderer.render(scene, camera);
  frames++; if (now - since > 1000) { fps = Math.round(frames * 1000 / (now - since)); $('fps').textContent = fps; frames = 0; since = now; }
}

const play = () => { if (!frame) { last = since = performance.now(); frame = requestAnimationFrame(loop); } };
play();

const about = { mechanical: 'Mechanical Lab: add gears, shafts, bearings, motors and pulleys, connect components, then run a visual motion test.', orb: 'A red energy core: a glowing centre with orbit rings and particles.', blue: 'The blue energy core, the same structure in blue.', body: 'A stylised point-cloud skeleton with skull, spine, ribs and limbs. It is not medically accurate.', field: 'A spatial particle field.' };

function command(t) {
  const raw = t.trim();
  const normalized = raw.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  // Handle workspace phrases locally before the general AI handler.
  if ((/\b(open|show|enter|launch|go to)\b.*\b(work ?space|mechanical lab|machine workspace)\b/.test(normalized)) || (/\b(work ?space|mechanical lab)\b/.test(normalized) && /\b(open|show|enter|launch)\b/.test(normalized))) {
    setMode('mechanical');
    say('Mechanical workspace opened. You can say add a gear, set speed to 120 RPM, or start simulation.');
    return;
  }
  const quickAdd = normalized.match(/\b(add|place|create)\s+(?:a |an )?(gear|shaft|bearing|motor|pulley)\b/);
  if (quickAdd) {
    setMode('mechanical');
    const part = mech.addPart(quickAdd[2]);
    refreshParts();
    say(part ? 'Added ' + part.type + ' to the workspace.' : 'I could not add that component.');
    return;
  }
  const openWorkspace = /^(?:please )?(?:open|show|enter) (?:the )?(?:mechanical )?workspace[.! ]*$/i.test(raw);
  if (openWorkspace) { setMode('mechanical'); say('Mechanical workspace opened. Say add a gear, set speed to 120 RPM, or start simulation.'); return; }

  const addMatch = raw.match(/^(?:please )?(?:add|place|create) (?:a |an )?(gear|shaft|bearing|motor|pulley)[.! ]*$/i);
  if (addMatch) { setMode('mechanical'); const p=mech.addPart(addMatch[1].toLowerCase()); refreshParts(); say(p ? 'Added '+p.type+' to the workspace.' : 'Could not add that component.'); return; }

  const speedMatch = raw.match(/^(?:please )?(?:set|change) (?:the )?(?:gear )?speed to (\\d+(?:\\.\\d+)?) ?rpm[.! ]*$/i)
    || raw.match(/^(?:please )?(?:set|change) (?:the )?rpm to (\\d+(?:\\.\\d+)?)[.! ]*$/i);
  if (speedMatch) { setMode('mechanical'); const rpm=mech.setSpeed(Number(speedMatch[1])); $('machine-rpm').textContent='Target gear speed: '+rpm+' RPM'; say('Gear speed set to '+rpm+' RPM.'); return; }

  if (/^(?:please )?(?:start|run) (?:the )?(?:machine|simulation|test)[.! ]*$/i.test(raw)) { setMode('mechanical'); mech.test(true); $('test-machine').textContent='Stop simulation'; say('Simulation started at '+mech.metrics().rpm+' RPM.'); return; }
  if (/^(?:please )?(?:stop|pause) (?:the )?(?:machine|simulation|test)[.! ]*$/i.test(raw)) { mech.test(false); $('test-machine').textContent='Run simulation'; say('Simulation paused.'); return; }

  if (handle(raw)) return;
  t = raw.toLowerCase(); const done = [];
  const pick = /mechanical|machine|engineering|gear|motor|pulley|bearing|shaft/.test(t) ? 'mechanical' : /skeleton|anatomy|human/.test(t) ? 'body' : /blue/.test(t) ? 'blue' : /red|orb|sphere/.test(t) ? 'orb' : /particle/.test(t) ? 'field' : null;
  if (pick) { setMode(pick); done.push('Switched mode.'); }
  if (/bigger|larger|enlarge/.test(t)) { scaleBy(1.25); done.push('Made it bigger.'); }
  if (/smaller|shrink/.test(t)) { scaleBy(0.8); done.push('Made it smaller.'); }
  if (/rotate|spin|turn/.test(t)) { goal.ry += Math.PI / 2; done.push('Rotated it.'); }
  if (/reset|cent(er|re)/.test(t)) { reset(); done.push('Reset.'); }
  if (/explain|what/.test(t)) done.push(about[mode]);
  say(done.join(' ') || 'Not a supported command. Try “open workspace”, “add a gear”, “set speed to 120 RPM”, or “start simulation”.');
}

function refreshParts() {
  const items = mech.list(), a = $('part-a'), b = $('part-b'), oldA = a.value, oldB = b.value;
  a.innerHTML = ''; b.innerHTML = '';
  for (const p of items) for (const select of [a, b]) {
    const option = document.createElement('option'); option.value = p.id; option.textContent = p.label; select.append(option);
  }
  if (items.some(p => p.id === oldA)) a.value = oldA;
  if (items.some(p => p.id === oldB)) b.value = oldB;
  $('machine-status').textContent = items.length + ' components · ' + mech.connectionCount + ' connections';
}
$('add-part').onclick = () => { const p = mech.addPart($('part-type').value); refreshParts(); say('Added ' + p.type + '.'); };
$('connect-parts').onclick = () => {
  const ok = mech.connect($('part-a').value, $('part-b').value);
  $('machine-status').textContent = ok ? 'Components connected.' : 'Choose two different, unconnected components.';
  say(ok ? 'Components connected.' : 'Could not connect those components.');
};
$('test-machine').onclick = () => {
  mech.test(!mech.running);
  $('test-machine').textContent = mech.running ? 'Stop simulation' : 'Run simulation';
  $('machine-status').textContent = mech.running ? 'Visual motion test running.' : 'Test paused.';
};

document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
$('ask').onsubmit = e => { e.preventDefault(); command($('text').value); $('text').value = ''; };
$('bigger').onclick = () => scaleBy(1.2); $('smaller').onclick = () => scaleBy(1 / 1.2);
$('spin').onclick = () => goal.ry += Math.PI / 4; $('reset').onclick = reset;
$('settings').onclick = () => $('prefs').hidden = !$('prefs').hidden;
$('preview').onchange = e => video.classList.toggle('off', !e.target.checked);
$('toggle').onclick = () => stream ? stopCamera() : startCamera();

/* CHANGE B: Automatically start voice recognition when Start Experience is clicked */
$('start').onclick = () => {
  $('intro').hidden = true;
  play();
  startCamera();
  startVoice();
};

initVoice(command);

$('exit').onclick = () => { stopVoice(); stopCamera(); landmarker?.close(); landmarker = null; cancelAnimationFrame(frame); frame = 0; reset(); $('intro').hidden = false; };
addEventListener('pagehide', stopCamera);

// Touch and mouse: drag to rotate, two fingers to zoom
const touches = new Map(), canvas = $('scene');
const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
canvas.onpointermove = e => {
  const old = touches.get(e.pointerId); if (!old) return;
  const before = touches.size === 2 ? spread() : 0;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (before) scaleBy(spread() / before);
  else if (touches.size === 1) { goal.ry += (e.clientX - old.x) * 0.01; goal.rx += (e.clientY - old.y) * 0.01; }
};
canvas.onpointerup = canvas.onpointercancel = e => touches.delete(e.pointerId);