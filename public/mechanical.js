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
  const rubber = new THREE.MeshStandardMaterial({ color: 0x171d27, metalness: .12, roughness: .72 });
  const floor = new THREE.GridHelper(12, 24, 0x31516c, 0x172638);
  floor.position.y = -1.35; group.add(floor);

  // Every rotating component now uses the same X-axis shaft convention.
  function cylinderX(radius, length, material, segments = 32) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, segments), material);
    mesh.rotation.z = Math.PI / 2;
    return mesh;
  }

  function gearMesh(radius = .62) {
    const gear = new THREE.Group();
    gear.add(cylinderX(radius * .82, .18, metal, 48));
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI * 2 / 20;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(.2, .19, .17), metal);
      tooth.position.set(0, Math.cos(a) * radius * .91, Math.sin(a) * radius * .91);
      tooth.rotation.x = a;
      gear.add(tooth);
    }
    // The raised hub is the actual mounting interface for a shaft.
    gear.add(cylinderX(.22, .42, accent, 32));
    return gear;
  }

  function bearingMesh() {
    const bearing = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.TorusGeometry(.48, .115, 16, 48), metal);
    outer.rotation.y = Math.PI / 2;
    bearing.add(outer);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(.245, .075, 14, 40), accent);
    inner.rotation.y = Math.PI / 2;
    bearing.add(inner);
    const ballGeo = new THREE.SphereGeometry(.075, 14, 12);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 2 / 10;
      const ball = new THREE.Mesh(ballGeo, metal);
      ball.position.set(0, Math.cos(a) * .36, Math.sin(a) * .36);
      bearing.add(ball);
    }
    return bearing;
  }

  function make(type) {
    const root = new THREE.Group();
    let rotor = null;
    if (type === 'gear') {
      rotor = gearMesh(); root.add(rotor);
    } else if (type === 'shaft') {
      rotor = new THREE.Group();
      rotor.add(cylinderX(.105, 2.25, metal, 24));
      // A longitudinal keyway makes shaft rotation visibly readable.
      const shaftKey = new THREE.Mesh(new THREE.BoxGeometry(1.75, .025, .035), accent);
      shaftKey.position.set(0, .112, 0);
      rotor.add(shaftKey);
      rotor.add(cylinderX(.17, .22, accent, 24));
      root.add(rotor);
    } else if (type === 'bearing') {
      // A bearing is a stationary outer race with an inner race and rolling elements.
      root.add(bearingMesh());
    } else if (type === 'motor') {
      const casing = cylinderX(.43, 1.05, dark, 40);
      root.add(casing);
      // End caps and cooling ribs make the motor body read as a motor, not a loose cylinder.
      root.add(cylinderX(.445, .09, metal, 40)).position.x = -.53;
      root.add(cylinderX(.445, .09, metal, 40)).position.x = .53;
      for (let i = 0; i < 10; i++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(.72, .045, .045), metal);
        const a = i * Math.PI * 2 / 10;
        rib.position.set(0, Math.cos(a) * .42, Math.sin(a) * .42);
        rib.rotation.x = a;
        root.add(rib);
      }
      rotor = new THREE.Group();
      // Output shaft protrudes from the drive end and physically meets the driven hub.
      rotor.add(cylinderX(.115, 1.55, accent, 24)).position.x = .85;
      rotor.add(cylinderX(.19, .14, metal, 24)).position.x = 1.38;
      // Contrasting radial index mark shows the motor output shaft turning.
      const motorIndex = new THREE.Mesh(new THREE.BoxGeometry(.72, .035, .045), 0);
      motorIndex.material = accent;
      motorIndex.position.set(.88, .135, 0);
      rotor.add(motorIndex);
      root.add(rotor);
    } else if (type === 'pulley') {
      rotor = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.55, .12, 16, 48), metal);
      rim.rotation.y = Math.PI / 2; rotor.add(rim);
      rotor.add(cylinderX(.2, .32, accent, 32));
      const web = cylinderX(.42, .12, dark, 40); rotor.add(web);
      // Six radial spokes make pulley rotation obvious instead of appearing static.
      for (let i = 0; i < 6; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(.055, .42, .055), accent);
        const angle = i * Math.PI / 3;
        spoke.position.set(0, Math.cos(angle) * .23, Math.sin(angle) * .23);
        spoke.rotation.x = -angle;
        rotor.add(spoke);
      }
      root.add(rotor);
    }
    return { root, rotor, axis: 'x' };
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

    // Build a sensible starter assembly automatically as matching parts are added:
    // motor + gear share the output shaft; a bearing is placed as a shaft support.
    const existing = [...parts.values()].filter(p => p !== part);
    let mate = null;
    if (type === 'gear') mate = existing.find(p => p.type === 'motor') || existing.find(p => p.type === 'shaft');
    else if (type === 'motor') mate = existing.find(p => p.type === 'gear') || existing.find(p => p.type === 'shaft');
    else if (type === 'bearing') mate = existing.find(p => p.type === 'shaft') || existing.find(p => p.type === 'gear') || existing.find(p => p.type === 'motor');
    else if (type === 'shaft') mate = existing.find(p => p.type === 'motor') || existing.find(p => p.type === 'gear');
    if (mate) connect(mate.id, part.id);
    return part;
  }

  function isBearing(part) { return part.type === 'bearing'; }

  function positionJoint(A, B) {
    const a = A.root.position, b = B.root.position;
    // Gear teeth mesh on parallel X axes, with their pitch circles tangent.
    if (A.type === 'gear' && B.type === 'gear') {
      b.set(a.x, a.y + 1.20, a.z);
      return;
    }
    // Bearings are supports: their bore is centered on the shaft, never used as a drive link.
    if (isBearing(A) || isBearing(B)) {
      const bearing = isBearing(A) ? A : B;
      const supported = bearing === A ? B : A;
      if (supported.type === 'shaft') {
        bearing.root.position.copy(supported.root.position);
      } else if (supported.type === 'motor') {
        bearing.root.position.set(supported.root.position.x + 1.92, supported.root.position.y, supported.root.position.z);
      } else if (supported.type === 'gear') {
        bearing.root.position.set(supported.root.position.x + .62, supported.root.position.y, supported.root.position.z);
      } else {
        bearing.root.position.copy(supported.root.position);
      }
      return;
    }
    // A gear is mounted concentrically on a shaft; motor couplings are coaxial.
    if (A.type === 'gear' && B.type === 'shaft' || A.type === 'shaft' && B.type === 'gear') {
      const shaft = A.type === 'shaft' ? A : B;
      const gear = shaft === A ? B : A;
      gear.root.position.set(shaft.root.position.x + .58, shaft.root.position.y, shaft.root.position.z);
      return;
    }
    if (A.type === 'pulley' && B.type === 'pulley') {
      b.set(a.x, a.y + 1.42, a.z);
      return;
    }
    const motor = A.type === 'motor' ? A : B.type === 'motor' ? B : null;
    if (motor) {
      const driven = motor === A ? B : A;
      driven.root.position.set(motor.root.position.x + 1.38,
        motor.root.position.y, motor.root.position.z);
      return;
    }
    // Default shaft/coupling joint: align the X axes and bring hubs together.
    b.set(a.x + 1.2, a.y, a.z);
  }

  function ratioFor(a, b) {
    if (a.type === 'gear' && b.type === 'gear') return -1;
    return 1;
  }

  function connect(a, b) {
    const A = parts.get(a), B = parts.get(b);
    if (!A || !B || A === B ||
        links.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a))) return false;
    positionJoint(A, B);
    const support = isBearing(A) || isBearing(B);
    const jointType = support ? 'bearing-support' :
      A.type === 'gear' && B.type === 'gear' ? 'gear-mesh' :
      A.type === 'pulley' && B.type === 'pulley' ? 'belt-drive' : 'shaft-coupling';
    // Connections are represented by physically aligned component geometry, not floating lines.
    links.push({ a, b, support, jointType, ratio: support ? 0 : ratioFor(A, B) });
    return true;
  }

  function removePart(id) {
    const part = parts.get(id);
    if (!part) return false;
    group.remove(part.root);
    part.root.traverse(o => {
      o.geometry?.dispose?.();
    });
    for (let i = links.length - 1; i >= 0; i--) {
      if (links[i].a === id || links[i].b === id) links.splice(i, 1);
    }
    parts.delete(id);
    return true;
  }

  function clearAll() {
    running = false;
    for (const id of [...parts.keys()]) removePart(id);
    serial = 0;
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
    for (const seed of [...parts.values()].filter(p => p.rotor)) {
      if (!visited.has(seed.id)) walkAssembly(seed);
    }
    return motion;
  }

  function update(dt) {
    if (!running) return;
    const motion = buildMotionMap();
    const baseAngularSpeed = targetRPM * Math.PI * 2 / 60;
    for (const part of parts.values()) {
      if (!part.rotor) continue;
      const ratio = motion.get(part.id) ?? 0;
      part.rpm = targetRPM * ratio;
      if (ratio !== 0) {
        part.phase += baseAngularSpeed * ratio * dt;
        part.rotor.rotation.x = part.phase;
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
    group, addPart, connect, removePart, clearAll, test, setSpeed, metrics, update, list,
    get running() { return running; },
    get connectionCount() { return links.length; }
  };
}
