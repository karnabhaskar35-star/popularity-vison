export function createMechanical(THREE) {
  const group = new THREE.Group();
  group.add(new THREE.AmbientLight(0xffffff, 1.15));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(4, 6, 8); group.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x5aaeff, 1.1);
  fillLight.position.set(-5, 2, -4); group.add(fillLight);

  const parts = new Map(), links = [];
  let serial = 0, running = false, targetRPM = 60;
  const metal = new THREE.MeshStandardMaterial({ color: 0x9da9b8, metalness: .82, roughness: .28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x303b4b, metalness: .7, roughness: .35 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x36b9ff, metalness: .55, roughness: .25, emissive: 0x06233a });
  const floor = new THREE.GridHelper(12, 24, 0x31516c, 0x172638);
  floor.position.y = -1.35; group.add(floor);

  function gearMesh(radius = .65) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(radius * .82, radius * .82, .18, 48), metal));
    for (let i = 0; i < 16; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * .28, .2, radius * .19), metal);
      const a = i * Math.PI / 8;
      tooth.position.set(Math.cos(a) * radius * .9, 0, Math.sin(a) * radius * .9);
      tooth.rotation.y = -a; g.add(tooth);
    }
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(radius * .22, radius * .22, .25, 24), accent));
    return g;
  }

  function make(type) {
    const root = new THREE.Group();
    let rotor = null, axis = 'z';
    if (type === 'gear') {
      rotor = gearMesh(); rotor.rotation.x = Math.PI / 2; axis = 'y'; root.add(rotor);
    } else if (type === 'shaft') {
      rotor = new THREE.Group();
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1.8, 24), metal);
      rod.rotation.z = Math.PI / 2; rotor.add(rod); axis = 'x'; root.add(rotor);
    } else if (type === 'bearing') {
      root.add(new THREE.Mesh(new THREE.TorusGeometry(.48, .13, 12, 40), metal));
      root.add(new THREE.Mesh(new THREE.TorusGeometry(.25, .055, 10, 32), accent));
      const ballGeo = new THREE.SphereGeometry(.075, 12, 10);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, ball = new THREE.Mesh(ballGeo, accent);
        ball.position.set(Math.cos(a) * .36, Math.sin(a) * .36, 0); root.add(ball);
      }
    } else if (type === 'motor') {
      const casing = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .9, 32), dark);
      casing.rotation.z = Math.PI / 2; root.add(casing);
      rotor = new THREE.Group();
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 1.25, 20), accent);
      axle.rotation.z = Math.PI / 2; rotor.add(axle); axis = 'x'; root.add(rotor);
    } else if (type === 'pulley') {
      rotor = new THREE.Group();
      rotor.add(new THREE.Mesh(new THREE.TorusGeometry(.55, .13, 12, 40), metal));
      rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .25, 24), accent));
      axis = 'z'; root.add(rotor);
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
    made.root.traverse(o => {
      if (o.material) { o.userData.base = o.material.opacity ?? 1; o.material.transparent = true; }
    });
    group.add(made.root);
    const part = { id, type, root: made.root, rotor: made.rotor, axis: made.axis, phase: 0, rpm: 0 };
    parts.set(id, part);
    return part;
  }

  function isBearing(part) { return part.type === 'bearing'; }
  function ratioFor(a, b) {
    // A meshing gear pair reverses direction. Shafts, motors and pulleys
    // joined by a coupling/belt use the same direction.
    if (a.type === 'gear' && b.type === 'gear') return -1;
    return 1;
  }

  function connect(a, b) {
    const A = parts.get(a), B = parts.get(b);
    if (!A || !B || A === B ||
        links.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a))) return false;

    const support = isBearing(A) || isBearing(B);
    const points = [A.root.position.clone(), B.root.position.clone()];
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: support ? 0xf0b84b : 0x38c9ff,
      transparent: true, opacity: 1
    });
    const line = new THREE.Line(geometry, material);
    line.userData.base = 1;
    group.add(line);
    const jointType = support ? 'bearing-support' : A.type === 'gear' && B.type === 'gear' ? 'gear-mesh' : A.type === 'pulley' && B.type === 'pulley' ? 'belt-drive' : 'shaft-coupling';
    links.push({ a, b, line, support, jointType, ratio: support ? 0 : ratioFor(A, B) });
    return true;
  }

  function test(value) { running = !!value; return running; }
  function setSpeed(rpm) {
    targetRPM = THREE.MathUtils.clamp(Number(rpm) || 0, 0, 3000);
    return targetRPM;
  }

  function buildMotionMap() {
    const motion = new Map();
    const drivers = [...parts.values()].filter(p => p.type === 'motor' && p.rotor);
    const seeds = drivers.length ? drivers : [...parts.values()].filter(p => p.rotor);
    const visited = new Set();

    // Each disconnected assembly gets a driver. Motors take priority;
    // if there is no motor, its first rotating component is the test driver.
    const walkAssembly = seed => {
      const queue = [{ part: seed, ratio: 1 }];
      visited.add(seed.id);
      while (queue.length) {
        const current = queue.shift();
        if (current.part.rotor) motion.set(current.part.id, current.ratio);
        for (const link of links) {
          if (link.support) continue;
          let nextId, edgeRatio;
          if (link.a === current.part.id) { nextId = link.b; edgeRatio = link.ratio; }
          else if (link.b === current.part.id) { nextId = link.a; edgeRatio = link.ratio; }
          else continue;
          if (visited.has(nextId)) continue;
          const next = parts.get(nextId);
          if (!next) continue;
          visited.add(nextId);
          queue.push({ part: next, ratio: current.ratio * edgeRatio });
        }
      }
    };
    for (const seed of drivers) if (!visited.has(seed.id)) walkAssembly(seed);
    // Standalone disconnected assemblies can still be tested independently.
    for (const seed of [...parts.values()].filter(p => p.rotor)) {
      if (!visited.has(seed.id)) walkAssembly(seed);
    }
    return motion;
  }

  function update(dt) {
    // Keep connector endpoints attached to moving component positions.
    for (const link of links) {
      const A = parts.get(link.a), B = parts.get(link.b);
      if (!A || !B) continue;
      const p = link.line.geometry.attributes.position;
      p.setXYZ(0, A.root.position.x, A.root.position.y, A.root.position.z);
      p.setXYZ(1, B.root.position.x, B.root.position.y, B.root.position.z);
      p.needsUpdate = true;
      link.line.geometry.computeBoundingSphere();
    }
    if (!running) return;

    const motion = buildMotionMap();
    const baseAngularSpeed = targetRPM * Math.PI * 2 / 60;
    for (const part of parts.values()) {
      if (!part.rotor) continue;
      const ratio = motion.get(part.id) ?? 0;
      part.rpm = targetRPM * ratio;
      if (ratio !== 0) {
        part.phase += baseAngularSpeed * ratio * dt;
        part.rotor.rotation[part.axis] = part.phase;
      }
    }
  }

  function metrics() {
    const rotating = [...parts.values()].filter(p => p.rotor);
    const active = rotating.find(p => p.type === 'motor' && p.rpm) || rotating.find(p => p.rpm);
    return {
      running, rpm: running && active ? Math.round(Math.abs(active.rpm)) : 0,
      targetRPM: Math.round(targetRPM),
      gears: [...parts.values()].filter(p => p.type === 'gear').length,
      connections: links.length,
      powered: rotating.filter(p => p.rpm !== 0).length,
      joints: links.reduce((counts, link) => { counts[link.jointType] = (counts[link.jointType] || 0) + 1; return counts; }, {})
    };
  }

  function list() {
    return [...parts.values()].map(p => ({
      id: p.id, label: p.type + ' ' + p.id.replace('part-', '')
    }));
  }

  return {
    group, addPart, connect, test, setSpeed, metrics, update, list,
    get running() { return running; },
    get connectionCount() { return links.length; }
  };
}
