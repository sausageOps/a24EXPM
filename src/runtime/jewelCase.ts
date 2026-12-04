/**
 * A24 Films rail — ONE decorative jewel case at the end of the rail.
 *
 * Visual experiment (approved). Independently implemented with Three.js primitives:
 * no Discography source, shaders, textures or artwork are copied. The case is a
 * non-pickable, non-production decoration that rides the existing gallery group,
 * so it inherits the A24 renderer, camera, lights, PMREM environment, fog and the
 * on-demand render loop. It contributes layout residual only while it is settling,
 * so the gallery still parks when idle.
 *
 * Integration contract (see the minimal hook in experienceCore.js):
 *   window.siteJewelCaseExtension.create({ scene, gallery, camera, renderer,
 *                                          settings, count, coverArt, namespace })
 *     -> { update(dt, position, flight, preload, immediate): number, dispose(): void } | null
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
/**
 * Extra scroll slots the Films rail gains so the case can be brought fully into
 * frame. The core rests at the integer slot `count` (12); the case is positioned
 * a touch beyond centre (TERMINAL_CLEARANCE) so it keeps a comfortable gap from
 * the final CD, which remains the active disc at full scale.
 */
const REACH = 1;
/** Small terminal offset (in rail slots) that frames the case just past centre. */
const TERMINAL_CLEARANCE = 0.13;
/** The case fades in only as the rail nears its end (distance in rail slots). */
const VISIBILITY_WINDOW = 3.5;
/** Cover artwork canvas resolution. */
const COVER_SIZE = 1024;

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
}

export interface JewelCaseCreateOptions {
  scene: THREE.Scene;
  gallery: THREE.Group;
  camera: THREE.Camera;
  renderer: THREE.WebGLRenderer;
  settings: RailSettings;
  count: number;
  coverArt: string;
  namespace: string;
}

export interface JewelCaseInstance {
  update(
    dt: number,
    position: number,
    flight: { others: number; active: number; inbound: boolean },
    preload: { active: boolean; rise: number },
    immediate: boolean
  ): number;
  dispose(): void;
  /** Extra terminal scroll slots this extension adds to the rail (0 = none). */
  reach: number;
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

/** Draw the cover image into a square canvas (cover-fit, no hole punch). */
function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement) {
  const size = COVER_SIZE;
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(0, 0, size, size);
  const width = image.naturalWidth || size;
  const height = image.naturalHeight || size;
  const ratio = Math.max(size / width, size / height);
  const w = width * ratio;
  const h = height * ratio;
  ctx.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
}

function create(options: JewelCaseCreateOptions): JewelCaseInstance | null {
  // Films rail only. Television (and any other namespace) gets nothing.
  if (options.namespace !== 'films' || !options.count) return null;

  const { gallery, renderer, settings, count, coverArt } = options;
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

  const touchQuery = window.matchMedia('(max-width: 991px)');
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let disposed = false;
  let placed = false;

  const baseGeometry = makeBaseGeometry();
  const lidGeometry = makeLidGeometry();
  const trayGeometry = makeTrayGeometry();
  const coverGeometry = new THREE.PlaneGeometry(130 * MM, 118 * MM);

  const plastic = makePlastic();
  const trayMaterial = makeTrayMaterial();

  const coverCanvas = document.createElement('canvas');
  coverCanvas.width = coverCanvas.height = COVER_SIZE;
  const coverCtx = coverCanvas.getContext('2d');
  if (coverCtx) {
    coverCtx.fillStyle = '#0c0c0e';
    coverCtx.fillRect(0, 0, COVER_SIZE, COVER_SIZE);
  }
  const coverTexture = new THREE.CanvasTexture(coverCanvas);
  coverTexture.colorSpace = THREE.SRGBColorSpace;
  coverTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const coverMaterial = new THREE.MeshStandardMaterial({
    map: coverTexture,
    roughness: 0.5,
    metalness: 0,
    envMapIntensity: 0.6,
  });

  const baseMesh = new THREE.Mesh(baseGeometry, plastic);
  const lidMesh = new THREE.Mesh(lidGeometry, plastic);
  const trayMesh = new THREE.Mesh(trayGeometry, trayMaterial);
  const coverMesh = new THREE.Mesh(coverGeometry, coverMaterial);
  coverMesh.position.z = 3.0 * MM;

  const group = new THREE.Group();
  group.add(trayMesh, coverMesh, baseMesh, lidMesh);
  group.visible = false;
  gallery.add(group);
  const meshes = [trayMesh, coverMesh, baseMesh, lidMesh];

  // Load the existing A24 cover artwork asynchronously; the browser cache already
  // holds it from the rail. Guard against disposal while in flight.
  let image: HTMLImageElement | null = null;
  if (coverArt) {
    image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      if (disposed || !coverCtx || !image) return;
      drawCover(coverCtx, image);
      coverTexture.needsUpdate = true;
    };
    image.onerror = () => {
      /* keep the placeholder */
    };
    image.src = coverArt;
  }

  function update(
    dt: number,
    position: number,
    flight: { others: number; active: number; inbound: boolean },
    _preload: { active: boolean; rise: number },
    immediate: boolean
  ): number {
    if (disposed) return 0;
    try {
      const rawOffset = count - position;
      const distance = Math.abs(rawOffset);
      // The case only appears as the rail nears its end, then slides into frame.
      const visible = distance <= VISIBILITY_WINDOW;
      group.visible = visible;
      if (!visible) {
        placed = false;
        return 0;
      }

      // Position a touch beyond the terminal slot so the case keeps a comfortable
      // gap from the final CD (which stays the active disc at full scale).
      const offset = rawOffset + TERMINAL_CLEARANCE;
      const adist = Math.abs(offset);
      const touch = touchQuery.matches;
      let x: number;
      let y: number;
      let z: number;
      let rotY: number;
      let scale: number;
      if (touch) {
        const o = Math.min(adist, 2.5);
        x = offset * touchGap;
        y = -o * touchDropY;
        z = -o * touchDepth;
        rotY = clamp(-offset, 0, 1) * -2 * THREE.MathUtils.degToRad(galleryRotY);
        scale = Math.max(touchInactiveScale, 1 - adist * (1 - touchInactiveScale));
      } else {
        const angle = offset * 0.35;
        x = Math.sin(angle) * hGap * 2.4;
        y = 0;
        z = depth * (1 - Math.cos(angle));
        rotY = -angle;
        scale = Math.max(inactiveScale, 1 - adist * (1 - inactiveScale) * 0.6);
      }
      // Small visual clearance after the final CD.
      x *= END_GAP;
      // The case is a non-active "other": recede with the flight envelope.
      scale *= clamp(flight.others, 0, 1);
      const targetScale = scale * CASE_SCALE;

      const snap = immediate || reducedQuery.matches || !placed;
      const k = clamp(followBase - distance * followFalloff, followMin, followTight);
      const amount = snap ? 1 : Math.min(1, dt * k);

      const p = group.position;
      const r = group.rotation;
      const s = group.scale.x || targetScale;
      const residual =
        Math.abs(x - p.x) + Math.abs(y - p.y) + Math.abs(z - p.z) +
        Math.abs(targetScale - s) + Math.abs(rotY - r.y);

      if (snap || residual < 1e-4) {
        p.set(x, y, z);
        r.set(0, rotY, 0);
        group.scale.setScalar(targetScale);
        placed = true;
      } else {
        p.x += (x - p.x) * amount;
        p.y += (y - p.y) * amount;
        p.z += (z - p.z) * amount;
        r.y += (rotY - r.y) * amount;
        group.scale.setScalar(s + (targetScale - s) * amount);
      }

      const order = Math.round(500 + z * 10 - count * 0.01);
      for (const mesh of meshes) mesh.renderOrder = order;
      return snap ? 0 : residual;
    } catch {
      return 0;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try {
      if (image) {
        image.onload = null;
        image.onerror = null;
        image = null;
      }
      gallery.remove(group);
      baseGeometry.dispose();
      lidGeometry.dispose();
      trayGeometry.dispose();
      coverGeometry.dispose();
      plastic.dispose();
      trayMaterial.dispose();
      coverMaterial.dispose();
      coverTexture.dispose();
    } catch {
      /* cleanup must never throw into the gallery's Barba teardown */
    }
  }

  return { update, dispose, reach: REACH };
}

if (typeof window !== 'undefined') {
  window.siteJewelCaseExtension = { create };
}
