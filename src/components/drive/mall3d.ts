// A shopping mall in 3D (the HUD is MallScreen.tsx; the rules — layout, walking, escalators, the Haft-sin hunt — are
// pure, in lib/mall.ts). Like a store's room (interior3d.ts) and the outings (sea3d.ts) it is its own world, drawn
// instead of the city while it's open (Drive's `mall` branch).
//
// The look: a long atrium two storeys high under a barrel-vaulted glass roof, sunlight falling through it in shafts
// with dust in the air, a polished marble floor that shines with the light of the shop windows, an inlaid
// eight-pointed-star medallion round a tiled fountain under a mirror-work (aineh-kari) dome with a chandelier, palms,
// the season's banners (Yalda's pomegranates in December), lightbox posters of Isfahan, Kish, Persepolis and Yazd in
// the entrance hall, a medallion carpet and a tiled iwan at the far end (in Kish: the Persian Gulf and the Greek ship
// in it). Every shop is lit inside and shows its trade's goods behind glass under a lit sign — the real stores
// round here first. Shoppers (the street's people models) wander and stop at the windows.
//
// You walk in first person: the stick (or WASD / arrows), drag to look, tap a shop or the floor to walk there, ride
// the escalators. Cheap: everything still is merged by material (~40 draw calls), no shadows; the lite tier drops the
// environment map, the dust and most particles.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  END, ESC_TIME, FLOOR_H, FRONT_W, HAFTSIN, HALF, HINTS, VOID_X, escalatorAt, frontAt, hideHaftSin, mallLayout, mallSeason, moveIn, nearestLeft, randomSpot, rideAt, startHunt, steerTo,
  stepHunt, walkable, waypoint, type Escalator, type Front, type HuntItem, type HuntState, type MallLayout, type MallStoreIn, type Pos,
} from "@/lib/mall";
import * as art from "./mall/art";
import { Merger, Shapes, at, bench, escalator, haftsinThing, palm, shopGoods } from "./mall/props";
import { outingSound, type OutingSound } from "./outing/sound";
import { loadPeople, PersonModel, TINT_COUNT, type PersonTemplate } from "./peopleModels";

export type MallSpec = { id: string; name: string; kish: boolean; stores: MallStoreIn[]; at: { lat: number; lng: number }; lite: boolean; seed?: number };
export type MallInput = { ax: number; ay: number; fwd: boolean; back: boolean; left: boolean; right: boolean; turnL: boolean; turnR: boolean; run: boolean };
export const NO_MALL_INPUT: MallInput = { ax: 0, ay: 0, fwd: false, back: false, left: false, right: false, turnL: false, turnR: false, run: false };
/** What the HUD shows (read a few times a second). */
export type MallView = { floor: 0 | 1; riding: boolean; walking: boolean; front: Front | null; hunt: HuntState | null; hints: number; hinting: boolean; goal: Front | null };
export type MallTap = { kind: "front"; front: Front } | { kind: "item" } | { kind: "floor" } | null;

const EYE = 1.62, WALK = 1.7, RUN = 3.3, AUTO = 2.2;
/** How deep a shop is behind its front (m), and the radius of the mirror-work dome. */
const DEPTH = 5, DOME = 4.4;
/** Where the sun comes from (through the glass roof). */
const SUN = new THREE.Vector3(0.38, -1, 0.22).normalize();

const SKY_VS = `varying vec3 vDir; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; gl_Position.z = gl_Position.w; }`;
const SKY_FS = `uniform vec3 uTop; uniform vec3 uHor; varying vec3 vDir;
void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0); vec3 c = mix(uHor, uTop, pow(h, 0.5)); float s = max(dot(d, -normalize(vec3(${SUN.x}, ${SUN.y}, ${SUN.z}))), 0.0); c += vec3(1.0, 0.92, 0.75) * (pow(s, 600.0) * 8.0 + pow(s, 12.0) * 0.35); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

type Shopper = { p: PersonModel; pos: Pos; to: Pos; wait: number; speed: number; side: 1 | -1; stuck: number; yaw: number; face: number | null };
type Item = { g: THREE.Group; glow: THREE.Sprite; i: number; gone: number };
type Particle = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; t0: number };

export class Mall {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.08, 700);
  readonly layout: MallLayout;
  input: MallInput = { ...NO_MALL_INPUT };
  /** Where I stand. */
  p: Pos;
  yaw: number;
  pitch = -0.03;
  /** Not moving (a store's room is open over it, or the intro card is up). */
  paused = true;
  hunt: HuntState | null = null;
  items: HuntItem[] = [];
  hints = 0;
  onFound: ((i: number) => void) | null = null;
  onHuntEnd: ((h: HuntState) => void) | null = null;
  private y = 0;
  private time = 0;
  private bob = 0;
  private ride: { e: Escalator; u: number } | null = null;
  private goal: { pos: Pos; front: Front | null; item: number } | null = null;
  private side: 1 | -1 = 1;
  private stuck = 0;
  private hintT = 0;
  private looked = 0;
  private trash: { dispose(): void }[] = [];
  private S = new Shapes();
  private env: THREE.WebGLRenderTarget | null = null;
  private sound: OutingSound | null = null;
  private disposed = false;
  private shoppers: Shopper[] = [];
  private proxies: THREE.Mesh[] = [];
  private itemsG: Item[] = [];
  private tableThings: THREE.Object3D[] = [];
  private steps: THREE.Texture | null = null;
  private ripples: THREE.Mesh[] = [];
  private spray: { pts: THREE.Points; list: Particle[] } | null = null;
  private dust: THREE.Points | null = null;
  private shaftMat: THREE.MeshBasicMaterial | null = null;
  private ray = new THREE.Raycaster();
  private v = new THREE.Vector3();
  private rand: () => number;
  private glowTex: THREE.Texture | null = null;
  private solidMat: THREE.Material | null = null;

  constructor(readonly spec: MallSpec, renderer: THREE.WebGLRenderer | null = null) {
    this.layout = mallLayout(spec.stores, spec.at, spec.seed ?? 1);
    this.rand = art.rnd((spec.seed ?? 1) * 31 + 7);
    this.p = { x: this.layout.spawn.x, z: this.layout.spawn.z, floor: 0 };
    this.yaw = this.layout.spawn.yaw;
    this.camera.rotation.order = "YXZ";
    this.build(renderer);
    this.placeCamera();
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.trash.push(x);
    return x;
  }
  private add(geo: THREE.BufferGeometry | null, mat: THREE.Material, parent: THREE.Object3D = this.scene) {
    if (!geo) return null;
    const m = new THREE.Mesh(this.keep(geo), mat);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    parent.add(m);
    return m;
  }

  // ------------------------------------------------------------------ building
  private build(renderer: THREE.WebGLRenderer | null) {
    const { lite, kish } = this.spec, L = this.layout, S = this.S, M = new Merger();
    const sc = this.scene;
    // Light: warm sky light, the sun through the roof, a room environment for the shine (not on weak phones).
    sc.add(new THREE.HemisphereLight(0xfff1dc, 0x6f6252, lite ? 1.25 : 0.75));
    const sun = new THREE.DirectionalLight(0xffe9c8, lite ? 0.8 : 1.0);
    sun.position.set(-SUN.x * 50, 60, -SUN.z * 50 - L.len / 2);
    sun.target.position.set(0, 0, -L.len / 2);
    sc.add(sun, sun.target);
    if (renderer && !lite) {
      const pm = new THREE.PMREMGenerator(renderer);
      this.env = pm.fromScene(new RoomEnvironment(), 0.04);
      pm.dispose();
      sc.environment = this.env.texture;
      sc.environmentIntensity = 0.4;
    }
    sc.fog = new THREE.Fog(0xf2e6d2, 35, 150);
    const sky = new THREE.Mesh(this.keep(new THREE.SphereGeometry(400, 24, 12)), this.keep(new THREE.ShaderMaterial({ uniforms: { uTop: { value: new THREE.Color(0x3d86d6) }, uHor: { value: new THREE.Color(0xdcefff) } }, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false })));
    sky.position.set(0, 0, -L.len / 2);
    sky.frustumCulled = false;
    sc.add(sky);

    const tex = {
      marble: this.keep(art.marbleTex(lite)),
      tile: this.keep(art.tileTex(lite)),
      carpet: this.keep(art.carpetTex(lite)),
      glow: this.keep(art.glowTex()),
      shaft: this.keep(art.shaftTex()),
      termeh: this.keep(art.termehTex()),
    };
    const mat = {
      solid: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })),
      stone: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 })),
      metal: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: lite ? 0.3 : 0.85, roughness: 0.32 })),
      leaf: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })),
      glow: this.keep(new THREE.MeshBasicMaterial({ vertexColors: true })),
      glass: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xcfe6ee, transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide })),
      carpet: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.carpet, roughness: 0.95 })),
      tile: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.tile, roughness: 0.3, side: THREE.DoubleSide })),
      // The env map is a bright white room: mirrored at full strength it washed the marble out to plain white.
      floor: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.marble, roughness: lite ? 0.45 : 0.2, envMapIntensity: 0.3 })),
      pool: this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, map: tex.shaft, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })),
      termeh: this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.termeh, roughness: 0.85 })),
    };
    this.glowTex = tex.glow;
    this.solidMat = mat.solid;
    this.shaftMat = this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, map: tex.shaft, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));

    const H2 = FLOOR_H * 2, len = L.len, far = L.voidZ[0], near = L.voidZ[1], fz = L.fountain.z;
    const CREAM = 0xefe5d3, WHITE = 0xf7f3ec, DARK = 0x23252b, GOLD = 0xc9a24a;
    const B = (key: string, col: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, k = 1) => M.add(key, S.box, col, at(x, y, z, 0, w, h, d), k);
    const floorPlane = (x0: number, x1: number, z0: number, z1: number, y: number) => M.add("floor", S.plane, 0xffffff, at((x0 + x1) / 2, y, (z0 + z1) / 2, 0, x1 - x0, z1 - z0, 1, -Math.PI / 2));
    /** A tiled strip, its tile pattern ~0.6 m (u along, v up). */
    const tiles = (geoW: number, geoH: number, m: THREE.Matrix4) => {
      const g = S.plane.clone();
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (geoW / 0.6), uv.getY(i) * (geoH / 0.6));
      M.add("tile", g, 0xffffff, m.multiply(new THREE.Matrix4().makeScale(geoW, geoH, 1)));
      g.dispose();
    };

    // -- floors: the ground floor, the upper floor round the open middle (the bridge by the escalators, the side
    // galleries, the strip at the far end), each a slab with its underside and edge.
    floorPlane(-HALF, HALF, -len, 0, 0);
    // Dark stone bands inlaid along the walkways and across at every column (marble halls read as stone, not white).
    for (const s of [-1, 1]) {
      M.add("stone", S.box, 0x5a4636, at(s * (VOID_X + 0.9), 0.002, -len / 2, 0, 0.35, 0.006, len));
      M.add("stone", S.box, 0x5a4636, at(s * (VOID_X + 0.9), FLOOR_H + 0.002, (-len + near) / 2, 0, 0.35, 0.006, near + len));
    }
    for (const c of L.columns) if (c.x < 0 && Math.abs(c.z - fz) > 8) M.add("stone", S.box, 0x5a4636, at(0, 0.002, c.z, 0, HALF * 2, 0.006, 0.25));
    const up: [number, number, number, number][] = [
      [-HALF, HALF, near, -END],
      [-HALF, -VOID_X, -len, near],
      [VOID_X, HALF, -len, near],
      [-VOID_X, VOID_X, -len, far],
    ];
    for (const [x0, x1, z0, z1] of up) {
      floorPlane(x0, x1, z0, z1, FLOOR_H);
      B("solid", WHITE, (x0 + x1) / 2, FLOOR_H - 0.22, (z0 + z1) / 2, x1 - x0, 0.42, z1 - z0);
    }
    // The slab's edges round the open middle: a white fascia, a warm LED line under it, a glass rail with a handrail.
    const edge = (x0: number, z0: number, x1: number, z1: number) => {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = Math.abs(x1 - x0), lz = Math.abs(z1 - z0), w = Math.max(lx, 0.06), d = Math.max(lz, 0.06);
      B("solid", WHITE, cx, FLOOR_H - 0.25, cz, w + 0.04, 0.55, d + 0.04);
      B("glow", 0xffd9a0, cx, FLOOR_H - 0.53, cz, w, 0.03, d, 2.2);
      B("glass", 0xffffff, cx, FLOOR_H + 0.55, cz, w, 1.05, d);
      B("metal", 0xb8a27a, cx, FLOOR_H + 1.1, cz, w + 0.02, 0.06, d + 0.02);
    };
    edge(-VOID_X, far, -VOID_X, near);
    edge(VOID_X, far, VOID_X, near);
    edge(-VOID_X, far, VOID_X, far);
    edge(-VOID_X, near, -2.3, near);
    edge(2.3, near, VOID_X, near);
    edge(-HALF, -END, HALF, -END);
    // Downlights under the galleries and in the upper ceiling.
    for (let z = -END - 1.5; z > -len + 1; z -= 2.6)
      for (const s of [-1, 1]) {
        if (z < near) M.add("glow", S.cyl16, 0xfff1d6, at(s * (VOID_X + (HALF - VOID_X) / 2 + 0.6), FLOOR_H - 0.44, z, 0, 0.26, 0.02, 0.26), 2.4);
        M.add("glow", S.cyl16, 0xfff1d6, at(s * (VOID_X + (HALF - VOID_X) / 2 + 0.6), H2 - 0.02, z, 0, 0.26, 0.02, 0.26), 2.4);
      }
    // The ceiling over the galleries and the entrance hall's sides.
    for (const s of [-1, 1]) B("solid", WHITE, s * (VOID_X + HALF) / 2, H2 + 0.1, -len / 2, HALF - VOID_X, 0.2, len);

    // -- the walls: the side walls where there are no shops (the entrance hall, the far end), the far wall, the doors.
    for (const s of [-1, 1]) {
      B("solid", CREAM, s * (HALF + 0.1), FLOOR_H, -END / 2, 0.2, H2, END);
      B("solid", CREAM, s * (HALF + 0.1), FLOOR_H, -len + END / 2, 0.2, H2, END);
      tiles(END, 0.7, at(s * (HALF - 0.005), FLOOR_H + 0.1, -END / 2, -s * Math.PI / 2));
      tiles(END, 0.5, at(s * (HALF - 0.005), 0.25, -len + END / 2, -s * Math.PI / 2));
      tiles(END, 0.5, at(s * (HALF - 0.005), FLOOR_H + 0.25, -len + END / 2, -s * Math.PI / 2));
    }
    // The far wall: wood panels below with the carpet, above them the tiled iwan.
    B("solid", 0x6b4a2f, 0, FLOOR_H / 2, -len - 0.1, HALF * 2, FLOOR_H, 0.2);
    B("solid", CREAM, 0, FLOOR_H * 1.5, -len - 0.1, HALF * 2, FLOOR_H, 0.2);
    M.add("carpet", S.plane, 0xffffff, at(0, 2.75, -len + 0.02, 0, 3.1, 4.6, 1));
    for (const s of [-1, 1]) M.add("glow", S.box, 0xffe2b0, at(s * 2.0, 4.9, -len + 0.15, 0, 0.5, 0.08, 0.12), 2);
    const arch = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(7.8, 5.2)), this.keep(new THREE.MeshStandardMaterial({ map: this.keep(art.archTex(lite, kish, { welcome: "خوش آمدید", gulf: "خلیج فارس" })), roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.25 })));
    arch.material.emissiveMap = arch.material.map;
    arch.position.set(0, FLOOR_H + 2.75, -len + 0.02);
    sc.add(arch);
    // The doors: a glass wall in a steel grid, daylight beyond, the mall's name over them.
    B("glass", 0xffffff, 0, FLOOR_H, 0.02, HALF * 2, H2, 0.04);
    for (let x = -HALF; x <= HALF + 0.01; x += 2.4) B("metal", 0x3a3d42, x, FLOOR_H, 0.02, 0.1, H2, 0.12);
    for (const y of [0.05, 3.0, FLOOR_H + 0.4, H2 - 0.05]) B("metal", 0x3a3d42, 0, y, 0.02, HALF * 2, 0.1, 0.12);
    const out = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(HALF * 2 + 14, H2 + 6)), this.keep(new THREE.MeshBasicMaterial({ map: this.keep(art.outsideTex(lite, kish)), fog: false })));
    out.material.color.setScalar(1.35);
    out.position.set(0, H2 / 2 + 1, 4.5);
    sc.add(out);
    floorPlane(-HALF - 7, HALF + 7, 0, 4.5, -0.02);
    const name = this.keep(art.canvasTex(1024, 160, (g, w, h) => {
      g.fillStyle = "#14161c";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#c9a24a";
      g.fillRect(0, h - 8, w, 8);
      g.font = `800 ${h * 0.5}px ${art.FONT}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.direction = /[֐-ࣿ]/.test(this.spec.name) ? "rtl" : "ltr";
      g.fillStyle = "#fff3d6";
      g.fillText(`🛍️ ${this.spec.name}`, w / 2, h * 0.48, w - 40);
    }));
    const nameM = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(9, 1.4)), this.keep(new THREE.MeshBasicMaterial({ map: name })));
    nameM.material.color.setScalar(1.4);
    nameM.rotation.y = Math.PI;
    nameM.position.set(0, FLOOR_H + 1.6, -0.25);
    sc.add(nameM);
    // A welcome sign facing you as you come in hangs over the entrance hall.
    const welcome = nameM.clone();
    welcome.rotation.y = 0;
    welcome.position.set(0, FLOOR_H + 2.4, -END + 0.3);
    welcome.scale.setScalar(0.8);
    sc.add(welcome);

    // -- the entrance hall's lightbox posters of Iran.
    const kinds: art.PosterKind[] = kish ? ["kish", "isfahan", "persepolis", "yazd"] : ["isfahan", "persepolis", "kish", "yazd"];
    kinds.forEach((k, i) => {
      const s = i < 2 ? -1 : 1, z = i % 2 ? -7.2 : -3.4;
      const pm = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(1.7, 2.55)), this.keep(new THREE.MeshBasicMaterial({ map: this.keep(art.posterTex(lite, k)) })));
      pm.material.color.setScalar(1.2);
      pm.position.set(s * (HALF - 0.08), 2.05, z);
      pm.rotation.y = -s * Math.PI / 2;
      sc.add(pm);
      B("metal", 0x2a2c31, s * (HALF - 0.04), 2.05, z, 0.06, 2.75, 1.9);
      M.add("pool", S.plane, 0xfff0d8, at(s * (HALF - 1.6), 0.012, z, -s * Math.PI / 2, 1.8, 3, 1, -Math.PI / 2), 0.3);
    });

    // -- the columns along the open middle, cream stone with gold rings.
    for (const c of L.columns) {
      M.add("stone", S.cyl16, CREAM, at(c.x, FLOOR_H, c.z, 0, c.r * 2, H2, c.r * 2));
      for (const y of [0.1, FLOOR_H - 0.6, H2 - 0.15]) M.add("metal", S.cyl16, GOLD, at(c.x, y, c.z, 0, c.r * 2 + 0.08, 0.14, c.r * 2 + 0.08));
    }

    // -- the glass roof: a barrel vault over the open middle on steel ribs, cut round the dome over the fountain.
    const rise = 3, half = VOID_X, R = (half * half + rise * rise) / (2 * rise), cy = H2 + rise - R, th = Math.asin(half / R);
    const gap: [number, number] = [fz - DOME - 0.6, fz + DOME + 0.6];
    const vault = (z0: number, z1: number) => {
      const segs = 14, pos: number[] = [], idx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const a = -th + (2 * th * i) / segs, x = R * Math.sin(a), y = cy + R * Math.cos(a);
        pos.push(x, y, z0, x, y, z1);
        if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      M.add("glass", g, 0xffffff);
      g.dispose();
    };
    vault(gap[1], 0);
    vault(-len, gap[0]);
    const rib = this.keep(new THREE.TorusGeometry(R, 0.07, 4, 18, 2 * th));
    for (let z = 0; z > -len - 0.01; z -= 3.2) {
      if (z < gap[1] && z > gap[0]) continue;
      M.add("metal", rib, 0xe8e8e8, at(0, cy, z, 0, 1, 1, 1, 0, Math.PI / 2 - th));
    }
    for (let i = 1; i < 6; i++) {
      const a = -th + (2 * th * i) / 6;
      for (const [z0, z1] of [[gap[1], 0], [-len, gap[0]]]) M.add("metal", S.box, 0xe8e8e8, at(R * Math.sin(a), cy + R * Math.cos(a), (z0 + z1) / 2, 0, 0.06, 0.06, z1 - z0));
    }
    // The flat ceiling round the dome, a gold ring at its foot, the dome itself (mirror-work), the chandelier.
    const ring = new THREE.Shape();
    ring.moveTo(-half, gap[0]);
    ring.lineTo(half, gap[0]);
    ring.lineTo(half, gap[1]);
    ring.lineTo(-half, gap[1]);
    const hole = new THREE.Path();
    hole.absarc(0, fz, DOME, 0, Math.PI * 2, true);
    ring.holes.push(hole);
    const ringG = new THREE.ShapeGeometry(ring, 32);
    ringG.rotateX(Math.PI / 2);
    ringG.translate(0, H2 + 0.02, 0);
    M.add("solid", ringG, WHITE);
    ringG.dispose();
    M.add("metal", this.keep(new THREE.TorusGeometry(DOME, 0.12, 6, 48)), GOLD, at(0, H2, fz, 0, 1, 1, 1, Math.PI / 2));
    const domeTex = this.keep(art.tileTex(lite));
    domeTex.repeat.set(16, 5);
    const dome = new THREE.Mesh(
      this.keep(new THREE.SphereGeometry(DOME, lite ? 20 : 36, lite ? 8 : 14, 0, Math.PI * 2, 0, Math.PI / 2)),
      this.keep(new THREE.MeshStandardMaterial({ map: domeTex, emissive: 0xffffff, emissiveMap: domeTex, emissiveIntensity: 0.35, metalness: lite ? 0.2 : 0.75, roughness: 0.18, flatShading: true, side: THREE.BackSide })),
    );
    dome.position.set(0, H2, fz);
    sc.add(dome);
    B("metal", GOLD, 0, H2 + DOME - 1.9, fz, 0.05, 3.8, 0.05);
    for (const [r0, y, n] of [[1.5, 7.9, 18], [1.05, 8.5, 13], [0.6, 9.1, 8]] as const) {
      M.add("metal", this.keep(new THREE.TorusGeometry(r0, 0.03, 4, 32)), GOLD, at(0, y, fz, 0, 1, 1, 1, Math.PI / 2));
      for (let i = 0; i < n; i++) M.add("glow", S.ball, 0xffe0a8, at(Math.cos((i / n) * Math.PI * 2) * r0, y - 0.1, fz + Math.sin((i / n) * Math.PI * 2) * r0, 0, 0.13, 0.17, 0.13), 3);
    }
    if (!lite) {
      const pl = new THREE.PointLight(0xffd9a0, 30, 16, 2);
      pl.position.set(0, 8.3, fz);
      sc.add(pl);
    }

    // -- the shops: lit inside, goods behind glass, a sign over each, their light on the floor.
    const signs = art.signAtlas(lite, L.fronts.map((f) => ({ name: f.shop.name, emoji: f.shop.emoji, color: f.shop.color })));
    const signMat = this.keep(new THREE.MeshBasicMaterial({ map: this.keep(signs.tex) }));
    signMat.color.setScalar(1.5);
    const signGeos: THREE.BufferGeometry[] = [];
    for (const f of L.fronts) {
      const s = f.side, y0 = f.floor * FLOOR_H, z = f.z, w = FRONT_W - 0.6, hIn = FLOOR_H - 0.6, col = new THREE.Color(f.shop.color);
      const wall = col.clone().lerp(new THREE.Color(0xfff4e0), 0.5), inside = s * (HALF + DEPTH / 2);
      B("solid", f.i % 3 ? 0xd8c4a4 : 0xbfc3c9, inside, y0 + 0.02, z, DEPTH, 0.04, w);
      M.add("glow", S.plane, wall, at(s * (HALF + DEPTH - 0.02), y0 + hIn / 2, z, -s * Math.PI / 2, w, hIn, 1), 0.55);
      for (const e of [-1, 1]) B("solid", 0xcfc6b8, inside, y0 + hIn / 2, z + e * (w / 2), DEPTH, hIn, 0.08);
      B("solid", WHITE, inside, y0 + hIn + 0.03, z, DEPTH, 0.06, w);
      for (const dz of [-w / 4, w / 4]) B("glow", 0xfff6e6, inside, y0 + hIn - 0.01, z + dz, DEPTH * 0.7, 0.02, 0.3, 2.2);
      shopGoods(M, S, f.shop.cls, f.shop.color, w, DEPTH, at(s * HALF, y0, z, s * Math.PI / 2), f.i * 13 + 5);
      // The front: stone pilasters, a dark fascia with the sign, glass either side of the open door, a steel frame.
      for (const e of [-1, 1]) B("stone", CREAM, s * (HALF + 0.1), y0 + FLOOR_H / 2, z + e * (FRONT_W / 2), 0.5, FLOOR_H, 0.6);
      B("solid", DARK, s * (HALF + 0.05), y0 + 4.3, z, 0.3, 1.25, w);
      for (const e of [-1, 1]) {
        B("glass", 0xffffff, s * (HALF + 0.05), y0 + 1.85, z + e * (w / 4 + 0.5), 0.04, 3.4, w / 2 - 1);
        B("metal", 0x2f3237, s * (HALF + 0.05), y0 + 1.85, z + e * 1.0, 0.1, 3.4, 0.08);
      }
      B("metal", 0x2f3237, s * (HALF + 0.05), y0 + 3.58, z, 0.12, 0.08, w);
      B("metal", 0x2f3237, s * (HALF + 0.05), y0 + 0.08, z, 0.12, 0.16, w);
      const c = signs.cells[f.i]!, sg = new THREE.PlaneGeometry(w - 1.6, (w - 1.6) / 5);
      const uv = sg.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) ? c.u1 : c.u0, uv.getY(k) ? c.v1 : c.v0);
      sg.applyMatrix4(at(s * (HALF - 0.11), y0 + 4.3, z, -s * Math.PI / 2));
      signGeos.push(sg);
      M.add("pool", S.plane, col.clone().lerp(new THREE.Color(0xfff2dc), 0.55), at(s * (HALF - 1.9), y0 + 0.012, z, -s * Math.PI / 2, w - 0.8, 3.6, 1, -Math.PI / 2), 0.38);
      const proxy = new THREE.Mesh(S.box);
      proxy.position.set(s * (HALF + 0.3), y0 + 2.2, z);
      proxy.scale.set(0.8, 4.4, FRONT_W - 0.6);
      proxy.updateMatrixWorld(true);
      proxy.userData.front = f;
      this.proxies.push(proxy);
    }
    const signGeo = this.keep(mergeSigns(signGeos));
    sc.add(new THREE.Mesh(signGeo, signMat));

    // -- the atrium: the medallion, the fountain, the Haft-sin table, palms, benches, the escalators, the banners.
    const med = new THREE.Mesh(this.keep(new THREE.CircleGeometry(7.2, 64)), this.keep(new THREE.MeshStandardMaterial({ map: this.keep(art.medallionTex(lite)), roughness: lite ? 0.45 : 0.2, envMapIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -2 })));
    med.rotation.x = -Math.PI / 2;
    med.position.set(0, 0.006, fz);
    sc.add(med);
    const r = L.fountain.r;
    {
      // The rim: a marble ring round the basin's edge (not a lid — the water shows inside it).
      const rim = new THREE.RingGeometry(r - 0.14, r + 0.16, 8, 1);
      rim.rotateX(-Math.PI / 2);
      M.add("stone", rim, WHITE, at(0, 0.47, fz, Math.PI / 8));
      rim.dispose();
    }
    {
      const g = new THREE.CylinderGeometry(r, r, 0.46, 8, 1, true);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 24, uv.getY(i) * 0.8);
      M.add("tile", g, 0xffffff, at(0, 0.23, fz, Math.PI / 8));
      g.dispose();
    }
    M.add("tile", S.cyl8, 0x9fd8de, at(0, 0.1, fz, Math.PI / 8, r * 2 - 0.1, 0.2, r * 2 - 0.1));
    const col = new THREE.LatheGeometry([[0.45, 0], [0.3, 0.2], [0.22, 1.1], [0.3, 1.25], [1.3, 1.45], [1.35, 1.6], [0.2, 1.62], [0.16, 2.3], [0.5, 2.45], [0.55, 2.55], [0.1, 2.6], [0.06, 3.0]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
    M.add("stone", col, WHITE, at(0, 0.4, fz));
    col.dispose();
    for (let i = 0; i < 8; i++) M.add("glow", S.ball, 0x7ff0ff, at(Math.cos((i / 8) * Math.PI * 2) * (r - 0.35), 0.28, fz + Math.sin((i / 8) * Math.PI * 2) * (r - 0.35), 0, 0.14, 0.14, 0.14), 2.5);
    const water = new THREE.Mesh(this.keep(new THREE.CircleGeometry(r - 0.08, 8)), this.keep(new THREE.MeshStandardMaterial({ color: 0x157f92, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.9 })));
    water.rotation.set(-Math.PI / 2, 0, Math.PI / 8);
    water.position.set(0, 0.42, fz);
    sc.add(water);
    const rippleMat = this.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
    const rippleGeo = this.keep(new THREE.RingGeometry(0.92, 1, 40));
    for (let i = 0; i < (lite ? 2 : 4); i++) {
      const m = new THREE.Mesh(rippleGeo, rippleMat.clone());
      this.keep(m.material);
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.43, fz);
      m.userData.phase = i / (lite ? 2 : 4);
      sc.add(m);
      this.ripples.push(m);
    }
    this.spray = this.makeSpray(fz, r, lite ? 110 : 300, tex.glow);

    // The Haft-sin table: a low table under a termeh cloth, the mirror, candles, the goldfish, painted eggs, Hafez —
    // and the seven things themselves (all of them out of a hunt; during one, each appears as it's found).
    const tb = L.table;
    B("solid", 0x5a3a22, tb.x, 0.27, tb.z, tb.hx * 2, 0.54, tb.hz * 2);
    M.add("termeh", S.box, 0xffffff, at(tb.x, 0.56, tb.z, 0, tb.hx * 2 + 0.12, 0.04, tb.hz * 2 + 0.12));
    M.add("metal", S.cyl16, 0xdfe6ea, at(tb.x, 0.85, tb.z - tb.hz + 0.12, 0, 0.5, 0.03, 0.5, Math.PI / 2));
    M.add("metal", S.cyl16, GOLD, at(tb.x, 0.85, tb.z - tb.hz + 0.1, 0, 0.56, 0.02, 0.56, Math.PI / 2));
    for (const dx of [-0.42, 0.42]) {
      M.add("solid", S.cyl8, 0xfaf3e4, at(tb.x + dx, 0.68, tb.z - tb.hz + 0.15, 0, 0.06, 0.22, 0.06));
      M.add("glow", S.cone, 0xffc061, at(tb.x + dx, 0.82, tb.z - tb.hz + 0.15, 0, 0.04, 0.07, 0.04), 3.2);
    }
    M.add("glass", S.ball, 0xffffff, at(tb.x + 0.75, 0.72, tb.z - 0.15, 0, 0.3, 0.28, 0.3));
    M.add("solid", S.ball, 0xff7a1a, at(tb.x + 0.75, 0.7, tb.z - 0.15, 0.6, 0.08, 0.04, 0.03));
    for (let i = 0; i < 5; i++) M.add("solid", S.ball, [0xd32f2f, 0x1e88e5, 0xfdd835, 0x43a047, 0x8e24aa][i], at(tb.x - 0.85 + (i % 3) * 0.08, 0.62, tb.z - 0.2 + Math.floor(i / 3) * 0.08, 0, 0.06, 0.08, 0.06));
    B("solid", 0x5d2a1a, tb.x - 0.7, 0.6, tb.z + 0.22, 0.22, 0.05, 0.3);
    HAFTSIN.forEach((it, i) => {
      const tm = new Merger();
      haftsinThing(tm, S, "x", it.id, new THREE.Matrix4());
      const m = this.add(tm.take("x"), mat.solid);
      if (!m) return;
      m.matrixAutoUpdate = true;
      m.position.set(tb.x - 0.84 + i * 0.28, 0.58, tb.z + 0.05);
      m.scale.setScalar(0.9);
      this.tableThings.push(m);
    });

    for (const [i, c] of L.planters.entries()) palm(M, S, c.x, c.z, c.r, i * 7 + 3, lite);
    for (const b of L.benches) bench(M, S, b.x, b.z, b.hx, b.hz);
    // Two more palms either side of the doors' inside.
    for (const s of [-1, 1]) palm(M, S, s * 9.5, -1.4, 0.7, s > 0 ? 11 : 4, lite);
    const belts = L.esc.map((e) => escalator(M, S, e));
    this.steps = this.keep(art.stepsTex());
    const stepMat = this.keep(new THREE.MeshStandardMaterial({ map: this.steps, metalness: lite ? 0.2 : 0.6, roughness: 0.4 }));
    for (const [i, g] of belts.entries()) {
      // Each belt runs its own way: scroll its UVs the other way for the down one (the texture moves forward for both).
      if (!L.esc[i]!.up) {
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setY(k, -uv.getY(k));
      }
      this.add(g, stepMat);
    }
    // The season's banners hang down the open middle.
    const season = mallSeason(new Date());
    const words = season === "yalda" ? { a: "شب یلدا", b: "مبارک" } : season === "nowruz" ? { a: "نوروز", b: "مبارک" } : { a: "خوش آمدید", b: "🛍️" };
    const banMat = this.keep(new THREE.MeshStandardMaterial({ map: this.keep(art.bannerTex(lite, season, words)), side: THREE.DoubleSide, roughness: 0.9 }));
    const banGeos: THREE.BufferGeometry[] = [];
    for (let k = 0; k < L.n; k += 2)
      for (const s of [-1, 1]) {
        const z = -END - FRONT_W - k * FRONT_W;
        if (Math.abs(z - fz) < DOME + 1) continue;
        const g = new THREE.PlaneGeometry(1.1, 3.3);
        g.applyMatrix4(at(s * 4.6, H2 - 1.3, z, s * 0.25));
        banGeos.push(g);
      }
    if (banGeos.length) this.add(mergeSigns(banGeos), banMat);

    // -- sunlight: shafts from the roof, pools where they land, dust in the air.
    const up3 = new THREE.Vector3(0, 1, 0), toSun = SUN.clone().negate(), q = new THREE.Quaternion().setFromUnitVectors(up3, toSun);
    for (let z = -END - 4; z > -len + 6; z -= 9) {
      if (Math.abs(z - fz) < DOME + 2) continue;
      const x = (this.rand() - 0.5) * 6, top = new THREE.Vector3(x, H2 + rise - 0.6, z), length = (top.y - 0.2) / -SUN.y, mid = top.clone().addScaledVector(SUN, length / 2);
      for (const turn of [0, Math.PI / 2]) {
        const m = new THREE.Matrix4().compose(mid, q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up3, turn)), new THREE.Vector3(2.6 + this.rand(), length, 1));
        M.add("shaft", S.plane, 0xffe2b4, m, 0.35);
      }
      const land = top.clone().addScaledVector(SUN, length);
      if (Math.abs(land.x) < HALF - 1) M.add("pool", S.plane, 0xffe8c4, at(land.x, 0.014, land.z, 0, 3.6, 4.4, 1, -Math.PI / 2), 0.22);
    }
    if (!lite) this.dust = this.makeDust(len, tex.glow);

    // -- merge and add everything.
    const KEY_MAT: Record<string, THREE.Material> = { ...mat, shaft: this.shaftMat };
    for (const k of M.keys()) {
      const g = M.take(k);
      if (!g) continue;
      if (k === "floor") {
        // World-space UVs: the marble's 2.4 m repeat across every floor piece.
        const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.4, -p.getZ(i) / 2.4);
      }
      const m = this.add(g, KEY_MAT[k] ?? mat.solid);
      if (m && (k === "glass" || k === "pool" || k === "shaft")) m.renderOrder = k === "glass" ? 2 : 1;
    }
    this.loadShoppers();
  }

  private makeSpray(fz: number, r: number, n: number, glow: THREE.Texture) {
    const list: Particle[] = [];
    for (let i = 0; i < n; i++) {
      const central = i % 4 === 0, a = (i * 2.399) % (Math.PI * 2);
      if (central) list.push({ x: 0, y: 3.4, z: fz, vx: Math.cos(a) * 0.35, vy: 2.2 + (i % 7) * 0.08, vz: Math.sin(a) * 0.35, life: 1.6, t0: (i * 0.137) % 1.6 });
      else {
        const k = i % 8, na = (k / 8) * Math.PI * 2, nx = Math.cos(na) * (r - 0.4), nz = Math.sin(na) * (r - 0.4);
        list.push({ x: nx, y: 0.45, z: fz + nz, vx: -Math.cos(na) * 1.0, vy: 3.0 + (i % 5) * 0.06, vz: -Math.sin(na) * 1.0, life: 0.62, t0: (i * 0.071) % 0.62 });
      }
    }
    const geo = this.keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(geo, this.keep(new THREE.PointsMaterial({ size: 0.09, map: glow, color: 0xd8f8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })));
    pts.frustumCulled = false;
    this.scene.add(pts);
    return { pts, list };
  }

  private makeDust(len: number, glow: THREE.Texture) {
    const n = 260, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) (a[i * 3] = (this.rand() - 0.5) * VOID_X * 2), (a[i * 3 + 1] = 0.5 + this.rand() * 11), (a[i * 3 + 2] = -END - this.rand() * (len - END * 1.5));
    const geo = this.keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(a, 3));
    const pts = new THREE.Points(geo, this.keep(new THREE.PointsMaterial({ size: 0.035, map: glow, color: 0xffe6b8, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
    pts.frustumCulled = false;
    this.scene.add(pts);
    return pts;
  }

  /** The shoppers: the street's people, a few per floor, wandering and stopping at windows. */
  private loadShoppers() {
    loadPeople()
      .then((tpls: PersonTemplate[]) => {
        if (this.disposed || tpls.length < 2) return;
        const n = this.spec.lite ? 4 : 10;
        for (let i = 0; i < n; i++) {
          const floor = (i % 3 === 2 ? 1 : 0) as 0 | 1, pos = randomSpot(this.layout, floor, this.rand);
          const p = new PersonModel(tpls[(i * 5 + 1) % tpls.length]!, (i * 3) % TINT_COUNT);
          p.group.position.set(pos.x, floor * FLOOR_H, pos.z);
          this.scene.add(p.group);
          this.shoppers.push({ p, pos, to: randomSpot(this.layout, floor, this.rand), wait: i * 0.7, speed: 0, side: 1, stuck: 0, yaw: 0, face: null });
        }
      })
      .catch(() => {});
  }

  // ------------------------------------------------------------------ the hunt
  /** The seven hidden round the mall; the table empties; back at the doors. */
  startHunt(seed: number) {
    this.items = hideHaftSin(this.layout, seed);
    this.hunt = startHunt();
    this.hints = HINTS.n;
    this.hintT = 0;
    for (const it of this.itemsG) (it.g.removeFromParent(), it.glow.material.dispose());
    this.itemsG = [];
    this.items.forEach((it, i) => {
      const g = new THREE.Group(), tm = new Merger();
      haftsinThing(tm, this.S, "x", it.id, at(0, 0, 0, 0, 2.2, 2.2, 2.2));
      const geo = tm.take("x");
      if (geo && this.solidMat) g.add(new THREE.Mesh(this.keep(geo), this.solidMat));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffd36a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(1.6);
      glow.position.y = 0.35;
      g.add(glow);
      g.position.set(it.x, it.floor * FLOOR_H + 0.55, it.z);
      g.userData.item = i;
      this.scene.add(g);
      this.itemsG.push({ g, glow, i, gone: 0 });
    });
    for (const t of this.tableThings) t.visible = false;
    this.p = { x: this.layout.spawn.x, z: this.layout.spawn.z, floor: 0 };
    this.yaw = this.layout.spawn.yaw;
    this.pitch = -0.03;
    this.ride = null;
    this.goal = null;
  }
  /** Back to walking round: no items about, the table full. */
  stopHunt() {
    this.hunt = null;
    for (const it of this.itemsG) (it.g.removeFromParent(), it.glow.material.dispose());
    this.itemsG = [];
    for (const t of this.tableThings) t.visible = true;
  }
  /** Show the way to the nearest one left for a few seconds. */
  hint() {
    if (!this.hunt || this.hunt.done || this.hints <= 0) return false;
    this.hints--;
    this.hintT = HINTS.show;
    return true;
  }

  // ------------------------------------------------------------------ input
  /** Off the intro card: things move, the sound comes in (after a tap, so the browser lets it play). */
  start() {
    this.paused = false;
    this.sound ??= outingSound(false);
  }
  look(dx: number, dy: number) {
    this.yaw -= dx * 0.0048;
    this.pitch = Math.max(-1.1, Math.min(0.95, this.pitch - dy * 0.0038));
    this.looked = 1.2;
  }
  /** Walk to a shop's door (the directory, a tap on its front). */
  goTo(f: Front) {
    this.goal = { pos: { x: f.side * (HALF - 1.4), z: f.z, floor: f.floor }, front: f, item: -1 };
    this.stuck = 0;
  }
  /** A tap on the screen (−1..1, y up): a shop → walk to it, a Haft-sin thing → walk to it, the floor → walk there. */
  tap(nx: number, ny: number): MallTap {
    this.ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const items = this.ray.intersectObjects(this.itemsG.filter((i) => i.g.visible).map((i) => i.g), true)[0];
    const front = this.ray.intersectObjects(this.proxies, false)[0];
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    let best: { pos: Pos; dist: number } | null = null;
    for (const floor of [0, 1] as const) {
      if (Math.abs(d.y) < 1e-4) continue;
      const tt = (floor * FLOOR_H - o.y) / d.y;
      if (tt <= 0) continue;
      const pos: Pos = { x: o.x + d.x * tt, z: o.z + d.z * tt, floor };
      if (walkable(this.layout, pos) && (!best || tt < best.dist)) best = { pos, dist: tt };
    }
    if (items && (!best || items.distance < best.dist + 2)) {
      let g: THREE.Object3D | null = items.object;
      while (g && g.userData.item == null) g = g.parent;
      const it = g ? this.items[g.userData.item as number] : null;
      if (it) {
        this.goal = { pos: { x: it.x, z: it.z, floor: it.floor }, front: null, item: g!.userData.item as number };
        return { kind: "item" };
      }
    }
    if (front && (!best || front.distance < best.dist)) {
      const f = front.object.userData.front as Front;
      this.goTo(f);
      return { kind: "front", front: f };
    }
    if (best) {
      this.goal = { pos: best.pos, front: null, item: -1 };
      this.stuck = 0;
      return { kind: "floor" };
    }
    return null;
  }
  /** Back out of a shop: face the walkway. */
  faceOut(f: Front) {
    this.yaw = f.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.pitch = -0.03;
  }

  // ------------------------------------------------------------------ each frame
  update(dt: number, aspect: number) {
    const cam = this.camera;
    const fov = aspect < 1 ? 78 : 68;
    if (cam.aspect !== aspect || cam.fov !== fov) (cam.aspect = aspect), (cam.fov = fov), cam.updateProjectionMatrix();
    this.time += dt;
    if (!this.paused) this.move(dt);
    else this.yaw += dt * 0.05; // the intro: a slow look round
    this.animate(dt);
    this.updateShoppers(dt);
    if (this.hunt && !this.hunt.done && !this.paused) {
      const before = this.hunt.found;
      this.hunt = stepHunt(this.hunt, this.items, this.p, dt);
      this.hunt.found.forEach((f, i) => {
        if (f && !before[i]) {
          const ig = this.itemsG[i];
          if (ig) ig.gone = 0.001;
          const tt = this.tableThings[i];
          if (tt) tt.visible = true;
          if (this.goal?.item === i) this.goal = null;
          this.onFound?.(i);
        }
      });
      if (this.hunt.done) this.onHuntEnd?.(this.hunt);
    }
    if (this.hintT > 0) this.hintT -= dt;
    if (this.looked > 0) this.looked -= dt;
    this.placeCamera();
    if (this.sound) {
      const L = this.layout, d = Math.hypot(this.p.x - L.fountain.x, this.p.z - L.fountain.z);
      this.sound.set({ wind: 0.05, engine: 0, pitch: 0, water: this.paused ? 0.1 : Math.max(0, 1 - d / 24) * (this.p.floor ? 0.4 : 0.75) });
    }
  }

  private move(dt: number) {
    const L = this.layout, inp = this.input;
    if (this.ride) {
      const e = this.ride.e;
      this.ride.u += dt / ESC_TIME;
      const r = rideAt(e, this.ride.u);
      this.p = { x: r.x, z: r.z, floor: r.floor };
      this.y = r.y;
      if (this.looked <= 0) this.turnTo(e.up ? Math.PI : 0, dt, 2.5);
      if (this.ride.u >= 1) this.ride = null;
      return;
    }
    const fwd = Math.max(-1, Math.min(1, inp.ay + (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0)));
    const strafe = Math.max(-1, Math.min(1, (inp.right ? 1 : 0) - (inp.left ? 1 : 0) + inp.ax * 0.3));
    const turn = (inp.turnR ? 1 : 0) - (inp.turnL ? 1 : 0) + inp.ax * 0.85;
    this.yaw -= turn * 1.9 * dt;
    let speed = 0;
    if (Math.abs(fwd) > 0.05 || Math.abs(strafe) > 0.05) {
      this.goal = null;
      const sp = inp.run || Math.hypot(inp.ax, inp.ay) > 0.97 ? RUN : WALK;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = (fx * fwd + rx * strafe) * sp * dt, dz = (fz * fwd + rz * strafe) * sp * dt;
      const esc = escalatorAt(L, this.p, dz);
      if (esc) return void (this.ride = { e: esc, u: 0 });
      const q = moveIn(L, this.p, dx, dz);
      speed = Math.hypot(q.x - this.p.x, q.z - this.p.z) / Math.max(dt, 1e-4);
      this.p = q;
    } else if (this.goal) {
      const wp = waypoint(L, this.p, this.goal.pos), d = Math.hypot(wp.x - this.p.x, wp.z - this.p.z);
      if (d < 0.35) {
        if (wp !== this.goal.pos) {
          // At the escalator's foot (or head): on it, the way the goal's floor is.
          const esc = escalatorAt(L, this.p, wp.floor === 0 ? 1 : -1) ?? L.esc.find((e) => e.up === (wp.floor === 0))!;
          return void (this.ride = { e: esc, u: 0 });
        } else {
          if (this.goal.front) this.turnTo(this.goal.front.side > 0 ? -Math.PI / 2 : Math.PI / 2, 1, 99);
          this.goal = null;
        }
      } else {
        const r = steerTo(L, this.p, wp, AUTO * dt, this.side);
        this.side = r.side;
        this.stuck = r.stuck ? this.stuck + dt : 0;
        if (this.stuck > 1.2) this.goal = null;
        const mx = r.p.x - this.p.x, mz = r.p.z - this.p.z;
        speed = Math.hypot(mx, mz) / Math.max(dt, 1e-4);
        if (speed > 0.1 && this.looked <= 0) this.turnTo(Math.atan2(-mx, -mz), dt, 5);
        this.p = r.p;
      }
    }
    this.y += (this.p.floor * FLOOR_H - this.y) * Math.min(1, dt * 12);
    this.bob += speed * dt * 2.1;
  }

  private turnTo(target: number, dt: number, rate: number) {
    const d = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
    this.yaw += d * Math.min(1, dt * rate);
  }

  private animate(dt: number) {
    const t = this.time;
    if (this.steps) this.steps.offset.y = (t / ESC_TIME) * 25;
    for (const m of this.ripples) {
      const u = (t * 0.35 + (m.userData.phase as number)) % 1;
      m.scale.setScalar(0.3 + u * (this.layout.fountain.r - 0.5));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - u);
    }
    if (this.spray) {
      const a = this.spray.pts.geometry.attributes.position as THREE.BufferAttribute;
      this.spray.list.forEach((p, i) => {
        const k = (t + p.t0) % p.life;
        a.setXYZ(i, p.x + p.vx * k, p.y + p.vy * k - 4.9 * k * k, p.z + p.vz * k);
      });
      a.needsUpdate = true;
    }
    if (this.dust) {
      const a = this.dust.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) + dt * 0.05 * Math.sin(i + t * 0.3);
        if (y > 11.5) y = 0.5;
        a.setXYZ(i, a.getX(i) + dt * 0.04 * Math.sin(i * 1.7 + t * 0.2), y, a.getZ(i));
      }
      a.needsUpdate = true;
    }
    if (this.shaftMat) this.shaftMat.opacity = 0.5 + Math.sin(t * 0.4) * 0.08;
    for (const it of this.itemsG) {
      if (it.gone > 0) {
        it.gone += dt;
        it.g.scale.setScalar(1 + it.gone * 3);
        it.glow.material.opacity = Math.max(0, 1 - it.gone * 2.5);
        if (it.gone > 0.4) it.g.visible = false;
        continue;
      }
      it.g.rotation.y = t * 1.2 + it.i;
      it.g.position.y = this.items[it.i]!.floor * FLOOR_H + 0.55 + Math.sin(t * 2 + it.i) * 0.08;
      it.glow.material.opacity = 0.55 + Math.sin(t * 3 + it.i * 2) * 0.3;
    }
  }

  private updateShoppers(dt: number) {
    const L = this.layout;
    for (const s of this.shoppers) {
      const near = Math.hypot(s.pos.x - this.p.x, s.pos.z - this.p.z) + (s.pos.floor === this.p.floor ? 0 : 30);
      if (s.wait > 0) {
        s.wait -= dt;
        s.speed = 0;
        if (s.face != null) s.yaw += Math.atan2(Math.sin(s.face - s.yaw), Math.cos(s.face - s.yaw)) * Math.min(1, dt * 3);
      } else {
        const dx = s.to.x - s.pos.x, dz = s.to.z - s.pos.z, d = Math.hypot(dx, dz);
        const ahead = (this.p.x - s.pos.x) * dx + (this.p.z - s.pos.z) * dz > 0;
        if (near < 1.1 && ahead && !this.paused) s.speed = 0;
        else if (d < 0.3) {
          // At a shop window: stand and look in for a while; otherwise a shorter pause.
          const f = frontAt(L, s.pos, 3.2);
          s.face = f ? (f.side > 0 ? -Math.PI / 2 : Math.PI / 2) : null;
          s.wait = f ? 3 + this.rand() * 6 : 1 + this.rand() * 2;
          const win = this.rand() < 0.55 ? L.fronts.filter((x) => x.floor === s.pos.floor)[Math.floor(this.rand() * L.n * 2)] : null;
          s.to = win ? { x: win.side * (HALF - 1.2), z: win.z + (this.rand() - 0.5) * 3, floor: s.pos.floor } : randomSpot(L, s.pos.floor, this.rand);
          if (!walkable(L, s.to)) s.to = randomSpot(L, s.pos.floor, this.rand);
        } else {
          const r = steerTo(L, s.pos, s.to, 1.15 * dt, s.side);
          s.side = r.side;
          s.stuck = r.stuck ? s.stuck + dt : 0;
          if (s.stuck > 1) (s.to = randomSpot(L, s.pos.floor, this.rand)), (s.stuck = 0);
          const mx = r.p.x - s.pos.x, mz = r.p.z - s.pos.z;
          s.speed = Math.hypot(mx, mz) / Math.max(dt, 1e-4);
          const want = Math.atan2(-mx, -mz);
          if (s.speed > 0.05) s.yaw += Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)) * Math.min(1, dt * 6);
          s.pos = r.p;
        }
      }
      s.p.group.position.set(s.pos.x, s.pos.floor * FLOOR_H, s.pos.z);
      s.p.group.rotation.y = s.yaw;
      s.p.update(dt, s.speed, false, near);
    }
  }

  private placeCamera() {
    const c = this.camera, b = Math.sin(this.bob * Math.PI) * 0.03;
    c.position.set(this.p.x, this.y + EYE + Math.abs(b), this.p.z);
    c.rotation.set(this.pitch, this.yaw, Math.sin(this.bob * Math.PI * 0.5) * 0.004);
  }

  // ------------------------------------------------------------------ for the HUD
  view(): MallView {
    return {
      floor: this.p.floor,
      riding: !!this.ride,
      walking: !!this.goal,
      front: this.ride ? null : frontAt(this.layout, this.p),
      hunt: this.hunt,
      hints: this.hints,
      hinting: this.hintT > 0,
      goal: this.goal?.front ?? null,
    };
  }
  /** Where to put the marker on screen (−1..1, y up): the hint, else where I'm walking to. */
  marker(): null | { x: number; y: number; on: boolean; dist: number; hint: boolean } {
    let tgt: { x: number; y: number; z: number } | null = null, hint = false;
    if (this.hintT > 0 && this.hunt) {
      const it = nearestLeft(this.items, this.hunt, this.p);
      if (it) (tgt = { x: it.x, y: it.floor * FLOOR_H + 0.9, z: it.z }), (hint = true);
    }
    if (!tgt && this.goal) {
      const g = this.goal;
      tgt = g.front ? { x: g.front.side * HALF, y: g.front.floor * FLOOR_H + 4.3, z: g.front.z } : { x: g.pos.x, y: g.pos.floor * FLOOR_H + 0.3, z: g.pos.z };
    }
    if (!tgt) return null;
    const v = this.v.set(tgt.x, tgt.y, tgt.z), dist = v.distanceTo(this.camera.position);
    v.project(this.camera);
    const behind = v.z > 1;
    let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
    const on = !behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.88;
    if (!on) {
      const k = 0.88 / Math.max(Math.abs(x), Math.abs(y), 1e-3);
      (x *= k), (y *= k);
    }
    return { x, y, on, dist, hint };
  }

  dispose() {
    this.disposed = true;
    this.sound?.stop();
    for (const s of this.shoppers) s.p.dispose();
    for (const it of this.itemsG) it.glow.material.dispose();
    for (const x of this.trash) x.dispose();
    this.S.dispose();
    this.env?.dispose();
    this.scene.clear();
  }
}

/** Plain geometries (position, normal, uv) merged into one — the signs and banners, each with its own UVs. */
function mergeSigns(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const g of list) n += (g.index ?? g.attributes.position).count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    uv.set(g.attributes.uv.array as Float32Array, o * 2);
    o += c;
    if (g !== g0) g.dispose();
    g0.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return out;
}
