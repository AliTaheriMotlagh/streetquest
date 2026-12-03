// Small procedural models the outings share (outing/*.ts): a speedboat with a real V-hull and a boot stripe, a jet
// ski, a banana tube, a glass-bottom boat, a dhow with a lateen sail, a dolphin, a dune buggy / desert jeep, and a
// person whose limbs can be posed (seated on a jet ski, hanging in a parasail harness, sitting in a sled…).
// Forward is −z, up is +y, sizes in metres.
import * as THREE from "three";
import type { Kit } from "./kit";

/** A hull from a deck outline: flat-topped, its bottom pulled into a V (`vee` m deep at the keel). */
function hull(k: Kit, w: number, len: number, depth: number, vee: number, cols: { top: number; stripe: number; bottom: number }) {
  const sh = new THREE.Shape();
  const hw = w / 2, back = -len * 0.45, front = len * 0.55;
  sh.moveTo(-hw * 0.96, back);
  sh.lineTo(hw * 0.96, back);
  sh.lineTo(hw, front * 0.25);
  sh.quadraticCurveTo(hw * 0.85, front * 0.8, 0, front);
  sh.quadraticCurveTo(-hw * 0.85, front * 0.8, -hw, front * 0.25);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: depth * 0.18, bevelSize: Math.min(hw, depth) * 0.12, bevelSegments: 2, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2); // shape y (forward) → −z, extrusion → up
  const p = geo.attributes.position as THREE.BufferAttribute, col: number[] = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i);
    const x = p.getX(i), z = p.getZ(i);
    // The V: the lower the vertex, the more it is pulled down at the keel line; the bow rises a little.
    const bottom = Math.max(0, 1 - y / (depth * 0.6));
    y -= bottom * vee * Math.max(0, 1 - Math.abs(x) / hw);
    y += Math.max(0, -z - len * 0.25) * 0.06;
    p.setY(i, y);
    c.setHex(y < depth * 0.22 ? cols.bottom : y < depth * 0.5 ? cols.stripe : cols.top);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(k.keep(geo), k.mat(0xffffff, { vertexColors: true, roughness: 0.35, metalness: 0.05 }));
}

/** A speedboat (parasail tow boat, tour boat): console and windshield, seats, outboard, a winch at the back. */
export function speedboat(k: Kit, o: { stripe?: number; len?: number; winch?: boolean } = {}) {
  const g = new THREE.Group(), len = o.len ?? 8.5;
  const h = hull(k, 2.7, len, 1.1, 0.55, { top: 0xf7f7f5, stripe: o.stripe ?? 0x1565c0, bottom: 0x8a1c1c });
  h.position.y = -0.35;
  g.add(h);
  const white = k.mat(0xfafafa, { roughness: 0.4 }), dark = k.mat(0x263238, { roughness: 0.35 }), seat = k.mat(0x37474f, { roughness: 0.7 });
  const console_ = k.mesh(new THREE.BoxGeometry(1.1, 0.9, 0.8), white, g);
  console_.position.set(0.35, 1.2, -0.6);
  const glass = k.mesh(new THREE.PlaneGeometry(1.2, 0.5), k.keep(new THREE.MeshPhysicalMaterial({ color: 0x9fc6d8, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.45, side: THREE.DoubleSide })), g);
  glass.position.set(0.35, 1.85, -1.05);
  glass.rotation.x = -0.5;
  for (const z of [0.6, 1.6]) {
    const s = k.mesh(new THREE.BoxGeometry(2, 0.35, 0.7), seat, g);
    s.position.set(0, 0.95, z);
  }
  const motor = k.mesh(new THREE.BoxGeometry(0.55, 0.9, 0.6), dark, g);
  motor.position.set(0, 1.0, len * 0.47);
  const leg = k.mesh(new THREE.BoxGeometry(0.18, 1.0, 0.25), dark, g);
  leg.position.set(0, 0.2, len * 0.5);
  if (o.winch) {
    const drum = k.mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 14).rotateZ(Math.PI / 2), k.mat(0xb0bec5, { metalness: 0.7, roughness: 0.3 }), g);
    drum.position.set(0, 1.35, len * 0.3);
    const deck = k.mesh(new THREE.BoxGeometry(2.4, 0.12, 1.6), k.mat(0x90a4ae, { roughness: 0.6 }), g);
    deck.position.set(0, 1.0, len * 0.32);
  }
  const flag = k.mesh(new THREE.PlaneGeometry(0.6, 0.4), k.mat(0xe53935, { side: THREE.DoubleSide }), g);
  flag.position.set(-0.9, 2.3, len * 0.4);
  const pole = k.mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 4), white, g);
  pole.position.set(-1.2, 1.6, len * 0.4);
  return { g, flag, stern: new THREE.Vector3(0, 0.3, len * 0.5), bow: new THREE.Vector3(0, 0.6, -len * 0.55) };
}

/** A jet ski: a short hull, the seat, handlebars; a rider sits on it (person() posed by the game). */
export function jetski(k: Kit, color = 0xffc107) {
  const g = new THREE.Group();
  const h = hull(k, 1.15, 3.2, 0.7, 0.3, { top: color, stripe: 0x212121, bottom: 0xfafafa });
  g.add(h);
  h.position.y = -0.25;
  const seat = k.mesh(new THREE.CapsuleGeometry(0.22, 1.1, 3, 8).rotateX(Math.PI / 2), k.mat(0x212121, { roughness: 0.6 }), g);
  seat.position.set(0, 0.62, 0.35);
  const bar = k.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6).rotateZ(Math.PI / 2), k.mat(0x424242, { metalness: 0.6, roughness: 0.3 }), g);
  bar.position.set(0, 0.95, -0.55);
  const cowl = k.mesh(new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1.4), k.mat(color, { roughness: 0.3 }), g);
  cowl.position.set(0, 0.45, -0.75);
  return { g, stern: new THREE.Vector3(0, 0.1, 1.6) };
}

/** A banana tube with handles, for three riders. */
export function banana(k: Kit) {
  const g = new THREE.Group();
  const tube = k.mesh(new THREE.CapsuleGeometry(0.42, 4.2, 6, 12).rotateX(Math.PI / 2), k.mat(0xffeb3b, { roughness: 0.45 }), g);
  tube.position.y = 0.35;
  const nose = k.mesh(new THREE.ConeGeometry(0.35, 0.9, 10).rotateX(-Math.PI / 2 - 0.5), k.mat(0xfdd835, { roughness: 0.45 }), g);
  nose.position.set(0, 0.75, -2.6);
  for (const s of [-1, 1]) {
    const side = k.mesh(new THREE.CapsuleGeometry(0.22, 3.4, 4, 8).rotateX(Math.PI / 2), k.mat(0xf9a825, { roughness: 0.5 }), g);
    side.position.set(s * 0.6, 0.18, 0.3);
  }
  return { g };
}

/** A glass-bottom boat: a wide catamaran with a shaded deck. */
export function glassBoat(k: Kit) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const h = hull(k, 1.2, 11, 1, 0.25, { top: 0xf5f5f5, stripe: 0x00838f, bottom: 0x37474f });
    h.position.set(s * 1.6, -0.3, 0);
    g.add(h);
  }
  const deck = k.mesh(new THREE.BoxGeometry(4.6, 0.25, 9), k.mat(0xeceff1, { roughness: 0.6 }), g);
  deck.position.y = 1.0;
  const roof = k.mesh(new THREE.BoxGeometry(4.4, 0.12, 6.5), k.mat(0x26a69a, { roughness: 0.5 }), g);
  roof.position.set(0, 3.1, 0.3);
  for (const x of [-2.1, 2.1]) for (const z of [-2.6, 3.2]) k.mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 6), k.mat(0xb0bec5, { metalness: 0.6 }), g).position.set(x, 2.05, z);
  return { g, stern: new THREE.Vector3(0, 0.3, 5.2) };
}

/** A wooden dhow with a lateen sail. */
export function dhow(k: Kit) {
  const g = new THREE.Group();
  const h = hull(k, 3.4, 13, 1.6, 0.7, { top: 0x8d6e4b, stripe: 0x6d4c33, bottom: 0x4e342e });
  g.add(h);
  h.position.y = -0.5;
  const mast = k.mesh(new THREE.CylinderGeometry(0.12, 0.16, 10, 6), k.mat(0x5d4037), g);
  mast.position.set(0, 5.5, -1);
  const sail = new THREE.BufferGeometry();
  sail.setAttribute("position", new THREE.Float32BufferAttribute([0, 10.5, -5.5, 0, 1.8, 3.8, 0, 2.2, -4.6], 3));
  sail.computeVertexNormals();
  k.mesh(sail, k.mat(0xf5ecd7, { side: THREE.DoubleSide, roughness: 0.9 }), g).rotation.y = 0.25;
  return { g };
}

/** A dolphin (grey back, pale belly): body, fin, tail flukes. Its nose points to −z. */
export function dolphin(k: Kit) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.5, 16, 10).scale(0.75, 0.7, 2.6);
  const p = geo.attributes.position as THREE.BufferAttribute, col: number[] = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.setHex(p.getY(i) < -0.12 ? 0xdfe6ea : 0x6f8796);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  k.mesh(geo, k.mat(0xffffff, { vertexColors: true, roughness: 0.35, metalness: 0.1 }), g);
  const fin = k.mesh(new THREE.ConeGeometry(0.18, 0.5, 4).rotateX(-0.5), k.mat(0x5f7786), g);
  fin.position.set(0, 0.42, 0.1);
  const beak = k.mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.45, 8).rotateX(Math.PI / 2), k.mat(0x6f8796), g);
  beak.position.set(0, -0.05, -1.45);
  const tail = k.mesh(new THREE.BoxGeometry(0.9, 0.05, 0.3), k.mat(0x5f7786), g);
  tail.position.set(0, 0, 1.4);
  return { g, tail };
}

/** A dune buggy (open roll cage) or a desert jeep (closed, roof rack); wheels spin with `spin(rad)`. */
export function desertCar(k: Kit, kind: "buggy" | "jeep") {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const paint = k.mat(kind === "buggy" ? 0xff6f00 : 0xeeeeee, { roughness: 0.35, metalness: 0.3 });
  const dark = k.mat(0x212121, { roughness: 0.6 });
  if (kind === "buggy") {
    k.mesh(new THREE.BoxGeometry(1.6, 0.35, 3.2), paint, body).position.y = 0.75;
    const bar = k.mat(0x37474f, { metalness: 0.7, roughness: 0.3 });
    for (const x of [-0.7, 0.7])
      for (const z of [-0.6, 0.9]) {
        const p = k.mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6), bar, body);
        p.position.set(x, 1.5, z);
      }
    k.mesh(new THREE.BoxGeometry(1.5, 0.06, 1.7), bar, body).position.set(0, 2.1, 0.15);
    k.mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), dark, body).position.set(0, 1.15, 0.6);
  } else {
    k.mesh(new THREE.BoxGeometry(1.9, 1.0, 4.4), paint, body).position.y = 1.05;
    k.mesh(new THREE.BoxGeometry(1.8, 0.8, 2.4), paint, body).position.set(0, 1.9, 0.4);
    const glass = k.mat(0x37474f, { roughness: 0.1, metalness: 0.6 });
    k.mesh(new THREE.BoxGeometry(1.82, 0.55, 2.2), glass, body).position.set(0, 1.95, 0.4);
    k.mesh(new THREE.BoxGeometry(1.6, 0.12, 2), dark, body).position.set(0, 2.4, 0.4);
    k.mesh(new THREE.BoxGeometry(1.95, 0.25, 0.2), dark, body).position.set(0, 0.75, -2.25);
    const lamp = k.mat(0xfff8e1, { emissive: 0xfff3c4, emissiveIntensity: 1.5 });
    for (const x of [-0.65, 0.65]) k.mesh(new THREE.CircleGeometry(0.14, 12), lamp, body).position.set(x, 1.15, -2.21);
  }
  const wheelGeo = k.keep(new THREE.CylinderGeometry(kind === "buggy" ? 0.5 : 0.45, kind === "buggy" ? 0.5 : 0.45, kind === "buggy" ? 0.42 : 0.32, 14).rotateZ(Math.PI / 2));
  const tyre = k.mat(0x1b1b1b, { roughness: 0.95 });
  const wheels = [
    [-0.95, -1.25],
    [0.95, -1.25],
    [-0.95, 1.35],
    [0.95, 1.35],
  ].map(([x, z]) => {
    const w = new THREE.Mesh(wheelGeo, tyre);
    w.position.set(x! * (kind === "buggy" ? 1.05 : 1), kind === "buggy" ? 0.5 : 0.45, z!);
    g.add(w);
    return w;
  });
  return { g, body, wheels, spin: (a: number) => wheels.forEach((w) => (w.rotation.x = a)) };
}

export type Person = { g: THREE.Group; torso: THREE.Object3D; head: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D };
/**
 * A person standing 1.75 m (feet at y 0): a torso (with a life jacket if `vest`), head (helmet or hair), arms and
 * legs hung from shoulders and hips so a game can swing them (rotation.x forward, .z sideways).
 */
export function person(k: Kit, o: { shirt?: number; pants?: number; skin?: number; vest?: number | null; helmet?: number | null; hair?: number } = {}): Person {
  const g = new THREE.Group();
  const skin = k.mat(o.skin ?? 0xd9a77c, { roughness: 0.7 }), shirt = k.mat(o.shirt ?? 0x1e88e5, { roughness: 0.8 }), pants = k.mat(o.pants ?? 0x263238, { roughness: 0.85 });
  const torso = k.mesh(new THREE.CapsuleGeometry(0.19, 0.45, 4, 10), shirt, g);
  torso.position.y = 1.18;
  if (o.vest !== null) {
    const vest = k.mesh(new THREE.CapsuleGeometry(0.215, 0.3, 4, 10), k.mat(o.vest ?? 0xff6d00, { roughness: 0.6 }), torso);
    vest.position.y = 0.05;
  }
  const head = new THREE.Group();
  head.position.y = 1.62;
  g.add(head);
  k.mesh(new THREE.SphereGeometry(0.12, 14, 10), skin, head).position.y = 0.02;
  if (o.helmet != null) k.mesh(new THREE.SphereGeometry(0.135, 14, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), k.mat(o.helmet, { roughness: 0.3 }), head).position.y = 0.04;
  else k.mesh(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), k.mat(o.hair ?? 0x2b1d14, { roughness: 0.9 }), head).position.set(0, 0.05, 0.01);
  const limb = (r: number, l: number, m: THREE.Material, x: number, y: number) => {
    const j = new THREE.Group();
    j.position.set(x, y, 0);
    g.add(j);
    k.mesh(new THREE.CapsuleGeometry(r, l, 3, 8), m, j).position.y = -l / 2 - r;
    return j;
  };
  const armL = limb(0.055, 0.5, skin, -0.27, 1.42), armR = limb(0.055, 0.5, skin, 0.27, 1.42);
  const legL = limb(0.075, 0.68, pants, -0.1, 0.9), legR = limb(0.075, 0.68, pants, 0.1, 0.9);
  return { g, torso, head, armL, armR, legL, legR };
}
/** Pose: sitting (thighs forward), hands forward on a bar. A positive x-rotation swings a limb forward (−z). */
export function seat(p: Person, hands = 1.2) {
  p.legL.rotation.x = p.legR.rotation.x = 1.35;
  p.armL.rotation.x = p.armR.rotation.x = hands;
}
