import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { playLightningCrackSound } from '../utils/sound.ts';

export type GavelImpactEvent = {
  hit: 1 | 2 | 'BREAK';
  mode: 'SOLD' | 'UNSOLD';
};

interface Gavel3DEffectProps {
  mode: 'SOLD' | 'UNSOLD';
  saleKey: string;
  accentHex?: string;
  onImpact?: (evt: GavelImpactEvent) => void;
}

const _tmpVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createWoodTextures(darkVariant: boolean): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const albedo = document.createElement('canvas');
  albedo.width = 512;
  albedo.height = 512;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = 512;
  bump.height = 512;
  const bCtx = bump.getContext('2d');

  if (ctx && bCtx) {
    ctx.fillStyle = darkVariant ? '#341911' : '#5e2915';
    ctx.fillRect(0, 0, 512, 512);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y++) {
      const wave = Math.sin(y * 0.042) * 18 + Math.sin(y * 0.13) * 6;
      const n = 0.5 + 0.5 * Math.sin((y + wave) * 0.24);
      const alpha = 0.07 + 0.12 * n;
      ctx.fillStyle = y % 3 === 0 ? `rgba(18, 6, 3, ${alpha})` : `rgba(176, 98, 48, ${alpha * 0.65})`;
      ctx.fillRect(0, y, 512, 2);

      const bVal = Math.round(92 + n * 76);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(0, y, 512, 2);
    }

    for (let i = 0; i < 200; i++) {
      const rx = (i * 89) % 512;
      const ry = (i * 193) % 512;
      const len = 32 + (i % 64);
      ctx.fillStyle = 'rgba(14, 5, 2, 0.24)';
      ctx.fillRect(rx, ry, len, 1.5);
      bCtx.fillStyle = 'rgb(40,40,40)';
      bCtx.fillRect(rx, ry, len, 1.5);
    }
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
    grad.addColorStop(0, 'rgba(0,0,0,0.88)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildLightningPoints(
  start: THREE.Vector3,
  end: THREE.Vector3,
  segments: number,
  jitter: number
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(start, end, t);
    if (i > 0 && i < segments) {
      const env = Math.sin(t * Math.PI);
      p.x += (Math.random() - 0.5) * jitter * env;
      p.y += (Math.random() - 0.5) * jitter * 0.45 * env;
      p.z += (Math.random() - 0.5) * jitter * 0.55 * env;
    }
    pts.push(p);
  }
  return pts;
}

const _headWorldPos = new THREE.Vector3();
const _headWorldQuat = new THREE.Quaternion();
const _handleWorldPos = new THREE.Vector3();
const _handleWorldQuat = new THREE.Quaternion();

function createGlassShardGeometry(variant: number): THREE.BufferGeometry {
  // Sharp angular triangular prism shard so tumbling facets catch crisp specular glints
  const shapes: [number, number][][] = [
    [
      [-0.14, -0.07],
      [0.19, -0.03],
      [-0.02, 0.22],
    ],
    [
      [-0.18, -0.09],
      [0.15, -0.06],
      [0.08, 0.25],
    ],
    [
      [-0.11, -0.12],
      [0.2, 0.02],
      [-0.07, 0.19],
    ],
  ];
  const tri = shapes[variant % shapes.length];
  const halfT = 0.015;
  const [a, b, c] = tri;

  const verts = new Float32Array([
    // Front face (+Z)
    a[0], a[1], halfT,
    b[0], b[1], halfT,
    c[0], c[1], halfT,
    // Back face (-Z)
    a[0], a[1], -halfT,
    c[0], c[1], -halfT,
    b[0], b[1], -halfT,
    // Side 1 (a-b)
    a[0], a[1], halfT,
    a[0], a[1], -halfT,
    b[0], b[1], -halfT,
    a[0], a[1], halfT,
    b[0], b[1], -halfT,
    b[0], b[1], halfT,
    // Side 2 (b-c)
    b[0], b[1], halfT,
    b[0], b[1], -halfT,
    c[0], c[1], -halfT,
    b[0], b[1], halfT,
    c[0], c[1], -halfT,
    c[0], c[1], halfT,
    // Side 3 (c-a)
    c[0], c[1], halfT,
    c[0], c[1], -halfT,
    a[0], a[1], -halfT,
    c[0], c[1], halfT,
    a[0], a[1], -halfT,
    a[0], a[1], halfT,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildBoltGroup(
  boltColorHex: number,
  coreColorHex: number,
  count: number,
  targetPoint: THREE.Vector3,
  spreadX: number
): {
  group: THREE.Group;
  disposables: { geo: THREE.BufferGeometry; mat: THREE.Material }[];
  updateStrikeProgress: (progress01: number) => void;
} {
  const group = new THREE.Group();
  const disposables: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  const drawables: {
    geo: THREE.BufferGeometry;
    maxCount: number;
    role: 'main' | 'fork' | 'surface';
  }[] = [];

  const registerDrawable = (geo: THREE.BufferGeometry, role: 'main' | 'fork' | 'surface') => {
    const maxCount = geo.index ? geo.index.count : geo.attributes.position.count;
    drawables.push({ geo, maxCount, role });
  };

  for (let b = 0; b < count; b++) {
    // Align origin strictly along the hammer's top-right -> down-left strike arc so thunder rides the hammer blow
    const start = new THREE.Vector3(
      targetPoint.x + 0.85 + Math.random() * (spreadX * 0.48),
      targetPoint.y + 3.4 + Math.random() * 1.05,
      targetPoint.z + 0.12 + Math.random() * 0.45
    );
    const end = new THREE.Vector3(
      targetPoint.x + (Math.random() - 0.5) * 0.28,
      targetPoint.y + 0.04,
      targetPoint.z + (Math.random() - 0.5) * 0.22
    );
    const pts = buildLightningPoints(start, end, 11, 0.92);
    const curve = new THREE.CatmullRomCurve3(pts);

    const outerGeo = new THREE.TubeGeometry(curve, 22, 0.04 + Math.random() * 0.025, 5, false);
    const outerMat = new THREE.MeshBasicMaterial({
      color: boltColorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(outerGeo, outerMat));
    disposables.push({ geo: outerGeo, mat: outerMat });
    registerDrawable(outerGeo, 'main');

    const coreGeo = new THREE.TubeGeometry(curve, 18, 0.016, 4, false);
    const coreMat = new THREE.MeshBasicMaterial({
      color: coreColorHex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(coreGeo, coreMat));
    disposables.push({ geo: coreGeo, mat: coreMat });
    registerDrawable(coreGeo, 'main');

    if (b % 2 === 0 && pts.length > 5) {
      const forkStart = pts[4 + (b % 3)];
      const forkEnd = forkStart
        .clone()
        .add(
          new THREE.Vector3(
            -0.25 - Math.random() * 0.85,
            -0.85 - Math.random() * 0.85,
            (Math.random() - 0.5) * 0.35
          )
        );
      const forkCurve = new THREE.CatmullRomCurve3(buildLightningPoints(forkStart, forkEnd, 6, 0.44));
      const forkGeo = new THREE.TubeGeometry(forkCurve, 12, 0.02, 4, false);
      const forkMat = new THREE.MeshBasicMaterial({
        color: boltColorHex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(forkGeo, forkMat));
      disposables.push({ geo: forkGeo, mat: forkMat });
      registerDrawable(forkGeo, 'fork');
    }
  }

  // Secondary electric surface arcs cracking outward & across the card from the strike crater on impact
  const surfaceArcCount = 6;
  const surfaceAngles = [-2.65, -2.05, -1.35, -0.55, 0.25, 2.75];
  for (let s = 0; s < surfaceArcCount; s++) {
    const angle = surfaceAngles[s] + (Math.random() - 0.5) * 0.28;
    const reach = 1.45 + Math.random() * 0.95;
    const arcStart = new THREE.Vector3(targetPoint.x, targetPoint.y + 0.04, targetPoint.z + 0.08);
    const arcEnd = new THREE.Vector3(
      targetPoint.x + Math.cos(angle) * reach,
      targetPoint.y + Math.sin(angle) * reach * 0.72,
      targetPoint.z + 0.16 + Math.random() * 0.22
    );
    const arcCurve = new THREE.CatmullRomCurve3(buildLightningPoints(arcStart, arcEnd, 7, 0.32));
    const arcGeo = new THREE.TubeGeometry(arcCurve, 12, 0.024, 4, false);
    const arcMat = new THREE.MeshBasicMaterial({
      color: coreColorHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(arcGeo, arcMat));
    disposables.push({ geo: arcGeo, mat: arcMat });
    registerDrawable(arcGeo, 'surface');
  }

  const updateStrikeProgress = (progress01: number) => {
    const p = THREE.MathUtils.clamp(progress01, 0, 1);
    for (const d of drawables) {
      let localP = p;
      if (d.role === 'fork') {
        localP = THREE.MathUtils.clamp((p - 0.32) / 0.58, 0, 1);
      } else if (d.role === 'surface') {
        localP = THREE.MathUtils.clamp((p - 0.84) / 0.16, 0, 1);
      } else {
        localP = Math.max(0.08, p);
      }
      d.geo.setDrawRange(0, Math.floor(d.maxCount * localP));
    }
  };

  return { group, disposables, updateStrikeProgress };
}

/** Projects a viewport screen coordinate onto the z = 0 world plane. */
function screenToWorldAtZ0(
  screenX: number,
  screenY: number,
  width: number,
  height: number,
  camera: THREE.PerspectiveCamera
): THREE.Vector3 {
  const ndcX = (screenX / width) * 2 - 1;
  const ndcY = -(screenY / height) * 2 + 1;
  const vec = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
  const dir = vec.sub(camera.position).normalize();
  const dist = -camera.position.z / dir.z;
  return camera.position.clone().addScaledVector(dir, dist);
}

function findPlayerCardRect(): DOMRect | null {
  const isMobile = window.innerWidth < 768;
  const preferred = document.querySelector<HTMLElement>(
    isMobile ? '[data-gavel-target="mobile"]' : '[data-gavel-target="desktop"]'
  );
  if (preferred) {
    const r = preferred.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) return r;
  }
  const fallback = document.querySelector<HTMLElement>('[data-gavel-target]');
  if (fallback) {
    const r = fallback.getBoundingClientRect();
    if (r.width > 40 && r.height > 40) return r;
  }
  return null;
}

export const Gavel3DEffect: React.FC<Gavel3DEffectProps> = ({
  mode,
  saleKey,
  accentHex,
  onImpact,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onImpactRef = useRef(onImpact);
  onImpactRef.current = onImpact;

  const [visible, setVisible] = useState(true);
  const [flashState, setFlashState] = useState<{ opacity: number; xPct: number; yPct: number }>({
    opacity: 0,
    xPct: 50,
    yPct: 45,
  });

  useEffect(() => {
    setVisible(true);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setVisible(false);
      return;
    }

    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const isSold = mode === 'SOLD';
    const isMobileViewport = window.innerWidth < 768;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();

    // Camera angled slightly down so the player card acts as a crisp horizontal stage plane
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 45);
    const baseCamPos = new THREE.Vector3(0, 0.8, 9.2);
    const lookTarget = new THREE.Vector3(0, 0, 0);
    camera.position.copy(baseCamPos);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();

    // Measure actual player card screen position and aim the gavel strike directly at it!
    const cardRect = findPlayerCardRect();
    const strikeScreenX = cardRect
      ? cardRect.left + cardRect.width * (isMobileViewport ? 0.5 : 0.48)
      : width * 0.5;
    const strikeScreenY = cardRect
      ? cardRect.top + cardRect.height * (isMobileViewport ? 0.34 : 0.42)
      : height * 0.44;
    const strikeWorld = screenToWorldAtZ0(strikeScreenX, strikeScreenY, width, height, camera);
    const xPct = Math.max(10, Math.min(90, (strikeScreenX / width) * 100));
    const yPct = Math.max(10, Math.min(90, (strikeScreenY / height) * 100));

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setVisible(false);
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Balanced studio lighting rig
    const hemi = new THREE.HemisphereLight(
      isSold ? 0x9ef7e3 : 0xb4b8ff,
      isSold ? 0x2c1b10 : 0x2b0c16,
      1.05
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    keyLight.position.set(4.5, 6.2, 5.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      isSold ? 0x00ff9d : 0xff476c,
      isSold ? 1.55 : 1.9
    );
    rimLight.position.set(-4.8, 3.4, -2.5);
    scene.add(rimLight);

    const impactColor = isSold
      ? accentHex
        ? new THREE.Color(accentHex).getHex()
        : 0x00ff9d
      : 0xff3358;

    const flashLight = new THREE.PointLight(isSold ? 0xffdf6b : 0xff2f5b, 0, 14, 1.5);
    flashLight.position.set(strikeWorld.x, strikeWorld.y + 0.65, strikeWorld.z + 1.4);
    scene.add(flashLight);

    // Realistic PBR materials with procedural wood albedo + bump grain
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { map: woodMap, bumpMap: woodBump } = createWoodTextures(!isSold);
    woodMap.anisotropy = maxAniso;
    woodBump.anisotropy = maxAniso;
    const shadowTex = createContactShadowTexture();

    const woodMat = new THREE.MeshPhysicalMaterial({
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.035,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: isSold ? 0.55 : 0.25,
      clearcoatRoughness: 0.28,
    });
    const splinterMat = new THREE.MeshStandardMaterial({
      color: isSold ? 0x99653a : 0xc08a5d,
      roughness: 0.88,
      metalness: 0.02,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: isSold ? 0xffcf54 : 0xa38e7b,
      metalness: 0.96,
      roughness: isSold ? 0.16 : 0.38,
      clearcoat: isSold ? 0.85 : 0.15,
      clearcoatRoughness: 0.18,
    });

    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [woodMat, splinterMat, brassMat];

    // Contact shadow projected directly onto the player card surface under the hammer head
    const contactShadowGeo = new THREE.PlaneGeometry(2.6, 1.15);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    geometriesToDispose.push(contactShadowGeo);
    materialsToDispose.push(contactShadowMat);
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.position.set(strikeWorld.x, strikeWorld.y - 0.08, strikeWorld.z - 0.05);
    scene.add(contactShadow);

    // Gavel scale tuned slightly larger on desktop so it feels imposing beating the full card
    const gavelScale = isMobileViewport ? 0.88 : 1.18;

    // === COMPOSITE 3D GAVEL (pivoted at grip; bottom brass strike cap lands RIGHT AT strikeWorld!) ===
    const gavelPivot = new THREE.Group();
    const headDrop = 0.85 * gavelScale;
    gavelPivot.scale.setScalar(gavelScale);
    gavelPivot.position.set(strikeWorld.x + 1.55 * gavelScale, strikeWorld.y + headDrop, strikeWorld.z + 0.05);
    // Negative rotation.z raises the left-mounted hammer head HIGH ABOVE the card to strike downward
    gavelPivot.rotation.set(0.08, -0.22, -0.62);
    scene.add(gavelPivot);

    const createHeadAssembly = () => {
      const head = new THREE.Group();
      const barrelProfile = [
        new THREE.Vector2(0.0, -0.82),
        new THREE.Vector2(0.42, -0.82),
        new THREE.Vector2(0.49, -0.66),
        new THREE.Vector2(0.4, -0.35),
        new THREE.Vector2(0.37, 0.0),
        new THREE.Vector2(0.4, 0.35),
        new THREE.Vector2(0.49, 0.66),
        new THREE.Vector2(0.42, 0.82),
        new THREE.Vector2(0.0, 0.82),
      ];
      const barrelGeo = new THREE.LatheGeometry(barrelProfile, 34);
      barrelGeo.rotateZ(Math.PI / 2);
      geometriesToDispose.push(barrelGeo);
      head.add(new THREE.Mesh(barrelGeo, woodMat));

      const sleeveGeo = new THREE.CylinderGeometry(0.415, 0.415, 0.36, 32);
      sleeveGeo.rotateZ(Math.PI / 2);
      geometriesToDispose.push(sleeveGeo);
      head.add(new THREE.Mesh(sleeveGeo, brassMat));

      const bandGeo = new THREE.TorusGeometry(0.465, 0.044, 14, 34);
      bandGeo.rotateY(Math.PI / 2);
      geometriesToDispose.push(bandGeo);

      const capGeo = new THREE.CylinderGeometry(0.41, 0.425, 0.08, 32);
      capGeo.rotateZ(Math.PI / 2);
      geometriesToDispose.push(capGeo);

      for (const s of [-1, 1]) {
        const band = new THREE.Mesh(bandGeo, brassMat);
        band.position.x = s * 0.66;
        head.add(band);

        const cap = new THREE.Mesh(capGeo, brassMat);
        cap.position.x = s * 0.81;
        head.add(cap);
      }

      return head;
    };

    const createHandleAssembly = () => {
      const handle = new THREE.Group();
      const shaftProfile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.15, 0.0),
        new THREE.Vector2(0.165, 0.25),
        new THREE.Vector2(0.12, 0.9),
        new THREE.Vector2(0.11, 1.55),
        new THREE.Vector2(0.14, 2.05),
        new THREE.Vector2(0.125, 2.2),
        new THREE.Vector2(0.0, 2.2),
      ];
      const shaftGeo = new THREE.LatheGeometry(shaftProfile, 26);
      shaftGeo.rotateZ(-Math.PI / 2);
      geometriesToDispose.push(shaftGeo);
      handle.add(new THREE.Mesh(shaftGeo, woodMat));

      const pommelGeo = new THREE.SphereGeometry(0.15, 20, 16);
      geometriesToDispose.push(pommelGeo);
      const pommel = new THREE.Mesh(pommelGeo, brassMat);
      pommel.position.x = 0.04;
      handle.add(pommel);

      const ferruleGeo = new THREE.TorusGeometry(0.14, 0.026, 12, 26);
      ferruleGeo.rotateY(Math.PI / 2);
      geometriesToDispose.push(ferruleGeo);
      const ferrule = new THREE.Mesh(ferruleGeo, brassMat);
      ferrule.position.x = 0.28;
      handle.add(ferrule);

      return handle;
    };

    const headWhole = createHeadAssembly();
    headWhole.rotation.z = Math.PI / 2;
    headWhole.position.set(-1.55, 0, 0);
    gavelPivot.add(headWhole);

    const handleWhole = createHandleAssembly();
    handleWhole.rotation.y = Math.PI;
    handleWhole.position.set(0.55, 0, 0);
    gavelPivot.add(handleWhole);

    // === BROKEN HAMMER HALVES (for UNSOLD shatter on contact with the card) ===
    const stubGeo = new THREE.ConeGeometry(0.13, 0.44, 6);
    geometriesToDispose.push(stubGeo);

    const brokenHead = createHeadAssembly();
    brokenHead.scale.setScalar(gavelScale);
    brokenHead.visible = false;
    const headStub = new THREE.Mesh(stubGeo, splinterMat);
    headStub.position.y = -0.35;
    headStub.rotation.z = Math.PI;
    brokenHead.add(headStub);
    scene.add(brokenHead);

    const brokenHandle = createHandleAssembly();
    brokenHandle.scale.setScalar(gavelScale);
    brokenHandle.visible = false;
    const handleStub = new THREE.Mesh(stubGeo, splinterMat);
    handleStub.rotation.z = Math.PI / 2;
    handleStub.position.x = 2.3;
    brokenHandle.add(handleStub);
    scene.add(brokenHandle);

    const headVel = new THREE.Vector3(-1.8, 3.1, 1.35);
    const headSpin = new THREE.Vector3(2.9, 2.2, 5.4);
    const handleVel = new THREE.Vector3(2.1, 2.35, 0.6);
    const handleSpin = new THREE.Vector3(-1.8, 1.6, -4.8);

    // === IMPACT SHOCKWAVE RINGS ON THE CARD PLANE ===
    const ringGeo = new THREE.RingGeometry(0.45, 0.68, 48);
    geometriesToDispose.push(ringGeo);
    const ringMat = new THREE.MeshBasicMaterial({
      color: impactColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring2Mat = ringMat.clone();
    materialsToDispose.push(ringMat, ring2Mat);

    const shockRing = new THREE.Mesh(ringGeo, ringMat);
    shockRing.position.set(strikeWorld.x, strikeWorld.y, strikeWorld.z + 0.08);
    scene.add(shockRing);

    const shockRing2 = new THREE.Mesh(ringGeo, ring2Mat);
    shockRing2.position.set(strikeWorld.x, strikeWorld.y, strikeWorld.z + 0.1);
    scene.add(shockRing2);

    // === 3D LIGHTNING BOLTS STRIKING DIRECTLY INTO THE CARD ===
    const boltSet = buildBoltGroup(
      isSold ? impactColor : 0xff2957,
      isSold ? 0xfff8cf : 0xf5d0fe,
      isSold ? 5 : 6,
      strikeWorld,
      isSold ? 3.8 : 4.5
    );
    boltSet.group.visible = false;
    scene.add(boltSet.group);
    for (const d of boltSet.disposables) {
      geometriesToDispose.push(d.geo);
      materialsToDispose.push(d.mat);
    }

    // === GOLDEN SPARKS / WOOD SPLINTERS RICOCHETING OFF THE CARD ===
    const sparkCount = isSold ? 38 : 30;
    const sparkGeo = isSold
      ? new THREE.OctahedronGeometry(0.055, 0)
      : new THREE.BoxGeometry(0.24, 0.055, 0.045);
    geometriesToDispose.push(sparkGeo);
    const sparkMat = isSold
      ? new THREE.MeshBasicMaterial({
          color: 0xffdf73,
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      : splinterMat;
    if (isSold) materialsToDispose.push(sparkMat);

    const sparks: {
      mesh: THREE.Mesh;
      vel: THREE.Vector3;
      rotVel: THREE.Vector3;
      active: boolean;
    }[] = [];

    for (let i = 0; i < sparkCount; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.visible = false;
      scene.add(m);
      const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = isSold ? 2.2 + Math.random() * 4.2 : 1.7 + Math.random() * 3.8;
      sparks.push({
        mesh: m,
        vel: new THREE.Vector3(
          Math.cos(angle) * spd,
          isSold ? 1.8 + Math.random() * 4.0 : 2.2 + Math.random() * 3.6,
          0.6 + Math.random() * 2.2
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        active: false,
      });
    }

    // === SHATTERED 3D GLASS SHARDS FLYING OFF THE CARD ===
    const glassShardGeos = [
      createGlassShardGeometry(0),
      createGlassShardGeometry(1),
      createGlassShardGeometry(2),
    ];
    geometriesToDispose.push(...glassShardGeos);

    const glassShardMat = new THREE.MeshPhysicalMaterial({
      color: isSold ? 0xeaf8ff : 0xffeef2,
      emissive: isSold ? 0x164e63 : 0x4c0519,
      emissiveIntensity: 0.24,
      metalness: 0.14,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 2.35,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    const glassAccentShardMat = new THREE.MeshPhysicalMaterial({
      color: isSold ? 0xffffff : 0xfecdd3,
      emissive: impactColor,
      emissiveIntensity: 0.28,
      metalness: 0.18,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      envMapIntensity: 2.5,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    materialsToDispose.push(glassShardMat, glassAccentShardMat);

    const glassShardCount = 38;
    const glassShards: {
      mesh: THREE.Mesh;
      vel: THREE.Vector3;
      rotVel: THREE.Vector3;
      baseScale: number;
      active: boolean;
    }[] = [];

    for (let i = 0; i < glassShardCount; i++) {
      const m = new THREE.Mesh(
        glassShardGeos[i % glassShardGeos.length],
        i % 2 === 0 ? glassShardMat : glassAccentShardMat
      );
      m.visible = false;
      scene.add(m);
      const baseScale = (0.7 + Math.random() * 1.15) * (isMobileViewport ? 0.86 : 1.05);
      glassShards.push({
        mesh: m,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        baseScale,
        active: false,
      });
    }

    const triggerGlassBurst = (origin: THREE.Vector3, count: number, power = 1) => {
      const n = Math.min(count, glassShards.length);
      for (let i = 0; i < n; i++) {
        const g = glassShards[i];
        const angle = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const radialSpd = (1.9 + Math.random() * 4.4) * power;
        g.mesh.visible = true;
        g.mesh.position.set(
          origin.x + (Math.random() - 0.5) * 0.55,
          origin.y + (Math.random() - 0.5) * 0.35,
          origin.z + 0.08 + Math.random() * 0.14
        );
        g.mesh.rotation.set(
          Math.random() * Math.PI * 2,
          Math.random() * Math.PI * 2,
          Math.random() * Math.PI * 2
        );
        g.mesh.scale.setScalar(g.baseScale);
        g.vel.set(
          Math.cos(angle) * radialSpd,
          Math.sin(angle) * radialSpd * 0.65 + (1.4 + Math.random() * 2.8) * power,
          (1.4 + Math.random() * 2.6) * power
        );
        g.rotVel.set(
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18
        );
        g.active = true;
      }
    };

    const triggerBurst = (origin: THREE.Vector3, power = 1, glassCount = 38) => {
      for (const s of sparks) {
        s.mesh.visible = true;
        s.mesh.position.copy(origin);
        s.mesh.scale.setScalar((isSold ? 0.72 : 0.8) + Math.random() * 0.85);
        s.active = true;
        s.vel.y = Math.abs(s.vel.y) * power * 0.82;
      }
      triggerGlassBurst(origin, glassCount, power);
    };

    const durationSec = isSold ? 3.85 : 4.25;
    let startTs = performance.now();
    let prevTs = startTs;
    let impact1Done = false;
    let impact2Done = false;
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = (nowTs: number) => {
      if (disposed) return;
      const t = (nowTs - startTs) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, (nowTs - prevTs) / 1000));
      prevTs = nowTs;

      if (t >= durationSec) {
        setFlashState((prev) => ({ ...prev, opacity: 0 }));
        setVisible(false);
        return;
      }

      let flashVal = 0;
      let shakeAmp = 0;
      let showBolt = false;
      let boltProgress = 1;

      if (isSold) {
        // Two heavy deliberate downward strikes directly onto the player card!
        if (t < 0.56) {
          const p = t / 0.56;
          gavelPivot.rotation.z =
            p < 0.58
              ? THREE.MathUtils.lerp(-0.62, -1.38, Math.sin((p / 0.58) * (Math.PI / 2)))
              : THREE.MathUtils.lerp(-1.38, 0.0, Math.pow((p - 0.58) / 0.42, 2.25));
          if (t >= 0.43) {
            showBolt = true;
            boltProgress = THREE.MathUtils.clamp(((t - 0.43) / 0.13) * 0.84, 0.08, 0.84);
            flashVal = boltProgress * 0.28;
          }
        } else if (t < 1.34) {
          if (!impact1Done) {
            impact1Done = true;
            playLightningCrackSound('SOLD');
            onImpactRef.current?.({ hit: 1, mode: 'SOLD' });
            _tmpVec.set(strikeWorld.x, strikeWorld.y + 0.04, strikeWorld.z + 0.1);
            triggerBurst(_tmpVec, 0.85, 14);
          }
          const p = (t - 0.56) / 0.78;
          if (p < 0.54) {
            gavelPivot.rotation.z = THREE.MathUtils.lerp(
              0.0,
              -1.08,
              Math.sin((p / 0.54) * (Math.PI / 2))
            );
          } else {
            gavelPivot.rotation.z = THREE.MathUtils.lerp(
              -1.08,
              0.0,
              Math.pow((p - 0.54) / 0.46, 2.35)
            );
          }
          const dt1 = t - 0.56;
          if (dt1 < 0.46) {
            showBolt = dt1 < 0.16 || (dt1 > 0.22 && dt1 < 0.32) || (dt1 > 0.37 && dt1 < 0.44);
            boltProgress = 1;
            flashVal = showBolt ? Math.max(0.18, 1 - dt1 / 0.46) : Math.max(0, 0.32 - dt1 * 0.7);
            shakeAmp = Math.max(0, 1 - dt1 / 0.32) * 0.11;
          } else if (t >= 1.2) {
            showBolt = true;
            boltProgress = THREE.MathUtils.clamp(((t - 1.2) / 0.14) * 0.84, 0.08, 0.84);
            flashVal = boltProgress * 0.34;
          }
        } else {
          if (!impact2Done) {
            impact2Done = true;
            playLightningCrackSound('SOLD');
            onImpactRef.current?.({ hit: 2, mode: 'SOLD' });
            _tmpVec.set(strikeWorld.x, strikeWorld.y + 0.04, strikeWorld.z + 0.12);
            triggerBurst(_tmpVec, 1.18, glassShardCount);
          }
          const dt2 = t - 1.34;
          gavelPivot.rotation.z =
            dt2 < 0.56 ? -Math.abs(Math.sin(dt2 * 16)) * Math.exp(-dt2 * 5.8) * 0.18 : 0.0;
          if (dt2 < 0.68) {
            showBolt =
              dt2 < 0.18 ||
              (dt2 > 0.25 && dt2 < 0.38) ||
              (dt2 > 0.46 && dt2 < 0.58);
            boltProgress = 1;
            flashVal = showBolt ? Math.max(0.16, 1 - dt2 / 0.68) : Math.max(0, 0.28 - dt2 * 0.45);
            shakeAmp = Math.max(0, 1 - dt2 / 0.45) * 0.14;
          }
        }

        // Contact shadow tightens & darkens right as the gavel kisses the card!
        const heightNorm = THREE.MathUtils.clamp(Math.abs(gavelPivot.rotation.z) / 1.38, 0, 1);
        contactShadowMat.opacity = 0.72 * (1 - heightNorm * 0.68);
        contactShadow.scale.setScalar(0.85 + (1 - heightNorm) * 0.35);

        if (impact1Done) {
          const r1 = Math.min(1, (t - 0.56) / 1.15);
          shockRing.scale.setScalar(1 + r1 * 3.2);
          ringMat.opacity = Math.max(0, (1 - r1) * 0.85);
        }
        if (impact2Done) {
          const r2 = Math.min(1, (t - 1.34) / 1.35);
          shockRing2.scale.setScalar(1 + r2 * 4.1);
          ring2Mat.opacity = Math.max(0, (1 - r2) * 0.92);
        }
      } else {
        // UNSOLD: High overhead wind-up -> SMASH DOWNWARD INTO CARD -> HAMMER + GLASS SHATTER IN SLOW-MO!
        if (t < 0.64) {
          const p = t / 0.64;
          gavelPivot.rotation.z =
            p < 0.6
              ? THREE.MathUtils.lerp(-0.48, -1.52, Math.sin((p / 0.6) * (Math.PI / 2)))
              : THREE.MathUtils.lerp(-1.52, 0.02, Math.pow((p - 0.6) / 0.4, 2.35));
          const heightNorm = THREE.MathUtils.clamp(Math.abs(gavelPivot.rotation.z) / 1.52, 0, 1);
          contactShadowMat.opacity = 0.78 * (1 - heightNorm * 0.72);
          if (t >= 0.49) {
            showBolt = true;
            boltProgress = THREE.MathUtils.clamp(((t - 0.49) / 0.15) * 0.84, 0.08, 0.84);
            flashVal = boltProgress * 0.35;
          }
        } else {
          if (!impact1Done) {
            impact1Done = true;
            playLightningCrackSound('UNSOLD');
            onImpactRef.current?.({ hit: 'BREAK', mode: 'UNSOLD' });
            gavelPivot.updateMatrixWorld(true);
            headWhole.getWorldPosition(_headWorldPos);
            headWhole.getWorldQuaternion(_headWorldQuat);
            handleWhole.getWorldPosition(_handleWorldPos);
            handleWhole.getWorldQuaternion(_handleWorldQuat);

            gavelPivot.visible = false;
            contactShadowMat.opacity = 0.25;

            brokenHead.visible = true;
            brokenHead.position.copy(_headWorldPos);
            brokenHead.quaternion.copy(_headWorldQuat);

            brokenHandle.visible = true;
            brokenHandle.position.copy(_handleWorldPos);
            brokenHandle.quaternion.copy(_handleWorldQuat);

            _tmpVec.set(strikeWorld.x, strikeWorld.y + 0.08, strikeWorld.z + 0.12);
            triggerBurst(_tmpVec, 1.2, glassShardCount);
          }

          const dtB = t - 0.64;
          const timeScale = dtB < 0.68 ? 0.52 : dtB < 1.25 ? 0.78 : 0.92;
          const sdt = dt * timeScale;

          headVel.y -= 6.4 * sdt;
          brokenHead.position.addScaledVector(headVel, sdt);
          brokenHead.rotation.x += headSpin.x * sdt;
          brokenHead.rotation.y += headSpin.y * sdt;
          brokenHead.rotation.z += headSpin.z * sdt;
          if (brokenHead.position.y < strikeWorld.y - 1.55) {
            brokenHead.position.y = strikeWorld.y - 1.55;
            headVel.y *= -0.4;
            headVel.x *= 0.72;
            headSpin.multiplyScalar(0.72);
          }

          handleVel.y -= 6.0 * sdt;
          brokenHandle.position.addScaledVector(handleVel, sdt);
          brokenHandle.rotation.x += handleSpin.x * sdt;
          brokenHandle.rotation.y += handleSpin.y * sdt;
          brokenHandle.rotation.z += handleSpin.z * sdt;
          if (brokenHandle.position.y < strikeWorld.y - 1.7) {
            brokenHandle.position.y = strikeWorld.y - 1.7;
            handleVel.y *= -0.36;
            handleVel.x *= 0.68;
            handleSpin.multiplyScalar(0.68);
          }

          if (dtB < 1.4) {
            showBolt =
              dtB < 0.22 ||
              (dtB > 0.32 && dtB < 0.52) ||
              (dtB > 0.66 && dtB < 0.86) ||
              (dtB > 1.02 && dtB < 1.22);
            boltProgress = 1;
            flashVal = showBolt ? Math.max(0.2, 1 - dtB / 1.4) : Math.max(0, 0.3 - dtB * 0.25);
            shakeAmp = Math.max(0, 1 - dtB / 0.82) * 0.2;
          }

          const r1 = Math.min(1, dtB / 1.4);
          shockRing.scale.setScalar(1 + r1 * 4.0);
          ringMat.opacity = Math.max(0, (1 - r1) * 0.92);
        }
      }

      boltSet.group.visible = showBolt;
      if (showBolt) {
        boltSet.updateStrikeProgress(boltProgress);
        boltSet.group.rotation.y = (Math.random() - 0.5) * 0.05;
      }
      flashLight.intensity = flashVal * (isSold ? 20 : 26);
      setFlashState({ opacity: flashVal * (isSold ? 0.32 : 0.4), xPct, yPct });

      const sparkTimeScale = !isSold && t >= 0.64 && t < 1.35 ? 0.55 : 0.82;
      const pDt = dt * sparkTimeScale;
      for (const s of sparks) {
        if (!s.active) continue;
        s.vel.y -= (isSold ? 5.9 : 6.5) * pDt;
        s.mesh.position.addScaledVector(s.vel, pDt);
        s.mesh.rotation.x += s.rotVel.x * pDt * 0.55;
        s.mesh.rotation.y += s.rotVel.y * pDt * 0.55;
        s.mesh.rotation.z += s.rotVel.z * pDt * 0.55;
        if (s.mesh.position.y < strikeWorld.y - 1.8) {
          s.mesh.position.y = strikeWorld.y - 1.8;
          s.vel.y *= -0.35;
          s.vel.x *= 0.72;
          s.vel.z *= 0.72;
        }
        if (isSold) {
          s.mesh.scale.multiplyScalar(Math.max(0.96, 1 - pDt * 0.65));
        }
      }

      for (const g of glassShards) {
        if (!g.active) continue;
        g.vel.y -= 7.4 * pDt;
        g.mesh.position.addScaledVector(g.vel, pDt);
        g.mesh.rotation.x += g.rotVel.x * pDt * 0.68;
        g.mesh.rotation.y += g.rotVel.y * pDt * 0.68;
        g.mesh.rotation.z += g.rotVel.z * pDt * 0.68;
        if (g.mesh.position.y < strikeWorld.y - 2.1) {
          g.mesh.position.y = strikeWorld.y - 2.1;
          g.vel.y *= -0.38;
          g.vel.x *= 0.74;
          g.vel.z *= 0.74;
          g.rotVel.multiplyScalar(0.75);
        }
      }

      camera.position.set(
        baseCamPos.x + (Math.random() - 0.5) * shakeAmp,
        baseCamPos.y + (Math.random() - 0.5) * shakeAmp,
        baseCamPos.z
      );
      camera.lookAt(lookTarget);

      if (t > durationSec - 0.75) {
        container.style.opacity = String(Math.max(0, (durationSec - t) / 0.75));
      } else {
        container.style.opacity = '1';
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(() => tick(performance.now()));
      else frameId = requestAnimationFrame(tick);
    };

    const handleResize = () => {
      if (disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    renderer.render(scene, camera);
    if (isSoftwareGl) afterDraw(() => tick(performance.now()));
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      for (const g of geometriesToDispose) g.dispose();
      for (const m of materialsToDispose) m.dispose();
      woodMap.dispose();
      woodBump.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mode, saleKey, accentHex]);

  if (!visible) return null;

  const isSold = mode === 'SOLD';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
      aria-hidden="true"
    >
      {/* Flash centered directly on the player card strike zone */}
      <div
        className="absolute inset-0 transition-opacity duration-75"
        style={{
          opacity: flashState.opacity,
          background: isSold
            ? `radial-gradient(circle at ${flashState.xPct}% ${flashState.yPct}%, rgba(255,224,115,0.48) 0%, rgba(0,255,157,0.22) 38%, rgba(0,0,0,0) 74%)`
            : `radial-gradient(circle at ${flashState.xPct}% ${flashState.yPct}%, rgba(255,58,92,0.58) 0%, rgba(168,85,247,0.28) 42%, rgba(0,0,0,0) 78%)`,
        }}
      />
      <div ref={mountRef} className="h-full w-full" />
    </div>
  );
};
