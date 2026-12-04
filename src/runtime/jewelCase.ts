/**
 * A24 Films rail — ONE jewel case at the end of the rail, interactive like a CD.
 *
 * Visual + interaction experiment. Independently implemented with Three.js
 * primitives: no Discography source, shaders, textures or artwork are copied.
 * The case rides the existing gallery group, so it inherits the A24 renderer,
 * camera, lights, PMREM environment, fog and the on-demand render loop.
 *
 * Interaction is delegated from the gallery's own pointer/raycast/keyboard
 * pipeline (see the minimal hooks in experienceCore.js), so the case shares the
 * discs' sensitivity, smoothing and motion constants while keeping its own
 * identity: it is never in the disc pick list, never selects a film and never
 * triggers Barba navigation.
 *
 *   window.siteJewelCaseExtension.create({ scene, gallery, camera, renderer,
 *       settings, count, coverArt, title, year, namespace })
 *
 * Only the Films rail (namespace "films") gets a case. Television returns null.
 * All resources are owned here and disposed in the gallery's Barba cleanup.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One disc radius (60 mm) is one world unit — the same unit as the A24 disc. */
const MM = 1 / 60;
/** Case size relative to a disc radius. A real case is 142 mm wide vs a 120 mm disc. */
const CASE_SCALE = 0.78;
/** Extra push along the rail so the case clears the final CD while approaching. */
const END_GAP = 1.04;
/** Extra terminal scroll slots the Films rail gains (approved framing). */
const REACH = 1;
/** Small terminal offset (in rail slots) that frames the case just past centre. */
const TERMINAL_CLEARANCE = 0.13;
/** The case fades in only as the rail nears its end (distance in rail slots). */
const VISIBILITY_WINDOW = 3.5;
/** Cover artwork canvas resolution. */
const COVER_SIZE = 1024;
/** Case outer dimensions in millimetres (a standard 142 x 125 x 10.4 mm case). */
const CASE_W = 142;
const CASE_H = 125;
const CASE_D = 10.4;
/** Pitch is limited so the case can be inspected without flipping upside down. */
const PITCH_LIMIT = THREE.MathUtils.degToRad(75);
/** Ceiling for release inertia (rad/s) so a fast flick stays controlled. */
const SPIN_SPEED_MAX = 14;
/** Keyboard nudge impulse (rad/s) — glides with the same damping as a release. */
const KEY_IMPULSE = 2.6;
const TAU = Math.PI * 2;

interface RailSettings {
  hGap?: number;
  depthGap?: number;
  discThickness?: number;
  inactiveScale?: number;
  renderRadius?: number;
  followBase?: number;
  followFalloff?: number;
  followMin?: number;
  followTight?: number;
  touchGap?: number;
  touchDropY?: number;
  touchDepth?: number;
  touchInactiveScale?: number;
  galleryRotY?: number;
  hoverTiltStrength?: number;
  dragSensitivity?: number;
  dragVelocitySmoothing?: number;
  pushDamping?: number;
  pushReturn?: number;
  pressDepth?: number;
  pressTilt?: number;
  wipePush?: number;
  wipePushMax?: number;
  wipeSpin?: number;
  wipeSpinMax?: number;
  wipeMinSpeed?: number;
  flowLean?: number;
  flowLeanMax?: number;
  flowBank?: number;
  flowDip?: number;
  flowDipMax?: number;
}

export interface JewelCaseCreateOptions {
  scene: THREE.Scene;
  gallery: THREE.Group;
  camera: THREE.Camera;
  renderer: THREE.WebGLRenderer;
  settings: RailSettings;
  count: number;
  coverArt: string;
  title?: string;
  year?: string;
  namespace: string;
  /** The gallery mount element, used only for focus + selection identity. */
  mount?: HTMLElement;
}

/** Live gallery state handed over by the rail each frame. */
export interface JewelCasePointer {
  /** The gallery ray hit the case (and no disc). */
  hit: boolean;
  /** The case owns the current drag. */
  grab: boolean;
  /** Pointer position in canvas NDC, exactly as the discs use it. */
  nx: number;
  ny: number;
  /** Pointer velocity in px/frame, exactly as the discs use it. */
  vx: number;
  vy: number;
  /** The rail's own smoothed scroll velocity (`Ce`) — drives the scroll wave. */
  flow: number;
  /** False while reduced-motion or a disc flight suppresses the wave. */
  flowOn: boolean;
  /** The rail is dragging, so the discs use their tight follow rate. */
  railDrag: boolean;
}

export interface JewelCaseInstance {
  update(
    dt: number,
    position: number,
    flight: { others: number; active: number; inbound: boolean },
    preload: { active: boolean; rise: number },
    immediate: boolean,
    pointer?: JewelCasePointer
  ): number;
  dispose(): void;
  /** Extra terminal scroll slots this extension adds to the rail (0 = none). */
  reach: number;
  /** Raycast the case with the gallery's own raycaster. Records the hit point. */
  hitTest(raycaster: THREE.Raycaster): boolean;
  /** Claim a press that landed on the case. */
  pointerDown(): boolean;
  /** A drag on the case has begun. */
  dragStart(): void;
  /** Drag delta in CSS pixels and the elapsed milliseconds. */
  drag(dx: number, dy: number, dtMs: number): void;
  /** Pointer released — keep the momentum, never snap back. */
  release(): void;
  /**
   * Click/tap on the case: select it as its own rail object and give it the
   * discs' press feedback. Returns true when the rail should travel to the case.
   */
  tap(): boolean;
  /** Keyboard rotation. Returns true when the case consumed the key. */
  key(event: KeyboardEvent): boolean;
}

declare global {
  interface Window {
    siteJewelCaseExtension?: {
      create(options: JewelCaseCreateOptions): JewelCaseInstance | null;
    };
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A translated box in millimetres. */
function box(width: number, height: number, depth: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
}

/** Merge parts and scale from millimetres into disc-radius units. */
function mergeParts(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  if (!geometry) throw new Error('jewel case: geometry merge failed');
  return geometry.scale(MM, MM, MM);
}

/**
 * Clear polycarbonate shell. Near-clear faces with clearcoat reflections; a
 * generic Fresnel term thickens the apparent opacity at grazing angles so the
 * rims and edges read as solid plastic. Original shader injection (a standard
 * Fresnel expression) — no wear maps, sheen bands or edge attributes.
 */
function makePlastic() {
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b9bcc0'),
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  material.customProgramCacheKey = () => 'a24-jewel-plastic';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      [
        'float jewelFresnel = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);',
        'diffuseColor.a = clamp(diffuseColor.a + jewelFresnel * 0.35, 0.0, 1.0);',
        '#include <opaque_fragment>',
      ].join('\n')
    );
  };
  return material;
}

/** Satin black polystyrene tray. */
function makeTrayMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#151518'),
    roughness: 0.6,
    metalness: 0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.4,
    envMapIntensity: 1.2,
  });
}

/** Printed paper insert stock. */
function makePaperMaterial(map: THREE.Texture) {
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.62,
    metalness: 0,
    envMapIntensity: 0.5,
  });
}

/** Clear base: back plate, four walls and two hinge knuckles on the left. */
function makeBaseGeometry() {
  const back = -5.2;
  const knuckleY = 52;
  return mergeParts([
    box(140, 123, 1, 0, 0, back + 0.5),
    box(1, 121, 10.4, -70, 0, 0),
    box(1, 121, 10.4, 70, 0, 0),
    box(140, 1, 10.4, 0, 61.5, 0),
    box(140, 1, 10.4, 0, -61.5, 0),
    new THREE.CylinderGeometry(1.8, 1.8, 9, 12).translate(-69, knuckleY, 0),
    new THREE.CylinderGeometry(1.8, 1.8, 9, 12).translate(-69, -knuckleY, 0),
  ]);
}

/** Clear lid: front plate and top/bottom flanges. */
function makeLidGeometry() {
  const front = 5.2;
  return mergeParts([
    box(142, 125, 1.5, 0, 0, front - 0.75),
    box(142, 1, 8, 0, 62, front - 4),
    box(142, 1, 8, 0, -62, front - 4),
  ]);
}

/** Dark tray slab plus the left hinge spine that shows at the rail's angle. */
function makeTrayGeometry() {
  return mergeParts([
    box(136, 121, 5, 0, 0, -1.6),
    box(13, 121, 9.4, -63.5, 0, -0.2),
  ]);
}

/** Draw an image cover-fit into a rectangle. */
function drawCoverFit(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = image.naturalWidth || w;
  const ih = image.naturalHeight || h;
  const ratio = Math.max(w / iw, h / ih);
  const dw = iw * ratio;
  const dh = ih * ratio;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * Blit the existing A24 title wordmark (black on transparency) as light ink.
 * Uses the asset's own alpha via `source-in`; no new artwork is authored.
 */
function drawWordmark(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  ink = '#f3f1ec'
) {
  const iw = image.naturalWidth || maxW;
  const ih = image.naturalHeight || maxH;
  const ratio = Math.min(maxW / iw, maxH / ih);
  const w = Math.max(1, Math.round(iw * ratio));
  const h = Math.max(1, Math.round(ih * ratio));
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const sctx = scratch.getContext('2d');
  if (!sctx) return;
  sctx.drawImage(image, 0, 0, w, h);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = ink;
  sctx.fillRect(0, 0, w, h);
  ctx.drawImage(scratch, Math.round(cx - w / 2), Math.round(cy - h / 2));
}

function create(options: JewelCaseCreateOptions): JewelCaseInstance | null {
  // Films rail only. Television (and any other namespace) gets nothing.
  if (options.namespace !== 'films' || !options.count) return null;

  const { gallery, renderer, settings, count, coverArt } = options;
  const year = (options.year || '').trim();
  const num = (value: number | undefined, fallback: number) =>
    Number.isFinite(value) ? (value as number) : fallback;

  const hGap = num(settings.hGap, 2.3);
  const depthGap = num(settings.depthGap, 1);
  const discThickness = num(settings.discThickness, 0.01);
  const inactiveScale = num(settings.inactiveScale, 0.8);
  const followBase = num(settings.followBase, 11);
  const followFalloff = num(settings.followFalloff, 1.15);
  const followMin = num(settings.followMin, 6.5);
  const followTight = num(settings.followTight, 15);
  const touchGap = num(settings.touchGap, 2.2);
  const touchDropY = num(settings.touchDropY, 1);
  const touchDepth = num(settings.touchDepth, 0.5);
  const touchInactiveScale = num(settings.touchInactiveScale, 0.6);
  const galleryRotY = num(settings.galleryRotY, -30);
  const depth = Math.max(discThickness * 3, 0.12, depthGap) * 2.4;

  // Interaction constants are read from the gallery's own configuration, so the
  // case matches the discs' sensitivity, smoothing and motion intensity exactly.
  const hoverTiltStrength = num(settings.hoverTiltStrength, 0.21);
  const dragSensitivity = num(settings.dragSensitivity, 0.95);
  const dragVelocitySmoothing = num(settings.dragVelocitySmoothing, 0.32);
  const pushDamping = num(settings.pushDamping, 4.5);
  const pushReturn = num(settings.pushReturn, 3.4);
  const pressDepth = num(settings.pressDepth, 0.55);
  const pressTilt = num(settings.pressTilt, 1.5);
  const wipePush = num(settings.wipePush, 0.012);
  const wipePushMax = num(settings.wipePushMax, 0.5);
  const wipeSpin = num(settings.wipeSpin, 0.009);
  const wipeSpinMax = num(settings.wipeSpinMax, 0.4);
  const wipeMinSpeed = num(settings.wipeMinSpeed, 9);
  // Scroll-wave constants: the discs' own flow lean / dip / bank.
  const flowLean = num(settings.flowLean, 0.055);
  const flowLeanMax = num(settings.flowLeanMax, 0.3);
  const flowBank = num(settings.flowBank, 0.32);
  const flowDip = num(settings.flowDip, 0.014);
  const flowDipMax = num(settings.flowDipMax, 0.09);
  /** Same per-pixel rotation factor the discs use when dragged. */
  const dragFactor = dragSensitivity * 0.0045;
  const mount = options.mount;

  const touchQuery = window.matchMedia('(max-width: 991px)');
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let disposed = false;
  let placed = false;

  const baseGeometry = makeBaseGeometry();
  const lidGeometry = makeLidGeometry();
  const trayGeometry = makeTrayGeometry();
  const coverGeometry = new THREE.PlaneGeometry(130 * MM, 118 * MM);
  const rearGeometry = new THREE.PlaneGeometry(130 * MM, 118 * MM);
  const spineGeometry = new THREE.PlaneGeometry(9.4 * MM, 118 * MM);
  const pickGeometry = new THREE.BoxGeometry(CASE_W * MM, CASE_H * MM, CASE_D * MM);

  const plastic = makePlastic();
  const trayMaterial = makeTrayMaterial();
  const pickMaterial = new THREE.MeshBasicMaterial();

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const makeCanvasTexture = (w: number, h: number, fill: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, w, h);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return { canvas, ctx, texture };
  };

  const front = makeCanvasTexture(COVER_SIZE, COVER_SIZE, '#0c0c0e');
  const rear = makeCanvasTexture(COVER_SIZE, 928, '#0e0e11');
  const spine = makeCanvasTexture(128, 1536, '#0e0e11');

  const coverMaterial = makePaperMaterial(front.texture);
  coverMaterial.roughness = 0.5;
  coverMaterial.envMapIntensity = 0.6;
  const rearMaterial = makePaperMaterial(rear.texture);
  const spineMaterial = makePaperMaterial(spine.texture);

  const baseMesh = new THREE.Mesh(baseGeometry, plastic);
  const lidMesh = new THREE.Mesh(lidGeometry, plastic);
  const trayMesh = new THREE.Mesh(trayGeometry, trayMaterial);
  const coverMesh = new THREE.Mesh(coverGeometry, coverMaterial);
  coverMesh.position.z = 3.0 * MM;
  // Rear insert sits behind the tray, read through the clear back plate.
  const rearMesh = new THREE.Mesh(rearGeometry, rearMaterial);
  rearMesh.position.z = -4.18 * MM;
  rearMesh.rotation.y = Math.PI;
  // Spine label on the hinge edge, facing out of the left side.
  const spineMesh = new THREE.Mesh(spineGeometry, spineMaterial);
  spineMesh.position.set(-70.06 * MM, 0, -0.2 * MM);
  spineMesh.rotation.y = -Math.PI / 2;

  // Invisible volume proxy: one cheap box for the gallery's raycaster. It is
  // never added to the disc pick list, so the case can never select a film.
  const pickMesh = new THREE.Mesh(pickGeometry, pickMaterial);
  pickMesh.visible = false;

  /** User rotation lives on its own node, exactly like a disc's `spin` group. */
  const spin = new THREE.Group();
  spin.add(trayMesh, coverMesh, rearMesh, spineMesh, baseMesh, lidMesh, pickMesh);

  const group = new THREE.Group();
  group.add(spin);
  group.visible = false;
  gallery.add(group);
  const meshes = [trayMesh, coverMesh, rearMesh, spineMesh, baseMesh, lidMesh];

  // ---------------------------------------------------------------- artwork
  // Existing A24 assets only. Each film ships disc/trailer/vector.webp; the
  // wordmark and a trailer still are reused for a restrained rear insert.
  const images: HTMLImageElement[] = [];
  let discImage: HTMLImageElement | null = null;
  let stillImage: HTMLImageElement | null = null;
  let markImage: HTMLImageElement | null = null;

  const sibling = (name: string) =>
    coverArt ? coverArt.replace(/[^/]*$/, name) : '';

  const load = (url: string, done: (image: HTMLImageElement) => void) => {
    if (!url) return;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      if (disposed) return;
      done(image);
    };
    image.onerror = () => {
      /* keep the placeholder — the case still reads as a physical object */
    };
    images.push(image);
    image.src = url;
  };

  const paintFront = () => {
    if (!front.ctx || !discImage) return;
    drawCoverFit(front.ctx, discImage, 0, 0, COVER_SIZE, COVER_SIZE);
    front.texture.needsUpdate = true;
  };

  const paintRear = () => {
    const ctx = rear.ctx;
    if (!ctx) return;
    const w = rear.canvas.width;
    const h = rear.canvas.height;
    ctx.fillStyle = '#0e0e11';
    ctx.fillRect(0, 0, w, h);
    // Printed border rule.
    ctx.strokeStyle = 'rgba(243,241,236,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.055, h * 0.05, w * 0.89, h * 0.9);
    if (markImage) drawWordmark(ctx, markImage, w / 2, h * 0.155, w * 0.74, h * 0.1);
    if (stillImage) {
      drawCoverFit(ctx, stillImage, w * 0.12, h * 0.245, w * 0.76, h * 0.46);
      ctx.strokeStyle = 'rgba(243,241,236,0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(w * 0.12, h * 0.245, w * 0.76, h * 0.46);
    }
    ctx.fillStyle = 'rgba(243,241,236,0.72)';
    ctx.font = `500 ${Math.round(h * 0.032)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (year) ctx.fillText(year, w * 0.12, h * 0.8);
    ctx.textAlign = 'right';
    ctx.fillText('A24', w * 0.88, h * 0.8);
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(243,241,236,0.14)';
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.755);
    ctx.lineTo(w * 0.88, h * 0.755);
    ctx.stroke();
    rear.texture.needsUpdate = true;
  };

  const paintSpine = () => {
    const ctx = spine.ctx;
    if (!ctx) return;
    const w = spine.canvas.width;
    const h = spine.canvas.height;
    ctx.fillStyle = '#0e0e11';
    ctx.fillRect(0, 0, w, h);
    if (markImage) {
      ctx.save();
      ctx.translate(w / 2, h * 0.46);
      ctx.rotate(Math.PI / 2);
      drawWordmark(ctx, markImage, 0, 0, h * 0.74, w * 0.56);
      ctx.restore();
    }
    if (year) {
      ctx.save();
      ctx.translate(w / 2, h * 0.925);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = 'rgba(243,241,236,0.7)';
      ctx.font = `500 ${Math.round(w * 0.3)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(year, 0, 0);
      ctx.restore();
    }
    spine.texture.needsUpdate = true;
  };

  load(coverArt, (image) => {
    discImage = image;
    paintFront();
  });
  load(sibling('trailer.webp'), (image) => {
    stillImage = image;
    paintRear();
  });
  load(sibling('vector.webp'), (image) => {
    markImage = image;
    paintRear();
    paintSpine();
  });
  paintRear();
  paintSpine();

  // ------------------------------------------------------- rail + interaction
  let railX = 0;
  let railY = 0;
  let railZ = 0;
  let railYaw = 0;
  let railBank = 0;
  let railScale = CASE_SCALE;
  let selected = false;
  let hover = 0;
  let wasHit = false;
  let grabbing = false;
  let homing = false;
  let spinX = 0;
  let spinY = 0;
  let spinVX = 0;
  let spinVY = 0;
  let hitX = 0;
  let hitY = 0;
  let pushZ = 0;
  let pushVZ = 0;
  let pushRotX = 0;
  let pushRotY = 0;
  let pushRotVX = 0;
  let pushRotVY = 0;

  const hitTest = (raycaster: THREE.Raycaster) => {
    if (disposed || !group.visible) return false;
    group.updateWorldMatrix(true, true);
    const hits = raycaster.intersectObject(pickMesh, false);
    if (!hits.length) return false;
    const local = pickMesh.worldToLocal(hits[0].point.clone());
    hitX = clamp(local.x / ((CASE_W * MM) / 2), -1, 1);
    hitY = clamp(local.y / ((CASE_H * MM) / 2), -1, 1);
    return true;
  };

  const pointerDown = () => {
    if (disposed || !group.visible) return false;
    // Grabbing arrests any glide, exactly like grabbing a spinning disc.
    spinVX = 0;
    spinVY = 0;
    homing = false;
    return true;
  };

  const setSelected = (value: boolean) => {
    if (selected === value) return;
    selected = value;
    if (!mount) return;
    if (value) mount.setAttribute('data-jewel-case', 'selected');
    else mount.removeAttribute('data-jewel-case');
  };

  const dragStart = () => {
    if (disposed) return;
    grabbing = true;
    homing = false;
    setSelected(true);
    // No press impulse here: the discs apply `Dr` on click, never on drag.
    // Injecting one into a drag left a decaying rotation offset that read as
    // the case "easing back" after release.
  };

  /**
   * Click/tap: the discs' `Dr` press feedback, then selection. A disc click
   * either travels the rail (neighbour) or opens the film (active). The case has
   * no production record, so it travels the rail and keeps focus instead.
   */
  const tap = () => {
    if (disposed || !group.visible) return false;
    setSelected(true);
    if (!reducedQuery.matches) {
      pushVZ -= pressDepth;
      pushRotVY += hitX * pressTilt;
      pushRotVX -= hitY * pressTilt;
    }
    try {
      mount?.focus({ preventScroll: true });
    } catch {
      /* focus is a convenience, never a requirement */
    }
    // Ask the rail to bring the case to its terminal slot when it is off-centre.
    return true;
  };

  const drag = (dx: number, dy: number, dtMs: number) => {
    if (disposed || !grabbing) return;
    const beforeX = spinX;
    const beforeY = spinY;
    // Yaw is unbounded so the case can be turned right around to its back.
    spinY += dx * dragFactor;
    spinX = clamp(spinX + dy * dragFactor, -PITCH_LIMIT, PITCH_LIMIT);
    const seconds = Math.max(8, dtMs) / 1000;
    const vy = clamp((spinY - beforeY) / seconds, -SPIN_SPEED_MAX, SPIN_SPEED_MAX);
    const vx = clamp((spinX - beforeX) / seconds, -SPIN_SPEED_MAX, SPIN_SPEED_MAX);
    spinVY += (vy - spinVY) * dragVelocitySmoothing;
    spinVX += (vx - spinVX) * dragVelocitySmoothing;
  };

  const release = () => {
    if (disposed) return;
    grabbing = false;
    if (reducedQuery.matches) {
      spinVX = 0;
      spinVY = 0;
    }
    // Momentum is kept: the update loop glides it down with exponential damping.
  };

  const key = (event: KeyboardEvent) => {
    if (disposed || !group.visible || event.altKey || event.metaKey || event.ctrlKey) return false;
    const k = event.key;
    if (event.shiftKey && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      homing = false;
      spinVY += k === 'ArrowRight' ? KEY_IMPULSE : -KEY_IMPULSE;
      spinVY = clamp(spinVY, -SPIN_SPEED_MAX, SPIN_SPEED_MAX);
      return true;
    }
    if (!event.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown')) {
      homing = false;
      spinVX += k === 'ArrowDown' ? KEY_IMPULSE : -KEY_IMPULSE;
      spinVX = clamp(spinVX, -SPIN_SPEED_MAX, SPIN_SPEED_MAX);
      return true;
    }
    if (k === 'Backspace') {
      homing = true;
      spinVX = 0;
      spinVY = 0;
      return true;
    }
    return false;
  };

  function update(
    dt: number,
    position: number,
    flight: { others: number; active: number; inbound: boolean },
    _preload: { active: boolean; rise: number },
    immediate: boolean,
    pointer?: JewelCasePointer
  ): number {
    if (disposed) return 0;
    try {
      const rawOffset = count - position;
      const distance = Math.abs(rawOffset);
      const visible = distance <= VISIBILITY_WINDOW;
      group.visible = visible;
      if (!visible) {
        placed = false;
        // Nothing off-rail may keep the render loop awake. User rotation is
        // deliberately NOT cleared: the chosen orientation is retained.
        setSelected(false);
        hover = 0;
        wasHit = false;
        grabbing = false;
        homing = false;
        spinVX = 0;
        spinVY = 0;
        railBank = 0;
        group.rotation.z = 0;
        pushZ = pushVZ = pushRotX = pushRotY = pushRotVX = pushRotVY = 0;
        return 0;
      }

      const reduced = reducedQuery.matches;
      const offset = rawOffset + TERMINAL_CLEARANCE;
      const adist = Math.abs(offset);
      const touch = touchQuery.matches;

      // ---- scroll wave: the discs' own flow lean / dip / bank, driven by the
      // rail's shared smoothed velocity `Ce`. The case is a non-active item, so
      // it takes the discs' "other" multipliers (lean x1.12, dip x1, bank x1).
      const flow = num(pointer?.flow, 0);
      const flowOn = pointer?.flowOn === true && !reduced;
      const lean = flowOn
        ? clamp(Math.sign(flow) * Math.sqrt(Math.abs(flow)) * flowLean, -flowLeanMax, flowLeanMax)
        : 0;
      const dip = flowOn ? Math.min(flowDipMax, Math.abs(flow) * flowDip) : 0;
      const bank = -lean * flowBank;

      let x: number;
      let y: number;
      let z: number;
      let rotY: number;
      let scale: number;
      if (touch) {
        const o = Math.min(adist, 2.5);
        x = offset * touchGap;
        y = -o * touchDropY - dip;
        z = -o * touchDepth;
        rotY = clamp(-offset, 0, 1) * -2 * THREE.MathUtils.degToRad(galleryRotY) + lean * 1.12;
        scale = Math.max(touchInactiveScale, 1 - adist * (1 - touchInactiveScale));
      } else {
        const angle = offset * 0.35;
        x = Math.sin(angle) * hGap * 2.4;
        y = -dip;
        z = depth * (1 - Math.cos(angle));
        rotY = -angle + lean * 1.12;
        scale = Math.max(inactiveScale, 1 - adist * (1 - inactiveScale) * 0.6);
      }
      x *= END_GAP;
      scale *= clamp(flight.others, 0, 1);
      const targetScale = scale * CASE_SCALE;

      const snap = immediate || reduced || !placed;
      // The discs use followTight while the rail is being dragged.
      const follow = pointer?.railDrag
        ? followTight
        : clamp(followBase - distance * followFalloff, followMin, followTight);
      const amount = snap ? 1 : Math.min(1, dt * follow);

      // Rail state is tracked separately so hover tilt and press push are pure
      // offsets and can never feed back into the approved rail positioning.
      const railResidual =
        Math.abs(x - railX) + Math.abs(y - railY) + Math.abs(z - railZ) +
        Math.abs(targetScale - railScale) + Math.abs(rotY - railYaw) +
        Math.abs(bank - railBank);

      if (snap || railResidual < 1e-4) {
        railX = x;
        railY = y;
        railZ = z;
        railYaw = rotY;
        railBank = bank;
        railScale = targetScale;
        placed = true;
      } else {
        railX += (x - railX) * amount;
        railY += (y - railY) * amount;
        railZ += (z - railZ) * amount;
        railYaw += (rotY - railYaw) * amount;
        railBank += (bank - railBank) * amount;
        railScale += (targetScale - railScale) * amount;
      }

      // Selection follows the rail, exactly as a disc's active state does.
      if (distance > 0.5) setSelected(false);

      // ---- hover: identical tilt law and smoothing to the discs ----
      const isGrab = pointer?.grab === true || grabbing;
      const isHit = pointer?.hit === true && !isGrab;
      const px = num(pointer?.nx, 0);
      const py = num(pointer?.ny, 0);
      if (isHit && !wasHit && !reduced) {
        // Fast pointer entry nudges the case, like the discs' wipe impulse.
        const vx = num(pointer?.vx, 0);
        const vy = num(pointer?.vy, 0);
        if (Math.hypot(vx, vy) >= wipeMinSpeed) {
          pushVZ -= clamp(vy * wipePush, -wipePushMax, wipePushMax);
          pushRotVY += clamp(vx * wipeSpin, -wipeSpinMax, wipeSpinMax);
          pushRotVX -= clamp(vy * wipeSpin, -wipeSpinMax, wipeSpinMax);
        }
      }
      wasHit = isHit;
      const hoverTarget = isHit ? 1 : 0;
      const hoverDelta = hoverTarget - hover;
      hover += hoverDelta * (reduced ? 1 : Math.min(1, dt * 10));

      // ---- spin: free yaw, limited pitch, inertial release ----
      if (homing) {
        const targetY = Math.round(spinY / TAU) * TAU;
        const k = reduced ? 1 : Math.min(1, dt * 4);
        spinY += (targetY - spinY) * k;
        spinX += (0 - spinX) * k;
        if (Math.abs(targetY - spinY) < 1e-3 && Math.abs(spinX) < 1e-3) {
          spinY = targetY;
          spinX = 0;
          homing = false;
        }
      } else if (!isGrab) {
        if (reduced) {
          spinVX = 0;
          spinVY = 0;
        } else {
          spinY += spinVY * dt;
          spinX = clamp(spinX + spinVX * dt, -PITCH_LIMIT, PITCH_LIMIT);
          const damp = Math.exp(-pushDamping * dt);
          spinVY *= damp;
          spinVX *= damp;
          if (Math.abs(spinVY) < 1e-3) spinVY = 0;
          if (Math.abs(spinVX) < 1e-3) spinVX = 0;
        }
      }

      // ---- press / wipe spring: same damping and return as the discs ----
      let pushSum =
        Math.abs(pushZ) + Math.abs(pushVZ) +
        Math.abs(pushRotX) + Math.abs(pushRotY) +
        Math.abs(pushRotVX) + Math.abs(pushRotVY);
      if (pushSum > 8e-4 && !reduced) {
        const damp = Math.exp(-pushDamping * dt);
        const back = Math.min(1, dt * pushReturn);
        pushZ += pushVZ * dt;
        pushVZ *= damp;
        pushRotX += pushRotVX * dt;
        pushRotVX *= damp;
        pushRotY += pushRotVY * dt;
        pushRotVY *= damp;
        pushZ -= pushZ * back;
        pushRotX -= pushRotX * back;
        pushRotY -= pushRotY * back;
      } else if (pushSum > 0) {
        pushZ = pushVZ = pushRotX = pushRotY = pushRotVX = pushRotVY = 0;
        pushSum = 0;
      }

      group.position.set(railX, railY, railZ + pushZ);
      group.rotation.set(
        hover * hoverTiltStrength * py,
        railYaw + hover * hoverTiltStrength * px,
        railBank
      );
      group.scale.setScalar(railScale);
      spin.rotation.x = spinX + pushRotX;
      spin.rotation.y = spinY + pushRotY;

      const order = Math.round(500 + railZ * 10 - count * 0.01);
      for (const mesh of meshes) mesh.renderOrder = order;

      const motion =
        pushSum + Math.abs(spinVX) + Math.abs(spinVY) +
        Math.abs(hoverTarget - hover) + (homing ? 1 : 0);
      return (snap ? 0 : railResidual) + motion;
    } catch {
      return 0;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try {
      for (const image of images) {
        image.onload = null;
        image.onerror = null;
      }
      images.length = 0;
      discImage = stillImage = markImage = null;
      mount?.removeAttribute('data-jewel-case');
      gallery.remove(group);
      baseGeometry.dispose();
      lidGeometry.dispose();
      trayGeometry.dispose();
      coverGeometry.dispose();
      rearGeometry.dispose();
      spineGeometry.dispose();
      pickGeometry.dispose();
      plastic.dispose();
      trayMaterial.dispose();
      coverMaterial.dispose();
      rearMaterial.dispose();
      spineMaterial.dispose();
      pickMaterial.dispose();
      front.texture.dispose();
      rear.texture.dispose();
      spine.texture.dispose();
    } catch {
      /* cleanup must never throw into the gallery's Barba teardown */
    }
  }

  return { update, dispose, reach: REACH, hitTest, pointerDown, dragStart, drag, release, tap, key };
}

if (typeof window !== 'undefined') {
  window.siteJewelCaseExtension = { create };
}
