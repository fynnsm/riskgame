import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Fog,
  MeshBasicMaterial,
  PointLight,
  MeshLambertMaterial,
  OrthographicCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { BuildingKind, GaugeKey } from '../content/schema.ts';
import type {
  AnnexModel,
  LotModel,
  MarkerSpot,
  RenderStats,
  SceneInsets,
  SceneModel,
  SceneView,
  PlotSpot,
  SiteSign,
  SlabModel,
  TourMarker,
} from '../core/scene.ts';
import type { MeasureMark } from '../core/events.ts';
import type { Logger } from '../logging/logger.ts';
import type { Part } from './boxes.ts';
import { box, hash, shade } from './boxes.ts';
import type { Quality } from './director.ts';
import {
  celebrationFor,
  decorationFor,
  finaleFlight,
  fireworkSpark,
  finaleProgress,
  momentFor,
  resultSequence,
  startQuality,
  timeOfDay,
} from './director.ts';
import type { Lighting, TimeOfDay } from './palette.ts';
import { C, LIGHTING } from './palette.ts';
import { TUNING } from './tuning.ts';
import { buildCity, cityReach, gridShift, lotPosition, PITCH } from './city.ts';
import type { Life } from './life.ts';
import { createLife } from './life.ts';
import { createFrameStats } from './frame-stats.ts';

/**
 * Draws what core decided. No rule lives here: tilt, wobble, floor offsets and damage
 * arrive ready-made in the SceneModel (CLAUDE.md, rule 2).
 *
 * Everything is a box. All boxes of one object share one InstancedMesh with a colour
 * per instance, so a whole building or the whole city costs a single draw call (N-201).
 */

const MODULE = 2;
const FLOOR_HEIGHT = 1.5;
const PLOT_TOP = 0.42;
const HANG_HEIGHT = TUNING.tower.hangHeight;

/**
 * G-40: each kind of building has its own wall colours, window pattern and trim, so the five
 * towers can be told apart at a glance in the city. All stay in the bright block style.
 */
interface Facade {
  walls: readonly number[];
  /** Colour of the band on top of each module; null means a darker shade of the wall. */
  trim: number | null;
  /** Window centres along a face, and the size of each window. */
  slots: readonly number[];
  width: number;
  height: number;
  /** A small slab under each window, as on a block of flats. */
  balcony: boolean;
}

const FACADES: Record<BuildingKind, Facade> = {
  wohnhaus: {
    walls: [C.vividRed, C.vividOrange, C.vividYellow, C.wallCream],
    trim: null,
    slots: [-0.46, 0.46],
    width: 0.46,
    height: 0.74,
    balcony: true,
  },
  buero: {
    walls: [C.blue, C.paleBlue, C.carBlue],
    trim: C.steel,
    // One wide band of glass per face.
    slots: [0],
    width: 1.5,
    height: 0.66,
    balcony: false,
  },
  schule: {
    walls: [C.vividOrange, C.green, C.vividYellow],
    trim: C.wood,
    slots: [-0.6, 0, 0.6],
    width: 0.34,
    height: 0.5,
    balcony: false,
  },
  spital: {
    walls: [C.offWhite, C.white, C.paleBlue],
    trim: C.teal,
    slots: [-0.46, 0.46],
    width: 0.42,
    height: 0.6,
    balcony: false,
  },
  turm: {
    walls: [C.purple, C.pink, C.ink],
    trim: C.yellow,
    // Tall, narrow slits.
    slots: [-0.55, 0, 0.55],
    width: 0.2,
    height: 1,
    balcony: false,
  },
};

const GLASS = C.glass;
const FRAME = C.white;
const CRANE = C.crane;
const SKIN = [C.skinA, C.skinB, C.skinC, C.skinD];

export interface ThreeViewOptions {
  logger: Logger;
  /** N-304: no wobble, no falling floors, no gliding camera. */
  reducedMotion: boolean;
  /** Pins the quality step and switches the automatic step-down off; for measurements only. */
  fixedQuality?: 0 | 1 | 2;
}

type ChunkKind =
  | 'fixed'
  | 'module'
  | 'top'
  | 'hang'
  | 'bubble'
  /** Puffs that rise where a new floor has just landed (G-41). */
  | 'dust'
  /** A green frame that flashes around a floor built on a good decision (G-42). */
  | 'flash'
  /** A piece that breaks off a floor built on a risky decision (G-42). */
  | 'debris'
  /** The cloud that billows up when the tower comes down (G-45). */
  | 'collapseDust'
  /** B5: rockets that burst over a building passed with three stars. */
  | 'firework'
  /** B5: paper raining on a building passed with two stars. */
  | 'confetti'
  /** B5: the inspector who walks round a building that was not accepted. */
  | 'inspector'
  /** M-15: the pin over a place of the site tour. */
  | 'pin'
  /** M-15: the AI drone that flies its round over the site. */
  | 'drone'
  /** P-78: the slab with its crates; it tilts as one and trembles under strain. */
  | 'slab'
  /** P-158: a crate that slides to the field it belongs on when the slab is inspected. */
  | 'crate'
  /** M-28: the thing that announces an event; it leaves when the event has passed. */
  | 'threat'
  /** M-28: the sign over it; it pulses when the event strikes. */
  | 'threatSign'
  /** M-28: rain of a storm that breaks. */
  | 'rain';

/** A group of boxes that moves as one: a module of the tower, a crane, a warning sign. */
interface Chunk {
  kind: ChunkKind;
  home: Vector3;
  rotation: Euler;
  floor: number;
  seed: number;
  /** P-158: for a crate that slides: where it comes from, seen from `home`, and its pin. */
  slide?: { from: Vector3; pin: Vector3; rest: Vector3 };
}

interface TowerPart extends Part {
  chunk: number;
}

interface LotVisual {
  key: string;
  group: Group;
  pivot: Group;
  tower: InstancedMesh | null;
  parts: TowerPart[];
  chunks: Chunk[];
  baseRotX: number;
  baseRotZ: number;
  wobble: number;
  dirX: number;
  dirZ: number;
  floorCount: number;
  collapsed: boolean;
  construction: boolean;
  /** Time the top floor started dropping in, or null. */
  dropStart: number | null;
  /** Time the collapse started; -Infinity shows the rubble at once. Null while standing. */
  collapseStart: number | null;
  /** Time the newest floor was set; drives dust, flash and falling debris. Null when over. */
  effectStart: number | null;
  /** Time the roof started to come down, or null. */
  roofStart: number | null;
  roofed: boolean;
  /** The lean as currently shown; it follows the base values instead of jumping (G-43). */
  rotX: number;
  rotZ: number;
  /** True while matrices must be recomputed every frame. */
  animated: boolean;
  dirty: boolean;
  /** Time the drone started its round; -Infinity if the round is over. Null without a tour. */
  tourStart: number | null;
  /** P-75: rounds the drone had flown when the lot was last built. */
  droneRound: number;
  /** The pins of the tour in the lot's own coordinates; for the buttons of the interface. */
  pins: { siteId: string; position: Vector3; selected: boolean; label?: boolean }[];
  /** Where the drone hovers; it glides after the place that is open. */
  drone: Vector3;
  /** P-158: time the crates of the slab started to slide; -Infinity if they just stand. */
  slideStart: number;
  /** What the event in the picture is doing, and since when (M-28). Null without an event. */
  threat: { key: string; state: 'announced' | 'struck' | 'passed'; since: number } | null;
}

export function createThreeView(host: HTMLElement, options: ThreeViewOptions): SceneView {
  const { logger, reducedMotion } = options;

  // Transparent canvas: beyond the meadow the sky of the page shows through (B2).
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  // N-205: more than 2 costs fill rate on phones without a visible gain.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TUNING.quality.maxPixelRatio));
  const canvas = renderer.domElement;
  host.append(canvas);

  const scene = new Scene();
  // Haze: what lies far from the camera fades into the colour of the horizon.
  const fog = new Fog(LIGHTING.mittag.haze, TUNING.haze.near, TUNING.haze.far);
  scene.fog = fog;

  // Orthographic and from a fixed diagonal: this is what gives the blocky, isometric look.
  const camera = new OrthographicCamera(-10, 10, 10, -10, 1, 600);
  const viewDirection = new Vector3(1, 0.82, 1).normalize();
  const elevationSin = viewDirection.y;
  const elevationCos = Math.sqrt(1 - elevationSin * elevationSin);

  const unitBox = new BoxGeometry(1, 1, 1);
  const material = new MeshLambertMaterial({ color: C.white });
  const meshes = new Set<InstancedMesh>();
  const tint = new Color();

  function buildMesh(
    parts: readonly Part[],
    surface: MeshLambertMaterial | MeshBasicMaterial = material,
  ): InstancedMesh {
    const mesh = new InstancedMesh(unitBox, surface, Math.max(1, parts.length));
    mesh.count = parts.length;
    parts.forEach((part, i) => {
      mesh.setMatrixAt(i, part.matrix);
      mesh.setColorAt(i, tint.setHex(part.color));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Instances are spread over the whole mesh; the default bounding sphere of one box would cull them.
    mesh.frustumCulled = false;
    meshes.add(mesh);
    return mesh;
  }

  function dropMesh(mesh: InstancedMesh): void {
    meshes.delete(mesh);
    mesh.removeFromParent();
    mesh.dispose();
  }

  let time: TimeOfDay = 'mittag';
  let light: Lighting = LIGHTING[time];
  const hemisphere = new HemisphereLight(
    light.ambientSky,
    light.ambientGround,
    light.ambientIntensity,
  );
  const sun = new DirectionalLight(light.sun, light.sunIntensity);
  sun.shadow.mapSize.set(TUNING.quality.shadowMapSize, TUNING.quality.shadowMapSize);
  sun.shadow.camera.left = -55;
  sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55;
  sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0008;
  // The box set above only takes effect once the shadow camera recomputes its projection.
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(hemisphere, sun, sun.target);

  // N3: two floodlights for the building site. They only burn at night and only light what is
  // near, so the building is as readable as by day while the city around it stays dark.
  const floodlights = [-1, 1].map((side) => {
    const lamp = new PointLight(C.floodlight, 0, TUNING.site.lightReach, TUNING.site.lightDecay);
    lamp.userData.side = side;
    lamp.visible = false;
    scene.add(lamp);
    return lamp;
  });

  const goalColor = new Color();

  /** Sky behind the canvas: a gradient from the zenith to the colour the city fades into. */
  function paintSky(): void {
    const top = `#${new Color(light.skyTop).getHexString()}`;
    const bottom = `#${new Color(light.haze).getHexString()}`;
    host.style.background = `linear-gradient(${top} 0%, ${bottom} 55%)`;
    host.dataset.timeOfDay = time;
  }

  /** Moves light and haze towards the current time of day; `ease` 1 jumps there at once. */
  function easeLight(ease: number): void {
    hemisphere.color.lerp(goalColor.setHex(light.ambientSky), ease);
    hemisphere.groundColor.lerp(goalColor.setHex(light.ambientGround), ease);
    hemisphere.intensity += (light.ambientIntensity - hemisphere.intensity) * ease;
    sun.color.lerp(goalColor.setHex(light.sun), ease);
    sun.intensity += (light.sunIntensity - sun.intensity) * ease;
    fog.color.lerp(goalColor.setHex(light.haze), ease);
  }

  // --- City (F-410): built once, never touched again ---
  let lotCount = 5;
  let cityMesh: InstancedMesh | null = null;
  let life: Life | null = null;
  /** The quality step the city was built for; a change of step rebuilds it (N1). */
  let cityQuality: Quality = 2;
  let lightsMesh: InstancedMesh | null = null;
  let blobsMesh: InstancedMesh | null = null;
  // Unlit, so lamps and windows glow however dark the night is.
  const glow = new MeshBasicMaterial({ color: C.white });
  function rebuildCity(): void {
    if (cityMesh) dropMesh(cityMesh);
    if (lightsMesh) dropMesh(lightsMesh);
    if (blobsMesh) dropMesh(blobsMesh);
    if (life) {
      for (const mesh of life.meshes) mesh.removeFromParent();
      life.dispose();
    }
    cityQuality = quality as Quality;
    const city = buildCity(lotCount, cityQuality);
    cityMesh = buildMesh(city.parts);
    lightsMesh = buildMesh(city.lights, glow);
    lightsMesh.castShadow = false;
    lightsMesh.receiveShadow = false;
    blobsMesh = buildMesh(city.blobs);
    blobsMesh.castShadow = false;
    life = createLife({
      unitBox,
      lit: material,
      glow,
      grid: { pitch: PITCH, reach: cityReach(cityQuality), shift: gridShift(lotCount) },
      swayTrees: city.swayTrees,
      ponds: city.ponds,
      chimneys: city.chimneys,
      viewDirection,
      seed: 20261124,
    });
    scene.add(cityMesh, lightsMesh, blobsMesh, ...life.meshes);
    applyDecoration();
  }

  // --- Lots and towers ---
  /** True while lights are on; towers are rebuilt when this flips, because their windows change. */
  let night = false;
  /** Time a collapse started to shake the camera, or null (G-45). */
  let shakeStart: number | null = null;
  /** Time the sequence after a level started, or null while none plays (B5). */
  let presentStart: number | null = null;
  /** How far the camera has swung round the building, in radians. */
  let yaw = 0;
  /** Time the closing view began, or null while it is not shown (G-53). */
  let finaleStart: number | null = null;
  /** G-54: the player's own turn of the camera while looking at the city. */
  let freeCamera = false;
  let userYaw = 0;
  let dragFrom: number | null = null;
  const lotsGroup = new Group();
  scene.add(lotsGroup);
  let visuals: LotVisual[] = [];
  let model: SceneModel | null = null;
  let clock = 0;

  /** One container of the tower, seen from the two sides the camera faces. */
  function addModule(
    parts: TowerPart[],
    chunk: number,
    kind: BuildingKind,
    color: number,
    mx: number,
    mz: number,
    ground: boolean,
    damage: number,
    seed: number,
  ): void {
    const push = (part: Part) => parts.push({ ...part, chunk });
    const facade = FACADES[kind];
    push(box(color, MODULE - 0.06, FLOOR_HEIGHT - 0.22, MODULE - 0.06, 0, -0.11, 0));
    push(
      box(
        facade.trim ?? shade(color, 0.68),
        MODULE + 0.04,
        0.22,
        MODULE + 0.04,
        0,
        FLOOR_HEIGHT / 2 - 0.11,
        0,
      ),
    );
    const face = MODULE / 2 - 0.03;
    // The ground floor has a door and one window on every kind of building.
    const slots = ground ? [-0.46, 0.46] : facade.slots;
    const width = ground ? 0.46 : facade.width;
    // A badly built module is missing a window and shows a hole instead.
    const broken = damage >= 1 ? Math.floor(hash(seed + 7) * slots.length) : -1;
    slots.forEach((slot, s) => {
      const door = ground && s === 0;
      const height = door ? 0.98 : ground ? 0.74 : facade.height;
      const y = door ? -0.38 : -0.08;
      // At night some windows of the tower are lit, like those of the houses around it.
      const lit = night && hash(seed + 11 + s) < TUNING.litWindowShare + 0.2;
      const glass = door ? C.door : lit ? C.nightGlass : GLASS;
      const sill = facade.balcony && !ground;
      // Every module is a corner of the tower, so it has one outer wall along x and one along z.
      // All four sides carry windows, because the camera swings round after a passed level.
      const fx = (mx === 1 ? 1 : -1) * face;
      const fz = (mz === 1 ? 1 : -1) * face;
      const outX = Math.sign(fx);
      const outZ = Math.sign(fz);
      if (s === broken && mx === 1) {
        push(box(C.hole, 0.1, 0.56, width + 0.24, fx, y, slot));
      } else {
        push(box(FRAME, 0.08, height + 0.14, width + 0.16, fx, y, slot));
        push(box(glass, 0.12, height, width, fx + outX * 0.01, y, slot));
        if (sill) {
          push(box(C.steel, 0.3, 0.08, width + 0.3, fx + outX * 0.12, y - height / 2 - 0.1, slot));
        }
      }
      if (s === broken && mz === 1) {
        push(box(C.hole, width + 0.24, 0.56, 0.1, slot, y, fz));
      } else {
        push(box(FRAME, width + 0.16, height + 0.14, 0.08, slot, y, fz));
        push(box(glass, width, height, 0.12, slot, y, fz + outZ * 0.01));
        if (sill) {
          push(box(C.steel, width + 0.3, 0.08, 0.3, slot, y - height / 2 - 0.1, fz + outZ * 0.12));
        }
      }
    });
    // G-42: cracks run across the wall of a module that was built on a risky decision.
    if (damage >= 1) {
      if (mx === 1) {
        push(box(C.hole, 0.06, 0.5, 0.07, face + 0.03, 0.3, 0.05));
        push(box(C.hole, 0.06, 0.07, 0.34, face + 0.03, 0.06, 0.2));
      }
      if (mz === 1) {
        push(box(C.hole, 0.07, 0.5, 0.06, -0.05, 0.3, face + 0.03));
        push(box(C.hole, 0.34, 0.07, 0.06, -0.2, 0.06, face + 0.03));
      }
    }
  }

  function addCrane(parts: TowerPart[], chunk: number, x: number, z: number, flip: number): void {
    const push = (part: Part) => parts.push({ ...part, chunk });
    push(box(CRANE, 0.22, 2.2, 0.22, x, 1.1, z));
    push(box(C.red, 0.42, 0.34, 0.42, x, 1.9, z));
    push(box(CRANE, 2.6, 0.16, 0.16, x + flip * 0.7, 2.25, z));
    push(box(C.slate, 0.36, 0.3, 0.3, x - flip * 0.5, 2.1, z));
    push(box(C.cable, 0.05, 0.9, 0.05, x + flip * 1.8, 1.75, z));
    push(box(C.crane, 0.18, 0.14, 0.18, x + flip * 1.8, 1.25, z));
  }

  function addRoof(parts: TowerPart[], chunk: number, kind: BuildingKind): void {
    const push = (part: Part) => parts.push({ ...part, chunk });
    const accent = FACADES[kind].walls[0] ?? C.white;
    push(box(C.roofSlab, MODULE * 2 + 0.1, 0.16, MODULE * 2 + 0.1, 0, 0.08, 0));
    switch (kind) {
      case 'wohnhaus':
        push(box(C.roofRed, MODULE * 2 + 0.3, 0.4, MODULE * 2 + 0.3, 0, 0.36, 0));
        push(box(C.roofRed, MODULE * 2 + 0.3, 0.4, MODULE * 1.3, 0, 0.76, 0));
        push(box(C.roofRed, MODULE * 2 + 0.3, 0.4, MODULE * 0.6, 0, 1.16, 0));
        push(box(C.chimney, 0.4, 0.9, 0.4, -1.1, 1.2, -0.6));
        break;
      case 'buero':
        push(box(C.metal, 1, 0.5, 0.8, 0.9, 0.41, -0.9));
        push(box(C.metal, 0.8, 0.4, 0.8, -0.8, 0.36, 0.7));
        push(box(C.steel, 0.1, 2, 0.1, -1.2, 1.16, -1.2));
        break;
      case 'schule':
        push(box(shade(accent, 0.9), 1.1, 1.2, 1.1, 0, 0.76, 0));
        push(box(C.wood, 1.4, 0.24, 1.4, 0, 1.48, 0));
        push(box(C.steel, 0.08, 1.8, 0.08, 1.5, 1.06, 1.5));
        push(box(C.red, 0.7, 0.42, 0.06, 1.85, 1.7, 1.5));
        break;
      case 'spital':
        push(box(C.white, 2.4, 0.1, 2.4, 0, 0.21, 0));
        // A plain plus sign in the building's accent colour; deliberately not a red cross.
        push(box(C.teal, 1.6, 0.06, 0.44, 0, 0.29, 0));
        push(box(C.teal, 0.44, 0.06, 1.6, 0, 0.29, 0));
        break;
      case 'turm':
        push(box(shade(accent, 0.8), 2.2, 0.9, 2.2, 0, 0.61, 0));
        push(box(shade(accent, 0.65), 1.2, 0.7, 1.2, 0, 1.41, 0));
        push(box(C.steel, 0.12, 2.4, 0.12, 0, 2.96, 0));
        push(box(C.red, 0.22, 0.22, 0.22, 0, 4.2, 0));
        break;
    }
  }

  /** A red plate with a symbol for what is running out: a coin, a clock or a cracked wall. */
  function addWarningSign(parts: TowerPart[], chunk: number, gauge: GaugeKey): void {
    const push = (part: Part) => parts.push({ ...part, chunk });
    push(box(C.red, 1.2, 1.2, 0.16, 0, 0, 0));
    push(box(C.red, 0.3, 0.3, 0.16, -0.36, -0.7, 0));
    const front = 0.1;
    if (gauge === 'budget') {
      push(box(C.yellow, 0.78, 0.78, 0.1, 0, 0, front));
      push(box(C.coinDark, 0.16, 0.5, 0.12, 0, 0, front + 0.02));
    } else if (gauge === 'zeit') {
      push(box(C.white, 0.82, 0.82, 0.1, 0, 0, front));
      push(box(C.ink, 0.1, 0.34, 0.12, 0, 0.13, front + 0.02));
      push(box(C.ink, 0.3, 0.1, 0.12, 0.12, 0, front + 0.02));
    } else {
      push(box(C.paleBlue, 0.82, 0.82, 0.1, 0, 0, front));
      push(box(C.ink, 0.12, 0.3, 0.12, 0.14, 0.24, front + 0.02));
      push(box(C.ink, 0.3, 0.12, 0.12, 0, 0.06, front + 0.02));
      push(box(C.ink, 0.12, 0.34, 0.12, -0.14, -0.2, front + 0.02));
    }
  }

  function addWorker(parts: Part[], x: number, z: number, seed: number): void {
    const vest = seed % 2 === 0 ? C.orange : C.amber;
    const helmet = seed % 2 === 0 ? C.amber : C.orange;
    const skin = SKIN[seed % SKIN.length] ?? C.skinA;
    const y = PLOT_TOP;
    parts.push(
      box(C.trousers, 0.34, 0.42, 0.24, x, y + 0.21, z),
      box(vest, 0.42, 0.44, 0.28, x, y + 0.64, z),
      box(skin, 0.3, 0.28, 0.28, x, y + 1, z),
      box(helmet, 0.36, 0.14, 0.34, x, y + 1.2, z),
    );
  }

  /**
   * M-28: what was done about an event, as a part of the building. Avoiding puts up a green
   * hoarding, mitigating a scaffold with a net, transferring a blue shield. Each has its own
   * shape, so colour is not the only way to tell them apart.
   */
  /** Puts boxes on one of the two faces of a module that look at the camera. */
  function onFace(parts: TowerPart[], chunk: number, onX: boolean) {
    const face = MODULE / 2 + 0.07;
    return (along: number, y: number, out: number, w: number, h: number, d: number, c: number) =>
      parts.push({
        ...(onX ? box(c, d, h, w, face + out, y, along) : box(c, w, h, d, along, y, face + out)),
        chunk,
      });
  }

  function addMeasure(parts: TowerPart[], chunk: number, measure: MeasureMark, n: number): void {
    // Alternate between the two faces towards the camera, so two measures on one floor both show.
    addMeasurePart(parts, chunk, measure.strategy, n % 2 === 1);
  }

  /**
   * P-79: a building plot on a face of the building. Undecided it is an empty frame, left
   * empty on purpose it carries a small flag, otherwise the part of its measure. What an
   * event did there shows as a plate with its own sign: tick, bar or dot.
   */
  function addPlot(parts: TowerPart[], chunk: number, plot: PlotSpot, onX: boolean): void {
    const at = onFace(parts, chunk, onX);
    const frame = (color: number, size: number, thick: number, out: number) => {
      at(0, size / 2, out, size + thick, thick, 0.06, color);
      at(0, -size / 2, out, size + thick, thick, 0.06, color);
      at(-size / 2, 0, out, thick, size, 0.06, color);
      at(size / 2, 0, out, thick, size, 0.06, color);
    };
    if (plot.part === 'leer') {
      at(-0.3, -0.1, 0.1, 0.08, 1, 0.08, C.steel);
      at(0, 0.22, 0.1, 0.52, 0.32, 0.05, C.white);
    } else if (plot.part !== null) {
      addMeasurePart(parts, chunk, plot.part, onX);
    } else if (plot.outcome === null) {
      frame(C.white, 1.1, 0.08, 0);
    }
    if (plot.selected) frame(C.vividYellow, 1.36, 0.12, 0.04);
    if (plot.outcome === null) return;
    if (plot.outcome === 'broken') {
      // The part is torn: dark gashes across it and rubble on the ledge.
      at(-0.2, 0.1, 0.2, 0.16, 0.9, 0.08, C.ink);
      at(0.15, -0.2, 0.2, 0.6, 0.14, 0.08, C.ink);
      at(0.3, -0.55, 0.22, 0.26, 0.2, 0.26, C.debris);
      at(-0.4, -0.58, 0.22, 0.18, 0.14, 0.18, C.debris);
    }
    const tone = { held: C.green, broken: C.vividRed, spared: C.blue }[plot.outcome];
    at(0.5, 0.52, 0.26, 0.5, 0.5, 0.08, tone);
    if (plot.outcome === 'held') {
      at(0.58, 0.54, 0.31, 0.1, 0.3, 0.06, C.white);
      at(0.42, 0.44, 0.31, 0.18, 0.1, 0.06, C.white);
    } else if (plot.outcome === 'broken') {
      at(0.5, 0.52, 0.31, 0.34, 0.1, 0.06, C.white);
    } else {
      at(0.5, 0.52, 0.31, 0.14, 0.14, 0.06, C.white);
    }
  }

  /**
   * P-80: a sign on a face of the building. Unchecked it is a hairline crack, a lamp or a
   * siren, larger the longer it has been there. Checked it shows what was found, each state
   * with its own shape: a tick, a red crack, a camera, a patch, a hole.
   */
  function addSign(parts: TowerPart[], chunk: number, sign: SiteSign, onX: boolean): void {
    const at = onFace(parts, chunk, onX);
    const grow = 0.6 + 0.2 * Math.min(3, Math.max(1, sign.size));
    const crack = (color: number, thick: number) => {
      // A zigzag that gains a limb with every step of size.
      at(-0.1 * grow, 0.25 * grow, 0.02, thick, 0.5 * grow, 0.06, color);
      at(0.05 * grow, 0, 0.02, 0.4 * grow, thick, 0.06, color);
      if (sign.size >= 2) at(0.2 * grow, -0.22 * grow, 0.02, thick, 0.5 * grow, 0.06, color);
      if (sign.size >= 3) {
        at(-0.3 * grow, 0.45 * grow, 0.02, 0.45 * grow, thick, 0.06, color);
        at(0.38 * grow, -0.45 * grow, 0.02, 0.4 * grow, thick, 0.06, color);
      }
    };
    const plate = (color: number) => at(0.45, 0.5, 0.2, 0.46, 0.46, 0.08, color);
    switch (sign.state) {
      case 'open':
        if (sign.look === 'riss') {
          crack(C.ink, 0.07);
        } else if (sign.look === 'lampe') {
          at(0, 0.3, 0.1, 0.1, 0.5, 0.1, C.steel);
          at(0, -0.05 * grow, 0.16, 0.42 * grow, 0.42 * grow, 0.2, C.vividYellow);
          at(0, -0.05 * grow, 0.28, 0.2 * grow, 0.2 * grow, 0.06, C.white);
        } else {
          at(0, -0.3, 0.14, 0.6 * grow, 0.16, 0.3, C.slate);
          at(0, -0.02, 0.14, 0.42 * grow, 0.44 * grow, 0.26, C.vividOrange);
          at(0, -0.02, 0.28, 0.44 * grow, 0.1, 0.06, C.white);
        }
        break;
      case 'cleared':
        plate(C.green);
        at(0.53, 0.52, 0.25, 0.1, 0.28, 0.06, C.white);
        at(0.38, 0.43, 0.25, 0.16, 0.1, 0.06, C.white);
        break;
      case 'found':
        crack(C.vividRed, 0.12);
        break;
      case 'watched':
        crack(C.vividRed, 0.12);
        at(0.5, -0.35, 0.3, 0.1, 0.5, 0.1, C.steel);
        at(0.5, 0, 0.3, 0.36, 0.26, 0.3, C.slate);
        at(0.5, 0, 0.46, 0.16, 0.16, 0.06, C.paleBlue);
        break;
      case 'fixed':
        at(0, 0, 0.04, 1, 0.9, 0.08, C.crateLight);
        at(0, 0.25, 0.1, 1.1, 0.1, 0.06, C.steel);
        at(0, -0.25, 0.1, 1.1, 0.1, 0.06, C.steel);
        break;
      case 'broken':
        at(0, 0, 0.04, 1.1, 1, 0.1, C.ink);
        at(-0.3, 0.3, 0.08, 0.4, 0.3, 0.1, C.debris);
        at(0.35, -0.6, 0.2, 0.3, 0.22, 0.3, C.debris);
        at(-0.3, -0.62, 0.2, 0.2, 0.16, 0.2, C.debris);
        plate(C.vividRed);
        at(0.45, 0.5, 0.25, 0.32, 0.1, 0.06, C.white);
        break;
    }
    if (sign.selected) {
      for (const side of [-0.7, 0.7]) at(side, 0, 0.06, 0.1, 1.3, 0.06, C.vividYellow);
      for (const end of [-0.65, 0.65]) at(0, end, 0.06, 1.5, 0.1, 0.06, C.vividYellow);
    }
  }

  /**
   * P-81: the annex in front of the tower: a row of parts on two floors, each a block with
   * its feature on the face towards the camera. What the inspection brought shows by shape:
   * a tick, a hole with rubble, a crack with a red bar, a dent with a red bar.
   */
  function addAnnex(
    parts: TowerPart[],
    chunks: Chunk[],
    visual: LotVisual,
    annex: AnnexModel,
  ): void {
    const A = TUNING.annex;
    const columns = Math.ceil(annex.parts.length / 2);
    annex.parts.forEach((part, i) => {
      const column = i % columns;
      const row = Math.floor(i / columns);
      const chunk = chunks.length;
      const home = new Vector3(
        A.x + (column - (columns - 1) / 2) * A.pitch,
        A.block / 2 + row * A.pitch,
        A.z,
      );
      chunks.push({ kind: 'fixed', floor: 0, seed: i, home, rotation: new Euler() });
      const add = (c: number, w: number, h: number, d: number, x: number, y: number, z: number) =>
        parts.push({ ...box(c, w, h, d, x, y, z), chunk });
      const front = A.block / 2;
      const gone = part.state === 'crumbled';
      if (gone) {
        // The shell is left: floor, back and one post, with the rubble of what was hollow.
        add(C.slate, A.block, 0.1, A.block, 0, -front + 0.05, 0);
        add(C.ink, A.block, A.block, 0.1, 0, 0, -front + 0.05);
        add(C.debris, 0.4, 0.26, 0.36, -0.2, -front + 0.23, 0.2);
        add(C.debris, 0.28, 0.2, 0.26, 0.28, -front + 0.2, 0.34);
        add(C.debris, 0.2, 0.14, 0.2, 0.05, -front + 0.17, 0.5);
      } else {
        add(i % 2 === 0 ? C.wallCream : C.offWhite, A.block, A.block, A.block, 0, 0, 0);
        const f = front + 0.03;
        switch (part.look) {
          case 'tuer':
            add(C.crane, 0.5, 0.85, 0.06, 0, -0.12, f);
            add(C.ink, 0.08, 0.08, 0.08, 0.15, -0.12, f + 0.03);
            break;
          case 'fenster':
            add(GLASS, 0.6, 0.5, 0.06, 0, 0.1, f);
            add(C.white, 0.66, 0.06, 0.08, 0, -0.18, f);
            break;
          case 'rohr':
            add(C.steel, 0.16, 0.9, 0.16, -0.2, 0, f + 0.05);
            add(C.steel, 0.5, 0.16, 0.16, 0.05, 0.3, f + 0.05);
            break;
          case 'tafel':
            add(C.white, 0.66, 0.46, 0.06, 0, 0.1, f);
            add(C.ink, 0.44, 0.06, 0.08, 0, 0.18, f);
            add(C.ink, 0.3, 0.06, 0.08, -0.07, 0.03, f);
            break;
          case 'wand':
            add(C.slate, 0.9, 0.06, 0.06, 0, 0.2, f);
            add(C.slate, 0.9, 0.06, 0.06, 0, -0.2, f);
            break;
        }
        if (part.state === 'missed' || part.state === 'damaged') {
          add(C.ink, 0.08, 0.6, 0.08, -0.32, 0.05, f + 0.04);
          add(C.ink, 0.3, 0.08, 0.08, -0.2, -0.2, f + 0.04);
        }
      }
      const mark = (color: number) => add(color, 0.34, 0.34, 0.08, 0.36, 0.36, front + 0.1);
      const sign = front + 0.15;
      if (part.state === 'knocked') {
        // The mark of the hammer: a pale ring where it struck.
        mark(C.vividYellow);
        add(C.ink, 0.14, 0.14, 0.06, 0.36, 0.36, sign);
      } else if (part.state === 'solid') {
        mark(C.green);
        add(C.white, 0.08, 0.22, 0.06, 0.42, 0.38, sign);
        add(C.white, 0.14, 0.08, 0.06, 0.31, 0.3, sign);
      } else if (part.state === 'missed' || part.state === 'damaged') {
        mark(C.vividRed);
        add(C.white, 0.24, 0.08, 0.06, 0.36, 0.36, sign);
      } else if (gone) {
        add(C.green, 0.34, 0.34, 0.08, 0.36, 0.36, -front + 0.14);
        add(C.white, 0.08, 0.22, 0.06, 0.42, 0.38, -front + 0.19);
        add(C.white, 0.14, 0.08, 0.06, 0.31, 0.3, -front + 0.19);
      }
      if (part.selected) {
        const edge = A.block / 2 + 0.04;
        for (const side of [-edge, edge]) {
          add(C.vividYellow, 0.1, A.block + 0.18, 0.1, side, 0, front + 0.05);
          add(C.vividYellow, A.block + 0.18, 0.1, 0.1, 0, side, front + 0.05);
        }
      }
      if (part.pickable) {
        visual.pins.push({
          siteId: part.id,
          position: new Vector3(home.x, home.y - PLOT_TOP + 0.25, home.z + front),
          selected: part.selected,
        });
      }
    });
  }

  function addMeasurePart(
    parts: TowerPart[],
    chunk: number,
    strategy: MeasureMark['strategy'],
    onX: boolean,
  ): void {
    const at = onFace(parts, chunk, onX);
    switch (strategy) {
      case 'vermeiden':
        at(0, -0.1, 0, 1.5, 0.8, 0.08, C.green);
        at(0, -0.1, 0.05, 1.5, 0.14, 0.04, C.white);
        break;
      case 'vermindern':
        at(-0.6, 0, 0.12, 0.1, 1.3, 0.1, C.steel);
        at(0.6, 0, 0.12, 0.1, 1.3, 0.1, C.steel);
        at(0, -0.45, 0.14, 1.4, 0.08, 0.3, C.crateLight);
        at(0, 0.15, 0.06, 1.2, 0.6, 0.04, C.vividOrange);
        break;
      case 'uebertragen':
        at(0, 0, 0, 0.9, 0.9, 0.08, C.blue);
        at(0, 0.05, 0.05, 0.5, 0.5, 0.04, C.white);
        at(0, -0.45, 0, 0.5, 0.2, 0.08, C.blue);
        break;
    }
  }

  /**
   * M-28: the event in the picture. Each look has its own prop: clouds, a lorry that stands,
   * an empty workplace, sparks at a switch box, a figure with a briefcase. A sign above says
   * what state it is in, by shape as well as colour: «!» while it looms, a bar once it struck.
   */
  function addThreat(
    parts: TowerPart[],
    chunks: Chunk[],
    threat: NonNullable<LotModel['threat']>,
    top: number,
    cloudHeight: number = TUNING.event.cloudHeight,
  ): void {
    const E = TUNING.event;
    const prop = chunks.length;
    const high = threat.look === 'sturm';
    const home = high ? new Vector3(0, top + cloudHeight, 0) : new Vector3(E.spot.x, 0, E.spot.z);
    // On the ground the prop stands along the free edge of the plot, clear of crates and workers.
    chunks.push({
      kind: 'threat',
      floor: 0,
      seed: 0,
      home,
      rotation: new Euler(0, high ? 0 : Math.PI / 2, 0),
    });
    const add = (color: number, w: number, h: number, d: number, x: number, y: number, z = 0) =>
      parts.push({ ...box(color, w, h, d, x, y, z), chunk: prop });
    switch (threat.look) {
      case 'sturm':
        for (const [cx, cz, size] of [
          [-1.6, 0.4, 1],
          [0.4, -0.6, 1.25],
          [1.9, 0.7, 0.9],
        ] as const) {
          add(C.slate, 2.2 * size, 0.7 * size, 1.5 * size, cx, 0, cz);
          add(C.steel, 1.4 * size, 0.5 * size, 1.1 * size, cx + 0.3, 0.5 * size, cz);
        }
        break;
      case 'lieferverzug':
        add(C.van, 1.7, 0.9, 0.9, 0.3, 0.75);
        add(C.carOrange, 0.7, 0.7, 0.9, -0.95, 0.65);
        add(C.carGlass, 0.3, 0.3, 0.8, -1.18, 0.8);
        for (const wheel of [-0.9, 0.7]) add(C.ink, 0.36, 0.36, 1, wheel, 0.18);
        add(C.amber, 0.14, 0.14, 0.14, -0.95, 1.08);
        break;
      case 'ausfall':
        add(C.crate, 1.2, 0.1, 0.5, 0, 0.45);
        for (const leg of [-0.5, 0.5]) add(C.steel, 0.1, 0.45, 0.4, leg, 0.22);
        add(C.yellow, 0.34, 0.2, 0.34, -0.25, 0.6);
        add(C.steel, 0.4, 0.16, 0.2, 0.3, 0.58);
        break;
      case 'defekt':
        add(C.slate, 0.7, 1.1, 0.5, 0, 0.55);
        add(C.ink, 0.5, 0.3, 0.04, 0, 0.75, 0.27);
        for (let k = 0; k < 4; k++) {
          add(
            C.vividYellow,
            0.12,
            0.12,
            0.12,
            (hash(k + 970) - 0.5) * 0.9,
            1.2 + hash(k + 980) * 0.5,
            0.2,
          );
        }
        break;
      case 'behoerde':
        add(C.trousers, 0.26, 0.5, 0.2, 0, 0.25);
        add(C.slate, 0.34, 0.5, 0.24, 0, 0.75);
        add(C.skinB, 0.28, 0.28, 0.26, 0, 1.14);
        add(C.crate, 0.34, 0.26, 0.1, 0.32, 0.42);
        break;
      case 'generisch':
        add(C.steel, 0.12, 1.1, 0.12, 0, 0.55);
        add(C.amber, 0.7, 0.5, 0.1, 0, 1.2);
        break;
    }

    const sign = chunks.length;
    chunks.push({
      kind: 'threatSign',
      floor: 0,
      seed: 0,
      home: high
        ? new Vector3(0, top + cloudHeight - 1.5, 2.6)
        : new Vector3(E.spot.x, 2.5, E.spot.z),
      rotation: new Euler(0, Math.PI / 4, 0),
    });
    const struck = threat.state === 'struck';
    const plate = struck ? C.vividRed : threat.state === 'passed' ? C.green : C.amber;
    parts.push({ ...box(plate, 0.9, 0.9, 0.14, 0, 0, 0), chunk: sign });
    if (struck) {
      parts.push({ ...box(C.white, 0.6, 0.16, 0.18, 0, 0, 0), chunk: sign });
    } else if (threat.state === 'announced') {
      parts.push({ ...box(C.ink, 0.14, 0.36, 0.18, 0, 0.1, 0), chunk: sign });
      parts.push({ ...box(C.ink, 0.14, 0.12, 0.18, 0, -0.26, 0), chunk: sign });
    } else {
      parts.push({ ...box(C.white, 0.16, 0.5, 0.18, 0.12, 0.02, 0), chunk: sign });
      parts.push({ ...box(C.white, 0.3, 0.16, 0.18, -0.12, -0.16, 0), chunk: sign });
    }

    if (threat.look === 'sturm' && struck) {
      for (let k = 0; k < E.rainDrops; k++) {
        const drop = chunks.length;
        chunks.push({
          kind: 'rain',
          floor: 0,
          seed: k,
          home: new Vector3(
            (hash(k + 930) - 0.5) * 6,
            top + cloudHeight,
            (hash(k + 940) - 0.5) * 4,
          ),
          rotation: new Euler(),
        });
        parts.push({ ...box(C.paleBlue, 0.06, 0.7, 0.06, 0, 0, 0), chunk: drop });
      }
    }
  }

  /** A small prop that tells the places of the tour apart; plain boxes, like everything else. */
  function addPlaceProp(parts: TowerPart[], chunk: number, marker: TourMarker): void {
    const add = (color: number, w: number, h: number, d: number, x: number, y: number, z = 0) =>
      parts.push({ ...box(color, w, h, d, x, y, z), chunk });
    switch (marker.ort) {
      case 'lager':
        add(C.crate, 0.8, 0.5, 0.8, 0.5, 0.25);
        add(C.crateLight, 0.6, 0.4, 0.6, 0.45, 0.7);
        break;
      case 'kran':
        add(C.crane, 0.5, 1.5, 0.5, 0, 0.75);
        add(C.crane, 1.5, 0.16, 0.2, 0.5, 1.5);
        break;
      case 'container':
        add(C.blue, 1.5, 0.8, 0.7, 0, 0.4);
        add(C.offWhite, 0.4, 0.5, 0.04, 0.2, 0.42, 0.37);
        break;
      case 'geruest':
        for (const side of [-0.6, 0.6]) add(C.steel, 0.1, 1.6, 0.1, side, 0.8);
        add(C.crateLight, 1.4, 0.08, 0.5, 0, 0.8);
        add(C.crateLight, 1.4, 0.08, 0.5, 0, 1.5);
        break;
      case 'zufahrt':
        add(C.steel, 0.16, 0.9, 0.16, -0.8, 0.45);
        add(C.red, 1.7, 0.12, 0.12, 0, 0.85);
        add(C.white, 0.5, 0.13, 0.13, 0, 0.85);
        break;
      case 'baubuero':
        add(C.offWhite, 1.2, 0.9, 0.9, 0, 0.45);
        add(GLASS, 0.5, 0.36, 0.04, -0.1, 0.55, 0.46);
        add(C.slate, 1.3, 0.1, 1, 0, 0.95);
        break;
      case 'team':
        add(C.crate, 0.9, 0.34, 0.5, 0, 0.17);
        add(C.offWhite, 0.4, 0.04, 0.3, 0, 0.36);
        break;
      case 'material':
        for (let k = 0; k < 3; k++)
          add(C.crateLight, 1.3, 0.14, 0.34, 0, 0.07 + k * 0.15, k * 0.04);
        add(C.steel, 0.14, 0.14, 1.2, 0.5, 0.52);
        break;
      case 'nachbarn':
        add(C.wallCream, 0.8, 0.6, 0.7, 0, 0.3);
        add(C.roofRed, 0.9, 0.2, 0.8, 0, 0.7);
        break;
      case 'technik':
        add(C.slate, 0.6, 1, 0.5, 0, 0.5);
        add(C.amber, 0.16, 0.12, 0.04, 0, 0.8, 0.26);
        break;
    }
  }

  /**
   * M-15: the tour in the picture. Every place gets a small prop and a pin; the drone hovers
   * over the site. What a pin shows follows the model alone: orange where the drone raised
   * the alarm, dark once judged, green or red in the resolution.
   */
  function addTour(
    parts: TowerPart[],
    chunks: Chunk[],
    visual: LotVisual,
    markers: readonly TourMarker[],
  ): void {
    const T = TUNING.tour;
    markers.forEach((marker, index) => {
      // P-75: a place of a phase's game lies on a ring round the building; the tour of a
      // level keeps its fixed spots.
      const radius = marker.at ? T.ringRadius[marker.at.ring] : 0;
      const spot = marker.at
        ? { x: Math.sin(marker.at.angle) * radius, z: Math.cos(marker.at.angle) * radius }
        : T.spots[marker.ort];
      const prop = chunks.length;
      chunks.push({
        kind: 'fixed',
        floor: 0,
        seed: index,
        home: new Vector3(spot.x, 0, spot.z),
        rotation: new Euler(0, hash(index + 900) * 0.6 - 0.3, 0),
      });
      addPlaceProp(parts, prop, marker);

      const pin = chunks.length;
      const home = new Vector3(spot.x, T.pinHeight, spot.z);
      // `floor` carries whether the place is selected, `seed` its turn in the drone's round.
      chunks.push({
        kind: 'pin',
        floor: marker.selected ? 1 : 0,
        seed: index,
        home,
        rotation: new Euler(0, Math.PI / 4, 0),
      });
      let head: number = marker.marked ? C.vividOrange : C.offWhite;
      if (marker.judged) head = C.slate;
      if (marker.verdict === 'right') head = C.green;
      if (marker.verdict === 'wrong') head = C.vividRed;
      parts.push({ ...box(C.ink, 0.1, 0.9, 0.1, 0, -0.55, 0), chunk: pin });
      parts.push({ ...box(head, 0.62, 0.62, 0.62, 0, 0.2, 0), chunk: pin });
      // A mark on the head, so colour is never the only signal: «!» for the drone's alarm,
      // a bar once judged.
      if (marker.verdict === null && marker.judged) {
        parts.push({ ...box(C.white, 0.36, 0.12, 0.66, 0, 0.2, 0), chunk: pin });
      } else if (marker.verdict === null && marker.marked) {
        parts.push({ ...box(C.white, 0.12, 0.3, 0.66, 0, 0.28, 0), chunk: pin });
        parts.push({ ...box(C.white, 0.12, 0.1, 0.66, 0, 0.02, 0), chunk: pin });
      }
      visual.pins.push({ siteId: marker.siteId, position: home, selected: marker.selected });
    });

    const drone = chunks.length;
    chunks.push({
      kind: 'drone',
      floor: 0,
      seed: 0,
      home: new Vector3(0, T.droneHeight, 0),
      rotation: new Euler(),
    });
    parts.push({ ...box(C.ink, 0.6, 0.18, 0.6, 0, 0, 0), chunk: drone });
    parts.push({ ...box(C.amber, 0.2, 0.12, 0.2, 0, -0.14, 0), chunk: drone });
    for (const [ax, az] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      parts.push({ ...box(C.steel, 0.5, 0.06, 0.1, ax * 0.42, 0.06, az * 0.42), chunk: drone });
      parts.push({ ...box(C.offWhite, 0.44, 0.04, 0.44, ax * 0.6, 0.12, az * 0.6), chunk: drone });
    }
  }

  /**
   * P-78: a slab of three by three fields with crates. Green fields in the low corner, red
   * in the high one, as a risk matrix is coloured. What a crate looks like follows the model
   * alone; shape tells the states apart, not colour only.
   */
  function addSlab(
    parts: TowerPart[],
    chunks: Chunk[],
    visual: LotVisual,
    slab: SlabModel,
    x: number,
    y: number,
    z: number,
  ): void {
    const S = TUNING.slab;
    const chunk = chunks.length;
    const home = new Vector3(x, y + S.lift, z);
    chunks.push({
      kind: 'slab',
      floor: 0,
      // `seed` carries the strain: the animation only needs to know how much it trembles.
      seed: slab.strain,
      home,
      rotation: new Euler(slab.tilt.z * S.maxTilt, 0, -slab.tilt.x * S.maxTilt),
    });
    const addToSlab = (
      color: number,
      w: number,
      h: number,
      d: number,
      px: number,
      py: number,
      pz: number,
    ) => parts.push({ ...box(color, w, h, d, px, py, pz), chunk });
    const add = addToSlab;
    const pitch = S.field + S.joint;
    const edge = pitch * 3 + S.joint;
    add(C.ink, edge, S.thickness, edge, 0, 0, 0);
    const top = S.thickness / 2;
    // K-05: where the interface writes the names of the two axes and their three steps, and
    // what the slab says as a whole. The words are HTML above the picture, not part of it.
    const label = (siteId: string, lx: number, ly: number, lz: number) =>
      visual.pins.push({
        siteId,
        position: new Vector3(home.x + lx, home.y + ly, home.z + lz),
        selected: false,
        label: true,
      });
    const rim = edge / 2;
    for (let step = 0; step < 3; step++) {
      label(`tick:a:${step}`, (step - 1) * pitch, top, rim + S.labelGap);
      label(`tick:w:${step}`, -rim - S.labelGap, top, (1 - step) * pitch);
    }
    // The name of an axis stands with its middle step; the style sheet sets it above or below.
    label('axis:a', 0, top, rim + S.labelGap);
    label('axis:w', -rim - S.labelGap, top, 0);
    label('note:strain', 0, top + S.noteLift, -rim);
    const FIELD = [C.green, C.green, C.amber, C.amber, C.vividOrange, C.vividOrange, C.vividRed];
    for (let col = 0; col < 3; col++) {
      for (let row = 0; row < 3; row++) {
        const fx = (col - 1) * pitch;
        // Row 0, the lowest probability, lies at the front.
        const fz = (1 - row) * pitch;
        const weight = (col + 1) * (row + 1);
        add(FIELD[Math.min(6, weight - 1)] ?? C.amber, S.field, 0.06, S.field, fx, top + 0.03, fz);
        if (slab.movable) {
          visual.pins.push({
            siteId: `field:${col}:${row}`,
            position: new Vector3(home.x + fx, home.y + top, home.z + fz + S.fieldButton),
            selected: false,
          });
        }
        const here = slab.crates.filter((crate) => crate.col === col && crate.row === row);
        here.forEach((crate, i) => {
          const perLayer = S.crateSpots.length;
          const spot = S.crateSpots[i % perLayer];
          const cx = fx + (spot?.[0] ?? 0);
          const cz = fz + (spot?.[1] ?? 0);
          const lift = crate.selected ? 0.16 : 0;
          const cy = top + 0.06 + S.crate / 2 + Math.floor(i / perLayer) * S.crate + lift;
          const size = S.crate;
          const pin = new Vector3(home.x + cx, home.y + cy, home.z + cz);
          let add = addToSlab;
          if (crate.from) {
            // P-158: a crate that was put on the wrong field is a chunk of its own, so it can
            // slide to where it belongs. The slab is at rest by then, so nothing tilts it.
            const own = chunks.length;
            chunks.push({
              kind: 'crate',
              floor: 0,
              seed: i,
              home: new Vector3(home.x, home.y, home.z),
              rotation: new Euler(0, 0, 0),
              slide: {
                from: new Vector3(
                  (crate.from.col - col) * pitch,
                  top + 0.06 + S.crate / 2 - cy,
                  (row - crate.from.row) * pitch,
                ),
                pin,
                rest: pin.clone(),
              },
            });
            add = (color, w, h, d, px, py, pz) =>
              parts.push({ ...box(color, w, h, d, px, py, pz), chunk: own });
          }
          add(crate.look === 'open' ? C.crateLight : C.crate, size, size, size, cx, cy, cz);
          const lid = cy + size / 2;
          if (crate.verdict !== null) {
            const tone = { right: C.green, near: C.amber, wrong: C.vividRed }[crate.verdict];
            add(tone, size + 0.04, 0.06, size + 0.04, cx, lid + 0.03, cz);
            // A bar across a wrong crate, so the verdict does not rest on colour.
            if (crate.verdict === 'wrong') add(C.white, size + 0.06, 0.07, 0.1, cx, lid + 0.04, cz);
          } else if (crate.look === 'open') {
            // The sticker of the AI: an orange label with a mark.
            add(C.vividOrange, size * 0.6, 0.04, size * 0.6, cx, lid + 0.02, cz);
            add(C.white, 0.07, 0.05, size * 0.4, cx, lid + 0.03, cz);
          } else if (crate.look === 'checked') {
            add(C.green, size + 0.04, 0.1, size + 0.04, cx, cy, cz);
            add(C.white, size * 0.5, 0.04, size * 0.5, cx, lid + 0.02, cz);
          }
          if (crate.strapped) {
            add(C.ink, 0.08, size + 0.05, size + 0.05, cx, cy, cz);
            add(C.ink, size + 0.05, size + 0.05, 0.08, cx, cy, cz);
          }
          if (crate.selected) {
            // The crate in hand floats and carries a marker above it.
            add(C.white, 0.16, 0.16, 0.16, cx, lid + 0.42, cz);
            add(C.ink, 0.08, 0.2, 0.08, cx, lid + 0.24, cz);
          }
          visual.pins.push({
            siteId: `crate:${crate.id}`,
            position: pin,
            selected: crate.selected,
          });
        });
      }
    }
  }

  function lotKey(lot: LotModel): string {
    return `${night ? 'n' : 'd'}${JSON.stringify(lot)}`;
  }

  function buildLot(
    lot: LotModel,
    index: number,
    count: number,
    previous: LotVisual | undefined,
  ): LotVisual {
    const group = new Group();
    const position = lotPosition(index, count);
    group.position.set(position.x, 0, position.z);
    const pivot = new Group();
    pivot.position.y = PLOT_TOP;
    group.add(pivot);

    // Things that stand on the ground and do not lean with the tower.
    const base: Part[] = [];
    const locked = lot.status === 'locked';
    const roofed = lot.status === 'done' || lot.finished;
    base.push(box(locked ? C.plotLocked : C.plot, 8.4, 0.14, 8.4, 0, PLOT_TOP - 0.07, 0));
    if (locked) {
      for (let k = -2; k <= 2; k++) {
        for (const side of [-1, 1]) {
          base.push(box(C.fence, 0.2, 0.9, 0.2, k * 2, PLOT_TOP + 0.45, side * 4));
          base.push(box(C.fence, 0.2, 0.9, 0.2, side * 4, PLOT_TOP + 0.45, k * 2));
        }
      }
      for (const side of [-1, 1]) {
        base.push(box(C.yellow, 8, 0.14, 0.08, 0, PLOT_TOP + 0.7, side * 4));
        base.push(box(C.yellow, 0.08, 0.14, 8, side * 4, PLOT_TOP + 0.7, 0));
      }
    } else if (!roofed) {
      // G-43: with a gauge in the critical range the workers keep their distance.
      const back = lot.building && lot.building.warnings.length > 0 ? 1.22 : 1;
      addWorker(base, 3.2 * back, 3.4 * back, index);
      addWorker(base, 3.8 * back, 2.6 * back, index + 1);
      addWorker(base, -3.3 * back, 3.5 * back, index + 2);
      addWorker(base, 3.4 * back, -3.2 * back, index + 3);
      base.push(box(C.crate, 0.9, 0.5, 0.9, -3.2, PLOT_TOP + 0.25, 2.2));
      base.push(box(C.crateLight, 0.7, 0.4, 0.7, -3.1, PLOT_TOP + 0.7, 2.3));
      for (const [cx, cz] of [
        [-3.9, -3.9],
        [3.9, -3.9],
        [-3.9, 3.9],
        [3.9, 3.9],
      ] as const) {
        base.push(box(C.orange, 0.3, 0.5, 0.3, cx, PLOT_TOP + 0.25, cz));
      }
    }
    if (night && !locked && !roofed) {
      // N3: the masts the floodlights hang from.
      for (const side of [-1, 1]) {
        base.push(box(C.steel, 0.18, 5.4, 0.18, side * 4.3, PLOT_TOP + 2.7, 4.4));
        base.push(box(C.steel, 0.9, 0.3, 0.5, side * 4.1, PLOT_TOP + 5.5, 4.2));
        base.push(box(C.lampLight, 0.7, 0.12, 0.34, side * 4.1, PLOT_TOP + 5.32, 4.1));
      }
    }
    if (roofed) {
      // G-44: the site fence gives way to a forecourt with trees.
      for (const [cx, cz] of [
        [-3.5, 3.5],
        [3.5, 3.4],
        [3.4, -3.5],
      ] as const) {
        base.push(box(C.trunk, 0.3, 0.7, 0.3, cx, PLOT_TOP + 0.35, cz));
        base.push(box(C.treeMid, 1.1, 0.8, 1.1, cx, PLOT_TOP + 1.05, cz));
        base.push(box(C.treeLight, 0.8, 0.6, 0.8, cx, PLOT_TOP + 1.7, cz));
      }
      base.push(box(C.pavement, 2.2, 0.04, 3.4, 0, PLOT_TOP + 0.02, 3.3));
    }
    if (lot.rejected) {
      // B5: yellow and black tape closes the site until the building passes.
      for (const side of [-1, 1]) {
        for (let k = 0; k < 8; k++) {
          const color = k % 2 === 0 ? C.yellow : C.ink;
          base.push(box(color, 1.05, 0.16, 0.06, -3.68 + k * 1.05, PLOT_TOP + 0.75, side * 4.2));
          base.push(box(color, 0.06, 0.16, 1.05, side * 4.2, PLOT_TOP + 0.75, -3.68 + k * 1.05));
        }
        base.push(box(C.steel, 0.14, 0.9, 0.14, side * 4.2, PLOT_TOP + 0.45, 4.2));
        base.push(box(C.steel, 0.14, 0.9, 0.14, side * 4.2, PLOT_TOP + 0.45, -4.2));
      }
    }
    if (lot.collapsed) {
      // G-45: a red and white barrier closes the site. The word «Baustopp» stands in the result text.
      for (let stripe = 0; stripe < 6; stripe++) {
        base.push(
          box(
            stripe % 2 === 0 ? C.red : C.white,
            0.8,
            0.5,
            0.12,
            -2 + stripe * 0.8,
            PLOT_TOP + 1,
            4.3,
          ),
        );
      }
      base.push(box(C.steel, 0.14, 1.3, 0.14, -2.5, PLOT_TOP + 0.65, 4.3));
      base.push(box(C.steel, 0.14, 1.3, 0.14, 2.5, PLOT_TOP + 0.65, 4.3));
    }
    const baseMesh = buildMesh(base);
    group.add(baseMesh);

    const visual: LotVisual = {
      key: lotKey(lot),
      group,
      pivot,
      tower: null,
      parts: [],
      chunks: [],
      baseRotX: 0,
      baseRotZ: 0,
      wobble: 0,
      dirX: 0,
      dirZ: 0,
      floorCount: 0,
      collapsed: lot.collapsed,
      construction: lot.construction,
      dropStart: null,
      collapseStart: null,
      effectStart: null,
      roofStart: null,
      roofed,
      rotX: previous?.rotX ?? 0,
      rotZ: previous?.rotZ ?? 0,
      animated: false,
      dirty: true,
      tourStart: null,
      droneRound: 0,
      pins: [],
      drone:
        previous?.drone ??
        new Vector3(TUNING.tour.rest.x, TUNING.tour.droneHeight, TUNING.tour.rest.z),
      threat: null,
      slideStart: -Infinity,
    };

    const building = lot.building;
    if (!building) return visual;

    const tilt = (building.tiltDegrees * Math.PI) / 180;
    // Leaning towards +x means rotating around z in the negative sense, towards +z around x.
    visual.baseRotZ = -building.dirX * tilt;
    visual.baseRotX = building.dirZ * tilt;
    visual.wobble = building.wobble * (lot.status === 'active' ? 1 : 0.3);
    visual.dirX = building.dirX;
    visual.dirZ = building.dirZ;
    visual.floorCount = building.floors.length;
    // The lean eases from where the tower stood before; with reduced motion it is simply there.
    if (reducedMotion || !previous) {
      visual.rotX = visual.baseRotX;
      visual.rotZ = visual.baseRotZ;
    }
    pivot.rotation.set(visual.rotX, 0, visual.rotZ);

    const palette = FACADES[building.kind].walls;
    const parts = visual.parts;
    const chunks = visual.chunks;
    const footprint = MODULE * 2;

    /** Per floor the module at the corner that faces the camera; measures are fixed to it. */
    const corner: number[] = [];
    building.floors.forEach((floor, f) => {
      for (let m = 0; m < 4; m++) {
        const mx = m % 2;
        const mz = m >> 1;
        const seed = index * 1000 + f * 10 + m;
        const jitter = floor.damage;
        const chunk = chunks.length;
        chunks.push({
          kind: 'module',
          floor: f,
          seed,
          home: new Vector3(
            floor.offsetX * footprint +
              (mx - 0.5) * MODULE +
              (hash(seed + 1) - 0.5) * 0.34 * jitter,
            f * FLOOR_HEIGHT + FLOOR_HEIGHT / 2,
            floor.offsetZ * footprint +
              (mz - 0.5) * MODULE +
              (hash(seed + 2) - 0.5) * 0.34 * jitter,
          ),
          rotation: new Euler(
            (hash(seed + 3) - 0.5) * 0.14 * jitter,
            (hash(seed + 4) - 0.5) * 0.5 * jitter,
            (hash(seed + 5) - 0.5) * 0.14 * jitter,
          ),
        });
        const color = palette[Math.floor(hash(seed) * palette.length)] ?? C.white;
        addModule(parts, chunk, building.kind, color, mx, mz, f === 0, jitter, seed);
        if (m === 3) corner[f] = chunk;
      }
      // P-72: a ledge marks where a new phase of the project begins. It belongs to the first
      // module of the floor, so it drops, leans and falls with it.
      const below = building.floors[f - 1];
      if (below && floor.section !== undefined && floor.section !== below.section) {
        const ledge = TUNING.tower.sectionLedge;
        parts.push({
          ...box(
            C.white,
            footprint + ledge.overhang,
            ledge.height,
            footprint + ledge.overhang,
            MODULE / 2,
            -FLOOR_HEIGHT / 2 + ledge.height / 2,
            MODULE / 2,
          ),
          chunk: (corner[f] ?? 3) - 3,
        });
      }
    });
    // M-28: a measure is part of the floor it was taken on, so it leans and stays with it.
    lot.measures.forEach((measure, n) => {
      const chunk = corner[measure.floor];
      if (chunk !== undefined) addMeasure(parts, chunk, measure, n);
    });
    /** Where the button of a part on a face lies, in the lot's coordinates. */
    const faceSpot = (home: Vector3, onX: boolean) => {
      const face = MODULE / 2 + 0.2;
      // The button is laid over the middle of the part, not over its ledge.
      return new Vector3(
        home.x + (onX ? face : 0),
        home.y - PLOT_TOP + 0.3,
        home.z + (onX ? 0 : face),
      );
    };
    // P-80: signs on their slots: four per floor, one on every module face that looks at
    // the camera, from the top down. So few floors are needed and a phone shows them all.
    if (lot.signs && !lot.collapsed) {
      const count = building.floors.length;
      for (const sign of lot.signs) {
        const f = count - 1 - (Math.floor(sign.slot / 4) % Math.max(1, count));
        const place = sign.slot % 4;
        const onX = place % 2 === 1;
        const cornerChunk = corner[f];
        // Places 0 and 1 are the two faces of the corner module, 2 and 3 those of its neighbours.
        const chunk =
          cornerChunk === undefined ? undefined : cornerChunk - (place < 2 ? 0 : onX ? 2 : 1);
        const home = chunk === undefined ? undefined : chunks[chunk]?.home;
        if (chunk === undefined || !home) continue;
        addSign(parts, chunk, sign, onX);
        if (sign.pickable) {
          visual.pins.push({
            siteId: sign.id,
            position: faceSpot(home, onX),
            selected: sign.selected,
          });
        }
      }
    }
    // P-79: the plots of the game in play, spread over the floors from the top down.
    if (lot.plots && !lot.collapsed) {
      const count = building.floors.length;
      const paired = count * 2 >= lot.plots.length;
      lot.plots.forEach((plot, i) => {
        const f = count - 1 - (paired ? Math.floor(i / 2) : i % count);
        const onX = (paired ? i : Math.floor(i / Math.max(1, count))) % 2 === 1;
        const chunk = corner[f];
        const home = chunk === undefined ? undefined : chunks[chunk]?.home;
        if (chunk === undefined || !home) return;
        addPlot(parts, chunk, plot, onX);
        if (!plot.pickable) return;
        visual.pins.push({
          siteId: plot.id,
          position: faceSpot(home, onX),
          selected: plot.selected,
        });
      });
    }

    const top = building.floors[building.floors.length - 1];
    const topX = (top?.offsetX ?? 0) * footprint;
    const topZ = (top?.offsetZ ?? 0) * footprint;
    const topY = building.floors.length * FLOOR_HEIGHT;
    const topChunk = chunks.length;
    chunks.push({
      kind: 'top',
      floor: building.floors.length - 1,
      seed: 0,
      home: new Vector3(topX, topY, topZ),
      rotation: new Euler(),
    });
    if (roofed) {
      addRoof(parts, topChunk, building.kind);
    } else if (lot.construction && !lot.slab && !lot.plots) {
      addCrane(parts, topChunk, -1, -1, 1);
      addCrane(parts, topChunk, 1, -1, -1);
    }

    if (lot.annex) addAnnex(parts, chunks, visual, lot.annex);
    // P-78: the slab takes the place of the module that would hang there.
    if (lot.slab && !lot.collapsed) {
      addSlab(parts, chunks, visual, lot.slab, topX, topY, topZ);
      // P-158: what has only just been resolved slides; what a reload finds simply stands.
      if (lot.slab.crates.some((crate) => crate.from) && previous && !reducedMotion) {
        visual.slideStart = previous.slideStart > -Infinity ? previous.slideStart : clock;
      }
    }

    if (lot.construction && !lot.slab && !lot.plots) {
      // The next module hangs from a cable that runs out of the picture, as on a real site.
      const hang = chunks.length;
      chunks.push({
        kind: 'hang',
        floor: 0,
        seed: 0,
        home: new Vector3(topX, topY + HANG_HEIGHT, topZ),
        rotation: new Euler(0, 0.3, 0),
      });
      const color = palette[(building.floors.length + index) % palette.length] ?? C.white;
      addModule(parts, hang, building.kind, color, 1, 1, false, 0, 99);
      parts.push({
        ...box(C.cable, 0.07, 60, 0.07, 0, 30 + FLOOR_HEIGHT / 2 + 0.3, 0),
        chunk: hang,
      });
      parts.push({ ...box(C.amber, 0.5, 0.3, 0.5, 0, FLOOR_HEIGHT / 2 + 0.15, 0), chunk: hang });
    }

    if (top && !lot.collapsed) {
      const floorY = topY - FLOOR_HEIGHT;
      for (let d = 0; d < 6; d++) {
        const angle = (d / 6) * Math.PI * 2;
        const dust = chunks.length;
        chunks.push({
          kind: 'dust',
          floor: 0,
          seed: d,
          home: new Vector3(
            topX + Math.cos(angle) * 2.5,
            floorY + 0.1,
            topZ + Math.sin(angle) * 2.5,
          ),
          rotation: new Euler(0, angle, 0),
        });
        parts.push({ ...box(C.smoke, 0.8, 0.6, 0.8, 0, 0, 0), chunk: dust });
      }
      if (top.damage === 0) {
        const flash = chunks.length;
        chunks.push({
          kind: 'flash',
          floor: 0,
          seed: 0,
          home: new Vector3(topX, floorY + FLOOR_HEIGHT / 2, topZ),
          rotation: new Euler(),
        });
        const reach = footprint / 2 + 0.22;
        parts.push(
          { ...box(C.green, footprint + 0.6, 0.16, 0.16, 0, 0, reach), chunk: flash },
          { ...box(C.green, footprint + 0.6, 0.16, 0.16, 0, 0, -reach), chunk: flash },
          { ...box(C.green, 0.16, 0.16, footprint + 0.6, reach, 0, 0), chunk: flash },
          { ...box(C.green, 0.16, 0.16, footprint + 0.6, -reach, 0, 0), chunk: flash },
        );
      }
    }
    // A piece lies on the ground for every floor built on a risky decision; the newest one falls.
    building.floors.forEach((floor, f) => {
      if (floor.damage < 1) return;
      const debris = chunks.length;
      const isTop = f === building.floors.length - 1;
      chunks.push({
        kind: isTop ? 'debris' : 'fixed',
        floor: f,
        seed: f,
        home: new Vector3(2.9 + hash(f + 80) * 0.8, 0.2, 2.6 - f * 0.45),
        rotation: new Euler(0, hash(f + 90) * 3, 0),
      });
      parts.push({ ...box(C.debris, 0.5, 0.4, 0.5, 0, 0, 0), chunk: debris });
    });
    if (lot.collapsed) {
      for (let d = 0; d < 8; d++) {
        const angle = (d / 8) * Math.PI * 2;
        const cloud = chunks.length;
        chunks.push({
          kind: 'collapseDust',
          floor: 0,
          seed: d,
          home: new Vector3(Math.cos(angle) * 2.8, 0.6, Math.sin(angle) * 2.8),
          rotation: new Euler(0, angle, 0),
        });
        parts.push({ ...box(C.smoke, 1, 1, 1, 0, 0, 0), chunk: cloud });
      }
    }

    const celebration = celebrationFor(lot.stars);
    if (roofed && celebration.flag) {
      // B5: a flag on the roof of a building passed with two or three stars.
      const flag = chunks.length;
      chunks.push({
        kind: 'fixed',
        floor: 0,
        seed: 0,
        home: new Vector3(topX - 1.5, topY, topZ + 1.5),
        rotation: new Euler(),
      });
      parts.push(
        { ...box(C.steel, 0.1, 2.2, 0.1, 0, 1.3, 0), chunk: flag },
        { ...box(C.yellow, 0.9, 0.5, 0.06, 0.5, 2.1, 0), chunk: flag },
      );
    }
    if (lot.status === 'active' && lot.finished && celebration.effect !== 'keine') {
      // N2: three bursts of forty blocks for three stars; a little paper on the site for two
      // (the rain across the whole picture is drawn by the interface).
      const sparks =
        celebration.effect === 'feuerwerk'
          ? TUNING.firework.bursts * TUNING.firework.sparksPerBurst
          : 40;
      const colors = [C.vividRed, C.yellow, C.teal, C.pink, C.blue, C.green];
      for (let k = 0; k < sparks; k++) {
        const spark = chunks.length;
        chunks.push({
          kind: celebration.effect === 'feuerwerk' ? 'firework' : 'confetti',
          floor: 0,
          seed: k,
          home: new Vector3(topX, topY + 2, topZ),
          rotation: new Euler(hash(k + 700) * 3, hash(k + 710) * 3, 0),
        });
        const color =
          celebration.effect === 'feuerwerk'
            ? colors[Math.floor(k / TUNING.firework.sparksPerBurst) % colors.length]
            : colors[k % colors.length];
        const size = celebration.effect === 'feuerwerk' ? TUNING.firework.sparkSize : 0.5;
        parts.push({ ...box(color ?? C.yellow, size, size, size, 0, 0, 0), chunk: spark });
      }
    }
    if (lot.rejected) {
      // B5: the inspector with a clipboard; no cheering and no collapse.
      const inspector = chunks.length;
      chunks.push({
        kind: 'inspector',
        floor: 0,
        seed: 0,
        home: new Vector3(3.6, 0, 3.9),
        rotation: new Euler(),
      });
      parts.push(
        { ...box(C.ink, 0.34, 0.42, 0.24, 0, 0.21, 0), chunk: inspector },
        { ...box(C.offWhite, 0.44, 0.5, 0.3, 0, 0.67, 0), chunk: inspector },
        { ...box(C.skinA, 0.3, 0.28, 0.28, 0, 1.06, 0), chunk: inspector },
        { ...box(C.white, 0.36, 0.14, 0.34, 0, 1.26, 0), chunk: inspector },
        { ...box(C.wood, 0.3, 0.36, 0.06, 0.1, 0.72, 0.2), chunk: inspector },
        { ...box(C.white, 0.24, 0.28, 0.04, 0.1, 0.74, 0.24), chunk: inspector },
      );
    }

    // One sign per gauge that core reports as critical, each with its own symbol (A6).
    // No sign without such a cause, and none on a finished building.
    if (lot.construction && building.warnings.length > 0) {
      building.warnings.forEach((gauge, b) => {
        const sign = chunks.length;
        const side = b % 2 === 0 ? 1 : -1;
        chunks.push({
          kind: 'bubble',
          floor: 0,
          seed: b,
          home: new Vector3(
            side * 3.5,
            Math.max(1.6, topY * (0.3 + 0.25 * b)) + 0.6,
            2.7 - side * 0.7,
          ),
          rotation: new Euler(0, Math.PI / 4, 0),
        });
        addWarningSign(parts, sign, gauge);
      });
      for (let d = 0; d < 6; d++) {
        const fixed = chunks.length;
        chunks.push({
          kind: 'fixed',
          floor: 0,
          seed: d,
          home: new Vector3((hash(d + 40) - 0.5) * 6.4, 0.14, (hash(d + 50) - 0.5) * 6.4 + 1),
          rotation: new Euler(0, hash(d + 60) * 3, 0),
        });
        parts.push({ ...box(C.debris, 0.36, 0.28, 0.36, 0, 0, 0), chunk: fixed });
      }
    }

    if (lot.threat) {
      const key = `${lot.threat.look}:${lot.threat.state}:${lot.threat.round ?? 0}`;
      const same = previous?.threat?.key === key;
      // What has only just happened is played; what a reload finds is simply there.
      const since = same ? (previous?.threat?.since ?? clock) : previous ? clock : -Infinity;
      visual.threat = { key, state: lot.threat.state, since: reducedMotion ? -Infinity : since };
      addThreat(
        parts,
        chunks,
        lot.threat,
        building.floors.length * FLOOR_HEIGHT,
        // P-79: with plots the camera is close, so the clouds hang low enough to stay in view.
        lot.plots ? TUNING.plot.cloudHeight : undefined,
      );
    }

    if (lot.tour) {
      addTour(parts, chunks, visual, lot.tour);
      // The drone flies its round once, when the tour begins; not again after every judgement
      // and not after a reload in the middle of the tour.
      const fresh = previous === undefined || previous.tourStart === null;
      const untouched = lot.tour.every((marker) => !marker.judged && marker.verdict === null);
      visual.tourStart = previous?.tourStart ?? -Infinity;
      if (fresh && untouched && previous !== undefined && !reducedMotion) visual.tourStart = clock;
      // P-75: in a phase's game the drone flies again whenever the game sends it round.
      visual.droneRound = lot.droneRound ?? 0;
      const sentRound = previous !== undefined && visual.droneRound > previous.droneRound;
      if (sentRound && !fresh && !reducedMotion) visual.tourStart = clock;
    }

    const tower = buildMesh(parts);
    pivot.add(tower);
    visual.tower = tower;

    if (lot.collapsed) {
      // Animate only the moment it happens; after a reload the rubble is simply there.
      const justHappened = previous !== undefined && !previous.collapsed;
      visual.collapseStart = justHappened && !reducedMotion ? clock : -Infinity;
    } else if (
      lot.status === 'active' &&
      previous &&
      building.floors.length === previous.floorCount + 1 &&
      !reducedMotion
    ) {
      visual.dropStart = clock;
      visual.effectStart = clock;
    }
    if (roofed && previous && !previous.roofed && !reducedMotion) visual.roofStart = clock;
    if (
      visual.collapseStart === clock &&
      resultSequence('collapsed', 0, reducedMotion).cameraShake
    ) {
      shakeStart = clock;
    }
    visual.animated = lot.status === 'active' && !reducedMotion;
    return visual;
  }

  function removeLot(visual: LotVisual): void {
    lotsGroup.remove(visual.group);
    visual.group.traverse((child) => {
      if (child instanceof InstancedMesh) {
        meshes.delete(child);
        child.dispose();
      }
    });
  }

  const chunkMatrix = new Matrix4();
  const partMatrix = new Matrix4();
  const chunkPosition = new Vector3();
  const chunkQuaternion = new Quaternion();
  const chunkEuler = new Euler();
  const chunkScale = new Vector3();
  const chunkMatrices: Matrix4[] = [];

  function updateTower(visual: LotVisual, time: number, dt: number): void {
    const tower = visual.tower;
    if (!tower) return;

    const collapsing = visual.collapseStart !== null;
    const fallTime = collapsing
      ? Math.min(time - (visual.collapseStart as number), TUNING.tower.collapseMaxSeconds)
      : 0;
    const T = TUNING.tower;
    let drop = 0;
    let dropProgress = 1;
    if (visual.dropStart !== null) {
      dropProgress = Math.min(1, (time - visual.dropStart) / T.dropSeconds);
      drop = (1 - dropProgress) * (1 - dropProgress) * HANG_HEIGHT;
      if (dropProgress >= 1) visual.dropStart = null;
    }
    // Everything that follows the landing: the floor gives a little, dust rises, a piece may fall.
    const sinceLanding =
      visual.effectStart === null ? -1 : time - visual.effectStart - T.dropSeconds;
    const effectSeconds = T.bounceSeconds + T.dustSeconds;
    if (sinceLanding > effectSeconds) visual.effectStart = null;
    const bounce =
      sinceLanding >= 0 && sinceLanding < T.bounceSeconds
        ? Math.sin((sinceLanding / T.bounceSeconds) * Math.PI) * 0.08
        : 0;
    const dust = sinceLanding >= 0 ? Math.min(1, sinceLanding / effectSeconds) : -1;
    let roofDrop = 0;
    if (visual.roofStart !== null) {
      const progress = Math.min(1, (time - visual.roofStart) / T.roofSeconds);
      roofDrop = (1 - progress) * (1 - progress) * HANG_HEIGHT;
      if (progress >= 1) visual.roofStart = null;
    }
    const topFloor = visual.floorCount - 1;
    // Seconds into the sequence after a level, or -1 while none plays.
    const presentTime = presentStart === null ? -1 : time - presentStart;

    visual.chunks.forEach((chunk, i) => {
      chunkPosition.copy(chunk.home);
      chunkEuler.copy(chunk.rotation);
      chunkScale.set(1, 1, 1);
      if (chunk.kind === 'module') {
        if (collapsing) {
          const s = chunk.seed;
          const gravity = T.collapseGravity;
          const vx = visual.dirX * (1.4 + 0.45 * chunk.floor) + (hash(s + 600) - 0.5) * 3.2;
          const vz = visual.dirZ * (1.4 + 0.45 * chunk.floor) + (hash(s + 610) - 0.5) * 3.2;
          const vy = 1 + hash(s + 620) * 2.4;
          const rest = MODULE * 0.45 + hash(s + 650) * 0.9;
          const height = Math.max(0, chunk.home.y - rest);
          const landing = (vy + Math.sqrt(vy * vy + 2 * gravity * height)) / gravity;
          // G-45: the floors go one after the other, from the top down.
          const started = Math.max(0, fallTime - (topFloor - chunk.floor) * T.collapseStagger);
          const t = Math.min(started, landing);
          chunkPosition.x += vx * t;
          chunkPosition.z += vz * t;
          chunkPosition.y = Math.max(rest, chunk.home.y + vy * t - (gravity / 2) * t * t);
          chunkEuler.x += t * (hash(s + 630) - 0.5) * 3.4;
          chunkEuler.z += t * (hash(s + 640) - 0.5) * 3.4;
        } else if (chunk.floor === topFloor) {
          chunkPosition.y += drop - bounce * FLOOR_HEIGHT * 0.5;
          chunkScale.y = 1 - bounce;
        }
      } else if (chunk.kind === 'top') {
        if (collapsing) chunkScale.set(0, 0, 0);
        else {
          chunkPosition.y += drop + roofDrop - bounce * FLOOR_HEIGHT;
          // G-41: the cranes swing round while the floor comes down.
          if (!visual.roofed) chunkEuler.y += Math.sin(dropProgress * Math.PI) * 0.45;
        }
      } else if (chunk.kind === 'slab') {
        if (collapsing) chunkScale.set(0, 0, 0);
        else if (!reducedMotion && chunk.seed > 0) {
          const tremble = TUNING.slab.tremble * chunk.seed;
          chunkEuler.x += Math.sin(time * 9) * tremble;
          chunkEuler.z += Math.cos(time * 7.3) * tremble;
        }
      } else if (chunk.kind === 'crate' && chunk.slide) {
        if (collapsing) chunkScale.set(0, 0, 0);
        else {
          // P-158: stands on its old field for a moment, then slides to where it belongs.
          const S = TUNING.slab;
          const progress = Math.min(
            1,
            Math.max(0, (time - visual.slideStart - S.slideDelay) / S.slideSeconds),
          );
          const left = (1 - progress) * (1 - progress);
          chunkPosition.addScaledVector(chunk.slide.from, left);
          // The number of the crate travels with it.
          chunk.slide.pin.copy(chunk.slide.rest).addScaledVector(chunk.slide.from, left);
        }
      } else if (chunk.kind === 'hang') {
        if (collapsing) chunkScale.set(0, 0, 0);
        else if (!reducedMotion) {
          chunkPosition.y += Math.sin(time * 1.6) * 0.12 + drop * 0.35;
          chunkEuler.y += Math.sin(time * 0.7) * 0.12;
        }
      } else if (chunk.kind === 'bubble') {
        if (collapsing) chunkScale.set(0, 0, 0);
        else if (!reducedMotion) chunkPosition.y += Math.sin(time * 4 + chunk.seed * 2) * 0.16;
      } else if (chunk.kind === 'dust') {
        if (dust < 0 || collapsing) chunkScale.set(0, 0, 0);
        else {
          const size = Math.sin(dust * Math.PI) * 0.9;
          chunkScale.set(size, size, size);
          chunkPosition.y += dust * 0.7;
        }
      } else if (chunk.kind === 'flash') {
        if (dust < 0 || collapsing) chunkScale.set(0, 0, 0);
        else chunkScale.set(1 + dust * 0.12, 1 - dust, 1 + dust * 0.12);
      } else if (chunk.kind === 'debris') {
        // Falls from the edge of the new floor and then stays where it landed.
        if (dust >= 0 && dust < 1 && !collapsing) {
          const from = topFloor * FLOOR_HEIGHT + FLOOR_HEIGHT / 2;
          chunkPosition.x -= (1 - dust) * 1.3;
          chunkPosition.z -= (1 - dust) * 1.1;
          chunkPosition.y += (1 - dust * dust) * from;
          chunkEuler.x += dust * 5;
        }
      } else if (chunk.kind === 'firework') {
        // The director says where each spark is; here it only becomes a place above the roof.
        const spark = presentTime < 0 ? null : fireworkSpark(chunk.seed, presentTime);
        if (!spark) chunkScale.set(0, 0, 0);
        else {
          const F = TUNING.firework;
          const reach = (spark.age / F.lifeSeconds) * F.radius;
          chunkPosition.x += (spark.burst - 1) * 3.2 + Math.cos(spark.angle) * reach;
          chunkPosition.z += Math.sin(spark.angle) * reach * 0.6;
          chunkPosition.y +=
            2.2 +
            (spark.burst % 2) * 1.6 +
            Math.sin(spark.angle) * reach * 0.8 +
            spark.lift * spark.age -
            spark.age * spark.age * 1.2;
          const size = 1 - (spark.age / F.lifeSeconds) * 0.7;
          chunkScale.set(size, size, size);
        }
      } else if (chunk.kind === 'confetti') {
        const k = chunk.seed;
        const since = presentTime - 1 - hash(k + 740) * 1.2;
        if (presentTime < 0 || since < 0 || since > 2.2) chunkScale.set(0, 0, 0);
        else {
          chunkPosition.x += (hash(k + 750) - 0.5) * 6 + Math.sin(since * 5 + k) * 0.3;
          chunkPosition.z += (hash(k + 760) - 0.5) * 6;
          chunkPosition.y += 3 - since * 3.2;
          chunkEuler.x += since * 6;
          chunkScale.set(0.7, 0.2, 0.7);
        }
      } else if (chunk.kind === 'inspector') {
        // One round of the building while the sequence plays; afterwards the inspector stands in front.
        const round = presentTime < 0 ? 1 : Math.min(1, presentTime / 2);
        if (round < 1) {
          const angle = Math.PI / 4 + round * Math.PI * 2;
          chunkPosition.x = Math.sin(angle) * 5.2;
          chunkPosition.z = Math.cos(angle) * 5.2;
          chunkPosition.y += Math.abs(Math.sin(presentTime * 10)) * 0.06;
          chunkEuler.y = angle + Math.PI / 2;
        }
      } else if (chunk.kind === 'threat' || chunk.kind === 'threatSign') {
        const E = TUNING.event;
        const threat = visual.threat;
        const age = threat ? time - threat.since : Infinity;
        if (threat?.state === 'passed') {
          // What did not happen leaves the picture and is gone.
          const left = Math.max(0, 1 - age / E.leaveSeconds);
          chunkScale.set(left, left, left);
          if (chunk.kind === 'threat') chunkPosition.z -= (1 - left) * 3;
        } else if (threat?.state === 'struck' && age < E.strikeSeconds) {
          // The scene of an event that happens: a short shake and a sign that beats.
          const beat = 1 + Math.abs(Math.sin(age * 9)) * (chunk.kind === 'threatSign' ? 0.5 : 0.08);
          chunkScale.set(beat, beat, beat);
          if (chunk.kind === 'threat') chunkPosition.x += Math.sin(age * 40) * 0.05;
        } else if (!reducedMotion) {
          chunkPosition.y += Math.sin(time * (chunk.kind === 'threatSign' ? 3 : 0.8)) * 0.1;
        }
      } else if (chunk.kind === 'rain') {
        const E = TUNING.event;
        const age = visual.threat ? time - visual.threat.since : Infinity;
        if (age >= E.strikeSeconds) chunkScale.set(0, 0, 0);
        else {
          const fall = (age * 9 + hash(chunk.seed + 950) * 6) % 6;
          chunkPosition.y -= fall;
        }
      } else if (chunk.kind === 'pin') {
        const T2 = TUNING.tour;
        // During the drone's round a pin appears as the drone passes its place.
        const lap = visual.tourStart === null ? 1 : (time - visual.tourStart) / T2.lapSeconds;
        const turn = (chunk.seed + 1) / (visual.pins.length + 1);
        const shown = lap >= turn ? Math.min(1, (lap - turn) * 8) : 0;
        const size = shown * (chunk.floor === 1 ? 1.35 : 1);
        chunkScale.set(size, size, size);
        if (!reducedMotion) {
          chunkPosition.y += Math.sin(time * (chunk.floor === 1 ? 5 : 2.2) + chunk.seed) * 0.1;
        }
      } else if (chunk.kind === 'drone') {
        const T2 = TUNING.tour;
        const lap = visual.tourStart === null ? 1 : (time - visual.tourStart) / T2.lapSeconds;
        const selected = visual.pins.find((pin) => pin.selected);
        if (lap < 1) {
          const angle = lap * Math.PI * 2;
          visual.drone.set(
            Math.sin(angle) * T2.lapRadius,
            T2.droneHeight,
            Math.cos(angle) * T2.lapRadius,
          );
          chunkEuler.y = angle + Math.PI / 2;
        } else {
          // Afterwards it hovers over the place that is open, or waits at its resting spot.
          const goalX = selected?.position.x ?? T2.rest.x;
          const goalZ = selected?.position.z ?? T2.rest.z;
          const follow = reducedMotion ? 1 : 1 - Math.exp(-dt * T2.followRate);
          visual.drone.x += (goalX - visual.drone.x) * follow;
          visual.drone.z += (goalZ - visual.drone.z) * follow;
          visual.drone.y = T2.droneHeight;
        }
        chunkPosition.copy(visual.drone);
        if (!reducedMotion) chunkPosition.y += Math.sin(time * 3) * 0.08;
      } else if (chunk.kind === 'collapseDust') {
        // Billows up as the floors hit the ground, then settles and is gone.
        const life = Math.min(1, fallTime / 2.4);
        const size = Math.sin(life * Math.PI) * 2.6;
        chunkScale.set(size, size * 0.7, size);
        chunkPosition.y += life * 1.6;
        chunkPosition.x *= 1 + life * 0.6;
        chunkPosition.z *= 1 + life * 0.6;
      }
      const target = chunkMatrices[i] ?? (chunkMatrices[i] = new Matrix4());
      target.compose(chunkPosition, chunkQuaternion.setFromEuler(chunkEuler), chunkScale);
    });

    visual.parts.forEach((part, i) => {
      partMatrix.multiplyMatrices(chunkMatrices[part.chunk] ?? chunkMatrix, part.matrix);
      tower.setMatrixAt(i, partMatrix);
    });
    tower.instanceMatrix.needsUpdate = true;

    // G-43: the lean follows its new value smoothly instead of jumping there.
    const follow = reducedMotion ? 1 : 1 - Math.exp(-dt * T.tiltEaseRate);
    visual.rotX += (visual.baseRotX - visual.rotX) * follow;
    visual.rotZ += (visual.baseRotZ - visual.rotZ) * follow;
    const shaking = visual.wobble > 0 && !reducedMotion && !collapsing;
    const amplitude = shaking ? visual.wobble * T.wobbleAmplitude : 0;
    visual.pivot.rotation.z = visual.rotZ + Math.sin(time * 9) * amplitude;
    visual.pivot.rotation.x = visual.rotX + Math.cos(time * 7.3) * amplitude * 0.6;
  }

  // --- Camera ---
  let insets: SceneInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  const view = { unit: 0.1, cx: 0, cy: 0 };
  const viewGoal = { unit: 0.1, cx: 0, cy: 0 };
  const target = new Vector3();
  const targetGoal = new Vector3();
  let cameraSnapped = false;
  let width = 1;
  let height = 1;

  const panned = new Vector3();
  const upAxis = new Vector3(0, 1, 0);

  /** Chooses zoom and aim so the subject fills the part of the canvas no panel covers. */
  function updateCameraGoal(): void {
    const freeWidth = Math.max(120, width - insets.left - insets.right);
    const freeHeight = Math.max(120, height - insets.top - insets.bottom);
    viewGoal.cx = insets.left + freeWidth / 2;
    viewGoal.cy = insets.top + freeHeight / 2;

    let spanX: number;
    let spanY: number;
    if (!model || model.mode === 'city' || model.focus === null) {
      // The row of lots runs diagonally across the picture; its length sets both spans.
      const row = (lotCount - 1) * lotPosition(1, 2).x * 2 + 16;
      // P-72: the tower of the project outgrows the buildings of the levels; the city view shows all of it.
      const highest = Math.max(
        0,
        ...(model?.lots.map((l) => l.building?.floors.length ?? 0) ?? []),
      );
      const tallest = Math.max(9, highest + 3) * FLOOR_HEIGHT;
      spanX = row * Math.SQRT1_2 + 12;
      spanY = row * Math.SQRT1_2 * elevationSin + tallest * elevationCos + 10;
      targetGoal.set(0, 3, 0);
      const first = lotPosition(0, lotCount).x;
      const last = lotPosition(lotCount - 1, lotCount).x;
      if (model?.mode === 'finale' && finaleStart !== null) {
        // G-53: the camera flies along the row, past all five buildings, then rests on the whole city.
        const flight = finaleFlight(clock - finaleStart, reducedMotion);
        if (flight.flying) {
          spanX = 34;
          spanY = tallest * elevationCos + 22;
          targetGoal.set(first + (last - first) * flight.along, 5, 0);
        }
      } else if (!reducedMotion && !freeCamera) {
        // G-55: the start page drifts slowly along the row instead of standing still.
        const { driftSeconds, driftDistance } = TUNING.start;
        targetGoal.x = Math.sin((clock / driftSeconds) * Math.PI * 2) * driftDistance;
      }
    } else {
      const lot = model.lots[model.focus];
      const floors = lot?.building?.floors.length ?? 0;
      // While a passed building is celebrated the camera leaves room above the roof for the fireworks.
      const headroom = presentStart !== null && lot?.finished ? TUNING.firework.headroom : 0;
      const tall = floors * FLOOR_HEIGHT + (lot?.construction ? HANG_HEIGHT + 3 : 4.5) + headroom;
      const position = lotPosition(model.focus, lotCount);
      spanX = 13.5;
      spanY = tall * elevationCos + 10 * elevationSin + 1.5;
      targetGoal.set(position.x, tall * 0.45, position.z);
      if (lot?.slab) {
        // P-78: the game is on the slab, so the camera comes close to the top of the building.
        // Upright, as on a phone, the width decides: the slab alone fills it, so a finger finds a crate.
        spanX = width < height ? TUNING.slab.viewSpanUpright : TUNING.slab.viewSpan;
        spanY = TUNING.slab.viewSpan * 0.8;
        targetGoal.set(position.x, floors * FLOOR_HEIGHT + TUNING.slab.lift, position.z);
      } else if (lot?.tour?.some((marker) => marker.at) && width < height) {
        // P-75: upright, the rings of places fill the picture, so the pins stand further apart.
        spanX = TUNING.tour.viewSpanUpright;
        spanY = TUNING.tour.viewSpanUpright * 0.8;
        targetGoal.set(position.x, TUNING.tour.liftUpright, position.z);
      } else if (lot?.annex) {
        // P-81: the game is at the annex in front of the tower.
        spanX = TUNING.annex.viewSpan;
        spanY = TUNING.annex.viewSpan * 0.7;
        targetGoal.set(
          position.x + TUNING.annex.x,
          TUNING.annex.pitch,
          position.z + TUNING.annex.z,
        );
      } else if (lot?.signs) {
        // P-80: the signs are on the upper floors; the camera shows all of their slots.
        spanX = TUNING.sign.viewSpan;
        spanY = TUNING.sign.viewSpan;
        targetGoal.set(position.x, floors * FLOOR_HEIGHT + TUNING.sign.lift, position.z);
      } else if (lot?.plots) {
        // P-79: the plots are on the building, so the camera comes close to its upper floors.
        spanX = TUNING.plot.viewSpan;
        spanY = TUNING.plot.viewSpan;
        targetGoal.set(position.x, floors * FLOOR_HEIGHT + TUNING.plot.lift, position.z);
      }
    }
    viewGoal.unit = Math.max(spanX / freeWidth, spanY / freeHeight);
  }

  function applyCamera(): void {
    camera.left = -view.cx * view.unit;
    camera.right = (width - view.cx) * view.unit;
    camera.top = view.cy * view.unit;
    camera.bottom = -(height - view.cy) * view.unit;
    camera.updateProjectionMatrix();
    // B5: after a passed level the camera swings a quarter circle past the building and back.
    panned.copy(viewDirection).applyAxisAngle(upAxis, yaw + userYaw);
    camera.position.copy(target).addScaledVector(panned, TUNING.haze.cameraDistance);
    camera.lookAt(target);
    // G-45: a short shake when a tower comes down; never with reduced motion (the director decides).
    if (shakeStart !== null) {
      const elapsed = clock - shakeStart;
      if (elapsed > TUNING.tower.shakeSeconds) shakeStart = null;
      else {
        const strength = (1 - elapsed / TUNING.tower.shakeSeconds) * TUNING.tower.shakeAmplitude;
        camera.position.x += Math.sin(elapsed * 61) * strength;
        camera.position.y += Math.cos(elapsed * 47) * strength * 0.6;
      }
    }
    // The shadow box travels with the camera so shadows stay sharp wherever it looks.
    sun.target.position.copy(target);
    sun.position.set(target.x + 40, 80, target.z + 14);
  }

  function resize(): void {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    updateCameraGoal();
  }

  // --- Quality steps (N-203): 2 = shadows, 1 = no shadows, 0 = also half the resolution ---
  let quality: number =
    options.fixedQuality ?? startQuality(window.matchMedia('(pointer: coarse)').matches);

  /** B3, G-09: what the current quality step and time of day show. */
  function applyDecoration(): void {
    const decoration = decorationFor(quality as Quality);
    if (lightsMesh) lightsMesh.visible = light.lightsOn && decoration.nightLights;
    // Simple dark patches stand in for shadows wherever the real ones are switched off.
    if (blobsMesh) blobsMesh.visible = !decoration.softShadows;
    life?.setQuality(quality as Quality);
  }

  function applyQuality(): void {
    // A lower step means a smaller and simpler city, not only fewer effects.
    if (cityMesh && cityQuality !== quality) rebuildCity();
    const shadows = quality >= 2;
    renderer.shadowMap.enabled = shadows;
    sun.castShadow = shadows;
    material.needsUpdate = true;
    if (quality === 0) renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    applyDecoration();
  }

  // --- Loop ---
  let frame = 0;
  /** Timer of the pause after a slow frame, or 0. */
  let breather = 0;
  let lastTime: number | null = null;
  let sampleStart = 0;
  let sampleFrames = 0;
  const frameStats = createFrameStats(30);
  let disposed = false;

  function tick(now: number): void {
    if (disposed) return;
    frame = 0;
    const frameStarted = performance.now();
    const seconds = now / 1000;
    // The scene's clock follows real time also when frames are slow. With the old cap of a tenth
    // of a second per frame, a slow device fell behind: night came late and sequences outlasted
    // their banners. Half a second is only a guard against a jump after the tab was asleep.
    const dt = lastTime === null ? 0 : Math.min(TUNING.quality.maxFrameSeconds, seconds - lastTime);
    if (lastTime === null) sampleStart = seconds;
    lastTime = seconds;
    clock += dt;

    const focusLot = model && model.focus !== null ? lotPosition(model.focus, lotCount) : null;
    // With reduced motion the decoration stands still instead of drifting (B0.6).
    life?.update({
      time: reducedMotion ? 0 : clock,
      dt: reducedMotion ? 0 : dt,
      night,
      deciding: model?.deciding ?? false,
      focus: focusLot,
      finale:
        model?.mode === 'finale' && finaleStart !== null
          ? {
              stars: model.finaleStars ?? model.lots.reduce((sum, lot) => sum + lot.stars, 0),
              seconds: reducedMotion ? 0 : clock - finaleStart,
              centre: { x: target.x, z: target.z },
            }
          : null,
      keepClear: focusLot
        ? [focusLot]
        : Array.from({ length: lotCount }, (_, i) => lotPosition(i, lotCount)),
    });
    for (const visual of visuals) {
      const leaning =
        Math.abs(visual.rotX - visual.baseRotX) + Math.abs(visual.rotZ - visual.baseRotZ) > 1e-4;
      const moving =
        visual.animated ||
        leaning ||
        visual.dropStart !== null ||
        visual.effectStart !== null ||
        visual.roofStart !== null ||
        visual.collapseStart !== null;
      if (visual.dirty || moving) {
        updateTower(visual, clock, dt);
        visual.dirty = false;
      }
    }

    const ease = reducedMotion || !cameraSnapped ? 1 : 1 - Math.exp(-dt * TUNING.camera.easeRate);
    // N3: the floodlights stand at the site in focus and burn while it is night there.
    const lit = night && focusLot !== null;
    for (const lamp of floodlights) {
      lamp.visible = lit;
      if (!lit || !focusLot) continue;
      lamp.intensity = TUNING.site.lightIntensity;
      lamp.position.set(focusLot.x + (lamp.userData.side as number) * 5.2, 9.5, focusLot.z + 5.6);
    }

    // The swing only plays for a passed building, after its roof has landed; never with reduced motion.
    const focused = model && model.focus !== null ? model.lots[model.focus] : undefined;
    let yawGoal = 0;
    if (presentStart !== null && focused?.finished && !reducedMotion) {
      const swing = Math.min(
        1,
        Math.max(
          0,
          (clock - presentStart - TUNING.sequence.firstStarSeconds) / TUNING.sequence.panSeconds,
        ),
      );
      yawGoal = Math.sin(swing * Math.PI) * (Math.PI / 4);
    }
    yaw += (yawGoal - yaw) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 8));
    // Leaving the free view turns the camera back to where it always stands.
    if (!freeCamera) userYaw += (0 - userYaw) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 5));
    if (model && model.focus === null) {
      // City and closing view move the camera on their own, so its aim is set anew every frame.
      updateCameraGoal();
      if (model.mode === 'finale') syncTime();
    }
    // Reduced motion: light changes at once instead of gliding (B0.6).
    easeLight(reducedMotion ? 1 : 1 - Math.exp(-dt * TUNING.camera.lightEaseRate));
    target.lerp(targetGoal, ease);
    view.unit += (viewGoal.unit - view.unit) * ease;
    view.cx += (viewGoal.cx - view.cx) * ease;
    view.cy += (viewGoal.cy - view.cy) * ease;
    cameraSnapped = true;
    applyCamera();
    reportMarkers();

    renderer.render(scene, camera);

    // A device that needs long for a frame gets as long again to breathe before the next one.
    // Otherwise drawing would take every moment, and taps and keys would hang (N-202).
    const cost = performance.now() - frameStarted;
    if (cost > TUNING.quality.slowFrameMs) {
      breather = window.setTimeout(
        () => {
          breather = 0;
          if (!disposed && !document.hidden && frame === 0) frame = requestAnimationFrame(tick);
        },
        Math.min(cost, TUNING.quality.maxBreatherMs),
      );
    } else {
      frame = requestAnimationFrame(tick);
    }

    sampleFrames += 1;
    frameStats.frame(seconds);
    if (seconds - sampleStart >= TUNING.quality.sampleSeconds) {
      const fps = sampleFrames / (seconds - sampleStart);
      if (fps < TUNING.quality.minFps && quality > 0 && options.fixedQuality === undefined) {
        quality -= 1;
        applyQuality();
        logger.warn('render.fps.low', { fps: Math.round(fps), quality });
      }
      sampleStart = seconds;
      sampleFrames = 0;
    }
  }

  function start(): void {
    if (disposed || frame !== 0 || breather !== 0) return;
    lastTime = null;
    sampleFrames = 0;
    frameStats.reset();
    frame = requestAnimationFrame(tick);
  }

  function stop(): void {
    cancelAnimationFrame(frame);
    window.clearTimeout(breather);
    breather = 0;
    frame = 0;
  }

  // N-205: a hidden tab gets no frames, and the pause must not count as a frame-rate drop.
  function onVisibility(): void {
    if (document.hidden) stop();
    else start();
  }

  function onContextLost(event: Event): void {
    event.preventDefault();
    stop();
    logger.warn('render.context.lost');
  }

  function onContextRestored(): void {
    logger.info('render.context.restored');
    applyQuality();
    start();
  }

  /** Rebuilds the lots whose model, or whose day or night, has changed. */
  function syncLots(next: SceneModel): void {
    const count = next.lots.length;
    if (count !== lotCount) {
      lotCount = count;
      rebuildCity();
      visuals.forEach(removeLot);
      visuals = [];
    }
    const updated: LotVisual[] = [];
    next.lots.forEach((lot, index) => {
      const previous = visuals[index];
      if (previous && previous.key === lotKey(lot)) {
        updated.push(previous);
        return;
      }
      const visual = buildLot(lot, index, count, previous);
      if (previous) removeLot(previous);
      lotsGroup.add(visual.group);
      updated.push(visual);
    });
    visuals = updated;
  }

  /** Applies the time of day the current moment asks for; rebuilds the towers when night falls or ends. */
  function syncTime(): void {
    if (!model) return;
    const seconds = finaleStart === null ? 0 : clock - finaleStart;
    const nextTime = timeOfDay(momentFor(model, finaleProgress(seconds, reducedMotion)));
    if (nextTime === time) return;
    const wasNight = night;
    time = nextTime;
    light = LIGHTING[time];
    night = light.lightsOn;
    paintSky();
    applyDecoration();
    logger.info('render.time', { time });
    if (night !== wasNight) syncLots(model);
  }

  // --- Places of the tour, for the buttons the interface lays over the picture (M-15) ---
  let markerListener: ((spots: readonly MarkerSpot[]) => void) | null = null;
  let reported = '';
  const projected = new Vector3();

  /** Tells the interface where the pins are, but only when that has changed. */
  function reportMarkers(): void {
    if (!markerListener) return;
    const visual = model && model.focus !== null ? visuals[model.focus] : undefined;
    const spots: MarkerSpot[] = [];
    if (visual && visual.pins.length > 0) {
      camera.updateMatrixWorld();
      for (const pin of visual.pins) {
        projected.copy(pin.position);
        projected.y += PLOT_TOP;
        projected.add(visual.group.position).project(camera);
        spots.push({
          siteId: pin.siteId,
          x: Math.round(((projected.x + 1) / 2) * width),
          y: Math.round(((1 - projected.y) / 2) * height),
          ...(pin.label ? { label: true } : {}),
        });
      }
    }
    const signature = spots.map((spot) => `${spot.siteId}:${spot.x}:${spot.y}`).join('|');
    if (signature === reported) return;
    reported = signature;
    markerListener(spots);
  }

  function onPointerDown(event: PointerEvent): void {
    if (!freeCamera) return;
    dragFrom = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent): void {
    if (!freeCamera || dragFrom === null) return;
    userYaw -= (event.clientX - dragFrom) * 0.006;
    dragFrom = event.clientX;
  }

  function onPointerUp(): void {
    dragFrom = null;
  }

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  rebuildCity();
  paintSky();
  easeLight(1);
  resize();
  applyQuality();
  if (!document.hidden) start();
  logger.info('render.init', { quality, reducedMotion });

  return {
    render(next: SceneModel): void {
      if (next.mode === 'finale' && finaleStart === null) finaleStart = clock;
      if (next.mode !== 'finale') finaleStart = null;
      model = next;
      syncTime();
      syncLots(next);
      updateCameraGoal();
    },

    setFreeCamera(free: boolean): void {
      freeCamera = free;
      dragFrom = null;
    },

    orbit(radians: number): void {
      if (freeCamera) userYaw += radians;
    },

    capture(): string | null {
      try {
        // Drawn and read in the same task, so the picture is still in the drawing buffer.
        applyCamera();
        renderer.render(scene, camera);
        return canvas.toDataURL('image/png');
      } catch (cause) {
        logger.warn('render.capture.failed', {
          message: cause instanceof Error ? cause.message : String(cause),
        });
        return null;
      }
    },

    onMarkers(listener): void {
      markerListener = listener;
      // The next frame reports afresh, whatever was reported to an earlier listener.
      reported = '';
    },
    setPresenting(presenting: boolean): void {
      presentStart = presenting ? clock : null;
      for (const visual of visuals) visual.dirty = true;
      updateCameraGoal();
    },

    stats(): RenderStats {
      const frames = frameStats.snapshot();
      return {
        fps: frames.current,
        fpsAverage: frames.average,
        fpsMinimum: frames.minimum,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        quality,
      };
    },

    setInsets(next: SceneInsets): void {
      insets = next;
      updateCameraGoal();
    },

    dispose(): void {
      disposed = true;
      stop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      for (const mesh of meshes) mesh.dispose();
      life?.dispose();
      unitBox.dispose();
      material.dispose();
      glow.dispose();
      renderer.dispose();
      canvas.remove();
      logger.info('render.disposed');
    },
  };
}
