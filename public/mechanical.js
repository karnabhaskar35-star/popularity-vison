export function createMechanical(THREE) {
  const group = new THREE.Group();
  group.add(new THREE.AmbientLight(0xffffff, 1.15));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2); keyLight.position.set(4, 6, 8); group.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x5aaeff, 1.1); fillLight.position.set(-5, 2, -4); group.add(fillLight);
  const parts = new Map(), links = [];
  let serial = 0, running = false, targetRPM = 60, elapsed = 0;
  const metal = new THREE.MeshStandardMaterial({ color: 0x9da9b8, metalness: .82, roughness: .28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x303b4b, metalness: .7, roughness: .35 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x36b9ff, metalness: .55, roughness: .25, emissive: 0x06233a });
  const floor = new THREE.GridHelper(12, 24, 0x31516c, 0x172638);
  floor.position.y = -1.35; group.add(floor);

  function gearMesh(radius = .65) {
    const g = new THREE.Group();
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(radius * .82, radius * .82, .18, 48), metal);
    g.add(disk);
    for (let i = 0; i < 16; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * .28, .2, radius * .19), metal);
      const a = i * Math.PI / 8;
      tooth.position.set(Math.cos(a) * radius * .9, 0, Math.sin(a) * radius * .9);
      tooth.rotation.y = -a;
      g.add(tooth);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * .22, radius * .22, .25, 24), accent);
    g.add(hub);
    return g;
  }

  function make(type) {
    const root = new THREE.Group();
    let rotor = null, axis = 'z';
    if (type === 'gear') {
      rotor = gearMesh();
      rotor.rotation.x = Math.PI / 2;
      axis = 'y';
      root.add(rotor);
    } else if (type === 'shaft') {
      rotor = new THREE.Group();
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1.8, 24), metal);
      rod.rotation.z = Math.PI / 2;
      rotor.add(rod); axis = 'x'; root.add(rotor);
    } else if (type === 'bearing') {
      const outer = new THREE.Mesh(new THREE.TorusGeometry(.48, .13, 12, 40), metal);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(.25, .055, 10, 32), accent);
      root.add(outer, inner);
      const ballGeo = new THREE.SphereGeometry(.075, 12, 10);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const ball = new THREE.Mesh(ballGeo, accent);
        ball.position.set(Math.cos(a) * .36, Math.sin(a) * .36, 0);
        root.add(ball);
      }
    } else if (type === 'motor') {
      const casing = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .9, 32), dark);
      casing.rotation.z = Math.PI / 2; root.add(casing);
      rotor = new THREE.Group();
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 1.25, 20), accent);
      axle.rotation.z = Math.PI / 2;
      rotor.add(axle); axis = 'x'; root.add(rotor);
    } else if (type === 'pulley') {
      rotor = new THREE.Group();
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(.55, .13, 12, 40), metal);
      rotor.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .25, 24), accent);
      rotor.add(hub); axis = 'z'; root.add(rotor);
    }
    return { root, rotor, axis };
  }

  function addPart(type) {
    type = String(type || '').toLowerCase().replace(/s$/, '');
    if (!['gear', 'shaft', 'bearing', 'motor', 'pulley'].includes(type)) return null;
    const id = 'part-' + (++serial), made = make(type);
    const col = (parts.size % 3) - 1, row = Math.floor(parts.size / 3);
    made.root.position.set(col * 1.85, 0, row * 1.7);
    made.root.userData.partId = id;
    // Match the opacity convention used by the scene's mode-fade animation.
    made.root.traverse(o => {
      if (o.material) {
        o.userData.base = o.material.opacity ?? 1;
        o.material.transparent = true;
      }
    });
    group.add(made.root);
    const part = { id, type, root: made.root, rotor: made.rotor, axis: made.axis, phase: 0 };
    parts.set(id, part);
    return part;
  }

  function connect(a, b) {
    const A = parts.get(a), B = parts.get(b);
    if (!A || !B || A === B || links.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a))) return false;
    const points = [A.root.position.clone(), B.root.position.clone()];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x38c9ff, transparent: true, opacity: 1 }));
    line.userData.base = 1;
    group.add(line); links.push({ a, b, line }); return true;
  }

  function test(value) { running = !!value; return running; }
  function setSpeed(rpm) { targetRPM = THREE.MathUtils.clamp(Number(rpm) || 0, 0, 3000); return targetRPM; }
  function metrics() {
    const gears = [...parts.values()].filter(p => p.type === 'gear');
    return { running, rpm: running ? Math.round(targetRPM) : 0, targetRPM: Math.round(targetRPM), gears: gears.length, connections: links.length };
  }

  function update(dt) {
    if (!running) return;
    elapsed += dt;
    const angularSpeed = targetRPM * Math.PI * 2 / 60;
    for (const p of parts.values()) {
      if (!p.rotor) continue;
      const speed = p.type === 'gear' ? angularSpeed : p.type === 'motor' ? angularSpeed : p.type === 'shaft' ? angularSpeed : angularSpeed;
      p.rotor.rotation[p.axis] += dt * speed;
      p.phase += dt * speed;
    }
    // A connected gear pair turns in opposite directions at the same visual speed.
    for (const link of links) {
      const a = parts.get(link.a), b = parts.get(link.b);
      if (a?.type === 'gear' && b?.type === 'gear' && a.rotor && b.rotor) {
        b.rotor.rotation[b.axis] = -a.rotor.rotation[a.axis];
      }
    }
  }

  function list() { return [...parts.values()].map(p => ({ id: p.id, label: p.type + ' ' + p.id.replace('part-', '') })); }
  return {
    group, addPart, connect, test, setSpeed, metrics, update, list,
    get running() { return running; },
    get connectionCount() { return links.length; }
  };
}