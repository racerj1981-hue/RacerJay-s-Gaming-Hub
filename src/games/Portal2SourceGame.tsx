import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CheckCircle2,
  Code2,
  Compass,
  FolderOpen,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { GameLevelProgress } from '../types';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import {
  Block3D,
  Portal3D,
  SOURCE_CHAMBERS,
  SOURCE_VMF_ARCHIVE,
  SourceChamberDef,
  SourceChamberState,
  createSourceChamberState,
  fireSourcePortal,
  getCameraEye,
  parseVmfBlueprint,
  stepSourcePhysics,
  toggleSourceCubeCarry,
} from '../utils/portal2SourceEngine';
import { soundFx } from '../utils/sound';

interface Portal2SourceGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
  levelProgress?: GameLevelProgress;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
}

const P2_SOURCE_CONTROLS = [
  { key: 'WASD', label: 'Move' },
  { key: 'Mouse / Arrows', label: 'Look Around' },
  { key: 'Click / Q / 1', label: 'Blue Portal' },
  { key: 'Right Click / E / 2', label: 'Orange Portal' },
  { key: 'F', label: 'Carry Cube' },
  { key: 'Tab', label: '.vmf Archive' },
];

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl =
      (c.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (c.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|software|mesa offscreen/i.test(rendererStr);
  } catch {
    return true;
  }
}

function createApertureTileTexture(kind: 'portalable' | 'metal' | 'hazard'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'portalable') {
    ctx.fillStyle = '#e7edf4';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle matte tile sheen
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(195,208,224,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Recessed Aperture panel seams (2x2 tiles)
    ctx.strokeStyle = '#9aa8b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();

    // Subtle inner highlight bevel
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.strokeRect(134, 6, 116, 116);
    ctx.strokeRect(6, 134, 116, 116);
    ctx.strokeRect(134, 134, 116, 116);

    // Corner mounting dimples
    ctx.fillStyle = '#7e8da0';
    for (const [x, y] of [
      [14, 14],
      [114, 14],
      [14, 114],
      [114, 114],
      [142, 14],
      [242, 14],
      [142, 114],
      [242, 114],
      [14, 142],
      [114, 142],
      [14, 242],
      [114, 242],
      [142, 142],
      [242, 142],
      [142, 242],
      [242, 242],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'metal') {
    ctx.fillStyle = '#252a34';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle brushed steel horizontal lines
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < 256; y += 6) {
      ctx.fillRect(0, y, 256, 2);
    }

    // Dark industrial panel frames
    ctx.strokeStyle = '#13161d';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();

    // Fine metallic inner highlight
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.strokeRect(136, 8, 112, 112);
    ctx.strokeRect(8, 136, 112, 112);
    ctx.strokeRect(136, 136, 112, 112);

    // Subtle Aperture dark-panel corner rivets
    ctx.fillStyle = '#475569';
    for (const [x, y] of [
      [16, 16],
      [112, 16],
      [144, 16],
      [240, 16],
      [16, 240],
      [240, 240],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Toxic industrial goo
    ctx.fillStyle = '#1a3310';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 24; i++) {
      const rx = (i * 53) % 256;
      const ry = (i * 89) % 256;
      const rad = 18 + (i % 4) * 10;
      const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
      g.addColorStop(0, 'rgba(132, 204, 22, 0.55)');
      g.addColorStop(1, 'rgba(26, 51, 16, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createPortalGunViewmodel(): {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  tipLight: THREE.PointLight;
} {
  const group = new THREE.Group();

  const whiteShellMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.24,
    metalness: 0.14,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.42,
    metalness: 0.78,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.1,
  });

  // Main rear white housing
  const rearHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.095, 0.34, 18), whiteShellMat);
  rearHousing.rotation.x = Math.PI / 2;
  rearHousing.position.set(0, -0.01, -0.08);
  group.add(rearHousing);

  // Sculpted upper hood dome
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.086, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), whiteShellMat);
  hood.scale.set(1.02, 0.92, 1.55);
  hood.position.set(0, 0.025, -0.02);
  group.add(hood);

  // Dark recessed barrel chassis
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.32, 16), darkMetalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, -0.015, -0.32);
  group.add(barrel);

  // Glowing plasma energy chamber visible in top cutout
  const coreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.19, 18), coreMat);
  coreTube.rotation.x = Math.PI / 2;
  coreTube.position.set(0, 0.052, -0.25);
  group.add(coreTube);

  // Aperture glowing plasma ring collar
  const plasmaCollar = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 10, 24), coreMat);
  plasmaCollar.position.set(0, -0.008, -0.39);
  group.add(plasmaCollar);

  // Aperture stripe accent band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.008, 10, 24), darkMetalMat);
  band.position.set(0, -0.01, -0.17);
  group.add(band);

  // 3 articulated front claw prongs
  const clawAngles = [Math.PI * 0.5, Math.PI * 1.18, Math.PI * 1.82];
  for (const ang of clawAngles) {
    const clawPivot = new THREE.Group();
    clawPivot.position.set(Math.cos(ang) * 0.062, Math.sin(ang) * 0.062 - 0.015, -0.44);
    clawPivot.rotation.z = ang;

    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.11), darkMetalMat);
    strut.position.set(0.018, 0, -0.045);
    strut.rotation.y = 0.25;
    clawPivot.add(strut);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.07), whiteShellMat);
    tip.position.set(0.026, 0, -0.11);
    tip.rotation.y = -0.35;
    clawPivot.add(tip);

    group.add(clawPivot);
  }

  const tipLight = new THREE.PointLight(0x38bdf8, 0.8, 2.2);
  tipLight.position.set(0, 0.03, -0.42);
  group.add(tipLight);

  group.position.set(0.28, -0.24, -0.42);
  group.rotation.set(0.04, 0.12, 0);
  return { group, coreMat, tipLight };
}

function createCompanionCubeMesh(size: number): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    roughness: 0.34,
    metalness: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.72,
  });
  const heartMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.2,
  });

  const core = new THREE.Mesh(new THREE.BoxGeometry(size * 0.88, size * 0.88, size * 0.88), trimMat);
  group.add(core);

  // 8 alloy corner bumpers
  const off = size * 0.36;
  const bSize = size * 0.32;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(bSize, bSize, bSize), baseMat);
        bumper.position.set(sx * off, sy * off, sz * off);
        group.add(bumper);
      }
    }
  }

  // Glowing pink Aperture emblem discs on all 6 faces
  const discGeo = new THREE.CylinderGeometry(size * 0.18, size * 0.18, 0.03, 18);
  const faceOffsets: Array<[number, number, number, number, number, number]> = [
    [0, size * 0.45, 0, 0, 0, 0],
    [0, -size * 0.45, 0, 0, 0, 0],
    [size * 0.45, 0, 0, 0, 0, Math.PI / 2],
    [-size * 0.45, 0, 0, 0, 0, Math.PI / 2],
    [0, 0, size * 0.45, Math.PI / 2, 0, 0],
    [0, 0, -size * 0.45, Math.PI / 2, 0, 0],
  ];
  for (const [x, y, z, rx, ry, rz] of faceOffsets) {
    const disc = new THREE.Mesh(discGeo, heartMat);
    disc.position.set(x, y, z);
    disc.rotation.set(rx, ry, rz);
    group.add(disc);
  }

  return group;
}

function createPortalMesh(color: 'blue' | 'orange'): THREE.Group {
  const group = new THREE.Group();
  const hex = color === 'blue' ? 0x0ea5e9 : 0xf97316;
  const bright = color === 'blue' ? 0x7dd3fc : 0xfdba74;

  // Inner dark dimensional vortex
  const innerMat = new THREE.MeshBasicMaterial({
    color: color === 'blue' ? 0x07263d : 0x3b1706,
    side: THREE.DoubleSide,
  });
  const innerDisc = new THREE.Mesh(new THREE.CircleGeometry(0.76, 32), innerMat);
  innerDisc.scale.set(0.74, 1.24, 1);
  group.add(innerDisc);

  // Swirling mid energy ring
  const midMat = new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const midRing = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.84, 36), midMat);
  midRing.scale.set(0.74, 1.24, 1);
  midRing.position.z = 0.01;
  group.add(midRing);

  // Outer incandescent plasma halo
  const haloMat = new THREE.MeshBasicMaterial({
    color: bright,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const haloRing = new THREE.Mesh(new THREE.RingGeometry(0.81, 0.92, 36), haloMat);
  haloRing.scale.set(0.74, 1.24, 1);
  haloRing.position.z = 0.02;
  group.add(haloRing);

  const glow = new THREE.PointLight(hex, 2.2, 6.5);
  glow.position.z = 0.55;
  group.add(glow);

  group.visible = false;
  return group;
}

function alignPortalMesh(mesh: THREE.Group, portal: Portal3D | null) {
  if (!portal) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.set(
    portal.pos.x + portal.normal.x * 0.04,
    portal.pos.y + portal.normal.y * 0.04,
    portal.pos.z + portal.normal.z * 0.04
  );

  const m = new THREE.Matrix4();
  const xAxis = new THREE.Vector3(portal.right.x, portal.right.y, portal.right.z).normalize();
  const yAxis = new THREE.Vector3(portal.up.x, portal.up.y, portal.up.z).normalize();
  const zAxis = new THREE.Vector3(portal.normal.x, portal.normal.y, portal.normal.z).normalize();
  m.makeBasis(xAxis, yAxis, zAxis);
  mesh.quaternion.setFromRotationMatrix(m);
}

export const Portal2SourceGame: React.FC<Portal2SourceGameProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  isPausedExternally = false,
  soundEnabled = true,
  isFullscreen = false,
  levelProgress,
  onLevelProgress,
}) => {
  const initialIndex = Math.max(
    0,
    Math.min(SOURCE_CHAMBERS.length - 1, (levelProgress?.currentLevel ?? 1) - 1)
  );
  const [chamberIndex, setChamberIndex] = useState<number>(initialIndex);
  const [activeChamber, setActiveChamber] = useState<SourceChamberDef>(SOURCE_CHAMBERS[initialIndex]);
  const [clearedSet, setClearedSet] = useState<Set<number>>(() => {
    const s = new Set<number>();
    for (const n of levelProgress?.completedLevels ?? []) {
      if (n >= 1 && n <= SOURCE_CHAMBERS.length) s.add(n - 1);
    }
    return s;
  });

  const [loadProgress, setLoadProgress] = useState<number>(12);
  const [loadStatus, setLoadStatus] = useState<string>('Initializing Three.js Source Engine…');
  const [isSceneReady, setIsSceneReady] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const [isPointerLocked, setIsPointerLocked] = useState<boolean>(false);
  const [showVmfDrawer, setShowVmfDrawer] = useState<boolean>(false);
  const [vmfTab, setVmfTab] = useState<'archive' | 'editor'>('archive');
  const [customVmfText, setCustomVmfText] = useState<string>(SOURCE_CHAMBERS[initialIndex].vmfSource);
  const [vmfError, setVmfError] = useState<string>('');
  const [chamberCleared, setChamberCleared] = useState<boolean>(false);
  const [hudSnapshot, setHudSnapshot] = useState({
    bluePlaced: false,
    orangePlaced: false,
    carryingCube: false,
    doorOpen: !SOURCE_CHAMBERS[initialIndex].exitDoor.requiresButton,
    banner: SOURCE_CHAMBERS[initialIndex].hint,
    portalsFired: 0,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SourceChamberState>(createSourceChamberState(activeChamber));
  const keysRef = useRef<Set<string>>(new Set());
  const draggingLookRef = useRef<boolean>(false);
  const lastDragPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const gunRecoilRef = useRef<{ amount: number; color: 'blue' | 'orange' }>({ amount: 0, color: 'blue' });
  const isPausedRef = useRef(isPausedExternally || showVmfDrawer);
  isPausedRef.current = isPausedExternally || showVmfDrawer;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const onScoreChangeRef = useRef(onScoreChange);
  onScoreChangeRef.current = onScoreChange;
  const onRunEndRef = useRef(onRunEnd);
  onRunEndRef.current = onRunEnd;
  const onLevelProgressRef = useRef(onLevelProgress);
  onLevelProgressRef.current = onLevelProgress;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const chamberIndexRef = useRef(chamberIndex);
  chamberIndexRef.current = chamberIndex;

  const playSfx = useCallback(
    (kind: 'blue' | 'orange' | 'fail' | 'teleport' | 'faith' | 'button' | 'fizzle' | 'clear') => {
      if (!soundEnabledRef.current) return;
      if (kind === 'blue') soundFx.tone(540, 0.11, 'sine', 0.14);
      else if (kind === 'orange') soundFx.tone(360, 0.11, 'triangle', 0.14);
      else if (kind === 'fail') soundFx.tone(150, 0.08, 'sawtooth', 0.08);
      else if (kind === 'teleport') {
        soundFx.tone(420, 0.12, 'sine', 0.15);
        soundFx.tone(680, 0.14, 'triangle', 0.12);
      } else if (kind === 'faith') {
        soundFx.tone(260, 0.16, 'triangle', 0.16);
        soundFx.tone(520, 0.14, 'sine', 0.12);
      } else if (kind === 'button') {
        soundFx.tone(660, 0.1, 'sine', 0.13);
      } else if (kind === 'fizzle') soundFx.tone(240, 0.15, 'sawtooth', 0.1);
      else if (kind === 'clear') soundFx.victory();
    },
    []
  );

  const loadChamberDef = useCallback((def: SourceChamberDef, idx: number) => {
    setIsSceneReady(false);
    setLoadProgress(18);
    setLoadStatus(`Compiling ${def.vmfFile} brush geometry…`);
    setChamberIndex(idx);
    setActiveChamber(def);
    setCustomVmfText(def.vmfSource);
    setChamberCleared(false);
    setVmfError('');
    stateRef.current = createSourceChamberState(def);
    setHudSnapshot({
      bluePlaced: false,
      orangePlaced: false,
      carryingCube: false,
      doorOpen: !def.exitDoor.requiresButton,
      banner: def.hint,
      portalsFired: 0,
    });
    if (idx >= 0 && idx < SOURCE_CHAMBERS.length) {
      onLevelProgressRef.current?.({
        currentLevel: idx + 1,
        label: 'Chamber',
      });
    }
  }, []);

  const resetCurrentChamber = useCallback(() => {
    stateRef.current = createSourceChamberState(activeChamber);
    setChamberCleared(false);
    setHudSnapshot({
      bluePlaced: false,
      orangePlaced: false,
      carryingCube: false,
      doorOpen: !activeChamber.exitDoor.requiresButton,
      banner: activeChamber.hint,
      portalsFired: 0,
    });
  }, [activeChamber]);

  // Release pointer lock when paused or opening VMF Archive drawer
  useEffect(() => {
    if ((isPausedExternally || showVmfDrawer) && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [isPausedExternally, showVmfDrawer]);

  // Build & run Three.js 3D Aperture Chamber for activeChamber
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth || 960, 320);
    const height = Math.max(container.clientHeight || 540, 240);

    setLoadProgress(36);
    setLoadStatus('Building PBR Aperture Chamber Lighting…');
    setWebglUnavailable(false);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      setIsSceneReady(true);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'crosshair';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1018);
    scene.fog = new THREE.FogExp2(0x0d121c, 0.022);

    // RoomEnvironment PBR reflections (guarded so older Chromebook GPUs never crash)
    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      envTarget = null;
    }

    const camera = new THREE.PerspectiveCamera(74, width / height, 0.08, 120);
    scene.add(camera);

    // First-person Portal Gun Viewmodel attached to camera
    const { group: gunGroup, coreMat: gunCoreMat, tipLight: gunTipLight } = createPortalGunViewmodel();
    camera.add(gunGroup);

    // Three-point + laboratory overhead lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.35);
    keyLight.position.set(4, 11, 5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 34;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const cyanFill = new THREE.PointLight(0x38bdf8, 1.2, 24);
    cyanFill.position.set(-4.5, 5.2, -2);
    scene.add(cyanFill);

    const warmFill = new THREE.PointLight(0xfb923c, 0.95, 22);
    warmFill.position.set(4.5, 5.2, 2);
    scene.add(warmFill);

    setLoadProgress(64);
    setLoadStatus(`Synthesizing Portalable Panels for ${activeChamber.vmfFile}…`);

    // Procedural Aperture Textures
    const whiteTexBase = createApertureTileTexture('portalable');
    const metalTexBase = createApertureTileTexture('metal');
    const hazardTexBase = createApertureTileTexture('hazard');

    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [];
    const texturesToDispose: THREE.Texture[] = [whiteTexBase, metalTexBase, hazardTexBase];

    // Build all .vmf solid blocks with properly tiled UV scales
    const buildBlockMesh = (b: Block3D) => {
      const sx = Math.max(0.05, b.max.x - b.min.x);
      const sy = Math.max(0.05, b.max.y - b.min.y);
      const sz = Math.max(0.05, b.max.z - b.min.z);
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      geometriesToDispose.push(geo);

      let mat: THREE.Material;
      if (b.kind === 'glass') {
        mat = new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.28,
          roughness: 0.08,
          metalness: 0.1,
        });
      } else {
        const baseTex =
          b.kind === 'portalable'
            ? whiteTexBase
            : b.kind === 'hazard'
            ? hazardTexBase
            : metalTexBase;
        const cloned = baseTex.clone();
        cloned.needsUpdate = true;
        const span = Math.max(sx, sy, sz);
        cloned.repeat.set(Math.max(1, Math.round(span / 2.4)), Math.max(1, Math.round(Math.max(sy, sz) / 2.4)));
        texturesToDispose.push(cloned);

        mat = new THREE.MeshStandardMaterial({
          map: cloned,
          roughness: b.kind === 'portalable' ? 0.52 : b.kind === 'hazard' ? 0.22 : 0.44,
          metalness: b.kind === 'portalable' ? 0.05 : b.kind === 'hazard' ? 0.1 : 0.62,
          emissive: b.kind === 'hazard' ? new THREE.Color(0x3f6212) : new THREE.Color(0x000000),
          emissiveIntensity: b.kind === 'hazard' ? 0.75 : 0,
        });
      }
      materialsToDispose.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        (b.min.x + b.max.x) * 0.5,
        (b.min.y + b.max.y) * 0.5,
        (b.min.z + b.max.z) * 0.5
      );
      if (!isSoftwareGl && b.kind !== 'glass') {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      scene.add(mesh);

      // Add glowing laboratory strip light fixtures along ceiling
      if (b.id === 'ceiling') {
        const stripGeo = new THREE.BoxGeometry(4.2, 0.08, 0.6);
        const stripMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xe0f2fe,
          emissiveIntensity: 2.2,
        });
        geometriesToDispose.push(stripGeo);
        materialsToDispose.push(stripMat);
        for (const zOff of [-3.6, 2.2]) {
          const strip = new THREE.Mesh(stripGeo, stripMat);
          strip.position.set(0, b.min.y - 0.04, zOff);
          scene.add(strip);
        }
      }
    };

    for (const block of activeChamber.blocks) {
      buildBlockMesh(block);
    }

    // Build Weighted Companion Cubes
    const cubeMeshes: THREE.Group[] = stateRef.current.cubes.map((c) => {
      const mesh = createCompanionCubeMesh(c.size);
      mesh.position.set(c.pos.x, c.pos.y, c.pos.z);
      scene.add(mesh);
      return mesh;
    });

    // Build Heavy Duty Super-Colliding Super Buttons
    const buttonMeshes = stateRef.current.buttons.map((btn) => {
      const grp = new THREE.Group();
      grp.position.set(btn.pos.x, btn.pos.y, btn.pos.z);

      const baseGeo = new THREE.CylinderGeometry(btn.radius * 0.95, btn.radius * 1.12, 0.16, 12);
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.75 });
      const capGeo = new THREE.CylinderGeometry(btn.radius * 0.72, btn.radius * 0.76, 0.14, 18);
      const capMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.9,
        roughness: 0.28,
        metalness: 0.2,
      });
      geometriesToDispose.push(baseGeo, capGeo);
      materialsToDispose.push(baseMat, capMat);

      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.08;
      grp.add(base);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.2;
      grp.add(cap);

      scene.add(grp);
      return { grp, cap, capMat };
    });

    // Build Aerial Faith Plates
    const faithMeshes = stateRef.current.faithPlates.map((fp) => {
      const grp = new THREE.Group();
      grp.position.set(fp.pos.x, fp.pos.y, fp.pos.z);

      const frameGeo = new THREE.BoxGeometry(1.7, 0.16, 1.7);
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 });
      const padGeo = new THREE.BoxGeometry(1.32, 0.08, 1.32);
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.3,
      });
      geometriesToDispose.push(frameGeo, padGeo);
      materialsToDispose.push(frameMat, padMat);

      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.y = 0.08;
      grp.add(frame);

      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.y = 0.18;
      pad.rotation.x = -0.14;
      grp.add(pad);

      scene.add(grp);
      return { grp, pad };
    });

    // Build Material Emancipation Grills (Fizzlers)
    const fizzlerMeshes = stateRef.current.fizzlers.map((fz) => {
      const sx = Math.max(0.08, fz.max.x - fz.min.x);
      const sy = Math.max(0.2, fz.max.y - fz.min.y);
      const sz = Math.max(0.08, fz.max.z - fz.min.z);
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
      });
      geometriesToDispose.push(geo);
      materialsToDispose.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        (fz.min.x + fz.max.x) * 0.5,
        (fz.min.y + fz.max.y) * 0.5,
        (fz.min.z + fz.max.z) * 0.5
      );
      scene.add(mesh);
      return { mesh, mat };
    });

    // Build Aperture Exit Chamber Door
    const exitGroup = new THREE.Group();
    const doorData = stateRef.current.exitDoor;
    exitGroup.position.set(doorData.pos.x, doorData.pos.y, doorData.pos.z);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.82 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.72 });
    const glowRecessMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: doorData.requiresButton ? 0xf59e0b : 0x22c55e,
      emissive: doorData.requiresButton ? 0xf59e0b : 0x22c55e,
      emissiveIntensity: 2.0,
    });
    materialsToDispose.push(frameMat, leafMat, glowRecessMat, beaconMat);

    const pillarGeo = new THREE.BoxGeometry(0.28, doorData.height + 0.3, 0.35);
    const lintelGeo = new THREE.BoxGeometry(doorData.width + 0.56, 0.32, 0.38);
    const leafGeo = new THREE.BoxGeometry(doorData.width * 0.5, doorData.height, 0.14);
    const recessGeo = new THREE.PlaneGeometry(doorData.width, doorData.height);
    const beaconGeo = new THREE.BoxGeometry(1.1, 0.16, 0.14);
    geometriesToDispose.push(pillarGeo, lintelGeo, leafGeo, recessGeo, beaconGeo);

    const leftPillar = new THREE.Mesh(pillarGeo, frameMat);
    leftPillar.position.set(-doorData.width * 0.5 - 0.14, doorData.height * 0.5, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, frameMat);
    rightPillar.position.set(doorData.width * 0.5 + 0.14, doorData.height * 0.5, 0);
    const lintel = new THREE.Mesh(lintelGeo, frameMat);
    lintel.position.set(0, doorData.height + 0.16, 0);
    const recess = new THREE.Mesh(recessGeo, glowRecessMat);
    recess.position.set(0, doorData.height * 0.5, -0.05);
    const leftLeaf = new THREE.Mesh(leafGeo, leafMat);
    leftLeaf.position.set(-doorData.width * 0.25, doorData.height * 0.5, 0.08);
    const rightLeaf = new THREE.Mesh(leafGeo, leafMat);
    rightLeaf.position.set(doorData.width * 0.25, doorData.height * 0.5, 0.08);
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, doorData.height + 0.42, 0.14);

    exitGroup.add(leftPillar, rightPillar, lintel, recess, leftLeaf, rightLeaf, beacon);
    scene.add(exitGroup);

    // Blue & Orange 3D Portals
    const bluePortalMesh = createPortalMesh('blue');
    const orangePortalMesh = createPortalMesh('orange');
    scene.add(bluePortalMesh, orangePortalMesh);

    // Input listeners
    const canvasEl = renderer.domElement;

    const handleFire = (color: 'blue' | 'orange') => {
      if (isPausedRef.current || stateRef.current.completed) return;
      const st = stateRef.current;
      const res = fireSourcePortal(st, color);
      gunRecoilRef.current = { amount: 1.0, color };
      if (res.placed) {
        playSfx(color);
        st.statusBanner =
          color === 'blue' ? 'Blue Portal deployed.' : 'Orange Portal deployed.';
      } else {
        playSfx('fail');
        if (res.reason) st.statusBanner = res.reason;
      }
      setHudSnapshot({
        bluePlaced: Boolean(st.bluePortal),
        orangePlaced: Boolean(st.orangePortal),
        carryingCube: st.cubes.some((c) => c.carried),
        doorOpen: st.exitDoor.openAmount > 0.65,
        banner: st.statusBanner,
        portalsFired: st.portalsFired,
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isPausedRef.current || stateRef.current.completed) return;
      e.preventDefault();
      if (e.button === 0) {
        if (document.pointerLockElement === canvasEl) {
          handleFire('blue');
        } else {
          // Request pointer lock on first click AND fire Blue portal so Chromebook clicks feel instant!
          try {
            const p = canvasEl.requestPointerLock?.() as unknown as Promise<void> | undefined;
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Pointer lock optional
          }
          draggingLookRef.current = true;
          lastDragPosRef.current = { x: e.clientX, y: e.clientY };
          handleFire('blue');
        }
      } else if (e.button === 2) {
        handleFire('orange');
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPausedRef.current || stateRef.current.completed) return;
      const sensitivity = 0.0024;
      if (document.pointerLockElement === canvasEl) {
        stateRef.current.yaw -= e.movementX * sensitivity;
        stateRef.current.pitch = Math.max(
          -1.35,
          Math.min(1.35, stateRef.current.pitch - e.movementY * sensitivity)
        );
      } else if (draggingLookRef.current) {
        const dx = e.clientX - lastDragPosRef.current.x;
        const dy = e.clientY - lastDragPosRef.current.y;
        lastDragPosRef.current = { x: e.clientX, y: e.clientY };
        stateRef.current.yaw -= dx * sensitivity * 1.45;
        stateRef.current.pitch = Math.max(
          -1.35,
          Math.min(1.35, stateRef.current.pitch - dy * sensitivity * 1.45)
        );
      }
    };

    const onPointerUp = () => {
      draggingLookRef.current = false;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onPointerLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === canvasEl);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select')) return;

      if (e.code === 'Tab') {
        e.preventDefault();
        setShowVmfDrawer((v) => !v);
        return;
      }
      if (isPausedRef.current) return;

      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
        keysRef.current.add(e.code);
      } else if ((e.code === 'KeyE' || e.code === 'Digit2') && !e.repeat) {
        e.preventDefault();
        handleFire('orange');
      } else if ((e.code === 'KeyQ' || e.code === 'Digit1') && !e.repeat) {
        e.preventDefault();
        handleFire('blue');
      } else if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        const picked = toggleSourceCubeCarry(stateRef.current);
        playSfx(picked ? 'button' : 'orange');
      } else if (e.code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        resetCurrentChamber();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth || 960, 320);
      const h = Math.max(container.clientHeight || 540, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    // Pre-compile scene & mark ready cleanly after first frame renders
    setLoadProgress(92);
    setLoadStatus(`Entering ${activeChamber.title}…`);

    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    let firstFrameDone = false;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(cb);
        return;
      }
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl && typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) gl.flush();
      const poll = () => {
        if (disposed) return;
        if (sync && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
          timerId = window.setTimeout(poll, 16);
          return;
        }
        if (sync) gl.deleteSync(sync);
        timerId = window.setTimeout(cb, 28);
      };
      timerId = window.setTimeout(poll, 16);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const st = stateRef.current;

      if (!isPausedRef.current) {
        const keys = keysRef.current;
        const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
        const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
        const jump = keys.has('Space');

        // Chromebook trackpad-friendly keyboard camera look via Arrow keys
        const lookYaw = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
        const lookPitch = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
        if (lookYaw !== 0) st.yaw += lookYaw * 2.15 * dt;
        if (lookPitch !== 0) {
          st.pitch = Math.max(-1.35, Math.min(1.35, st.pitch + lookPitch * 1.65 * dt));
        }

        const ev = stepSourcePhysics(st, { forward, strafe, jump }, dt);
        if (ev.teleported) playSfx('teleport');
        if (ev.faithLaunched) playSfx('faith');
        if (ev.buttonChanged) playSfx('button');
        if (ev.fizzled) playSfx('fizzle');
        if (ev.hazardReset) playSfx('fail');

        if (ev.completedNow) {
          playSfx('clear');
          setChamberCleared(true);
          if (document.pointerLockElement) document.exitPointerLock?.();

          const idx = chamberIndexRef.current;
          setClearedSet((prev) => {
            const next = new Set(prev);
            if (idx >= 0 && idx < SOURCE_CHAMBERS.length) next.add(idx);
            const score = Math.max(bestScoreRef.current, next.size * 250 + Math.max(0, 120 - st.portalsFired * 5));
            onScoreChangeRef.current(score);
            onRunEndRef.current(score);
            if (idx >= 0 && idx < SOURCE_CHAMBERS.length) {
              onLevelProgressRef.current?.({
                completedLevel: idx + 1,
                currentLevel: Math.min(SOURCE_CHAMBERS.length, idx + 2),
                unlockedLevel: Math.min(SOURCE_CHAMBERS.length, Math.max(idx + 2, next.size + 1)),
                highestLevel: Math.max(idx + 1, next.size),
                label: 'Chamber',
              });
            }
            return next;
          });
        }
      }

      // Sync Camera transform
      const eye = getCameraEye(st);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = st.yaw;
      camera.rotation.x = st.pitch;

      // Animate Portal Gun viewmodel bob + fire recoil
      const speedXZ = Math.hypot(st.playerVel.x, st.playerVel.z);
      const bob = st.grounded && speedXZ > 0.4 ? Math.sin(now * 0.011) * 0.014 : Math.sin(now * 0.0025) * 0.004;
      gunRecoilRef.current.amount = Math.max(0, gunRecoilRef.current.amount - dt * 5.2);
      const rec = gunRecoilRef.current.amount;
      gunGroup.position.set(0.28, -0.24 + bob - rec * 0.016, -0.42 + rec * 0.065);
      gunGroup.rotation.x = 0.04 + rec * 0.14;

      const activeHex = gunRecoilRef.current.color === 'orange' ? 0xf97316 : 0x38bdf8;
      gunCoreMat.color.setHex(activeHex);
      gunCoreMat.emissive.setHex(activeHex);
      gunCoreMat.emissiveIntensity = 1.8 + rec * 2.5;
      gunTipLight.color.setHex(activeHex);
      gunTipLight.intensity = 0.7 + rec * 2.2;

      // Sync Portals
      alignPortalMesh(bluePortalMesh, st.bluePortal);
      alignPortalMesh(orangePortalMesh, st.orangePortal);
      if (st.bluePortal) bluePortalMesh.children[1].rotation.z = now * 0.0025;
      if (st.orangePortal) orangePortalMesh.children[1].rotation.z = -now * 0.0025;

      // Sync Cubes
      st.cubes.forEach((c, i) => {
        const m = cubeMeshes[i];
        if (!m) return;
        m.position.set(c.pos.x, c.pos.y, c.pos.z);
        if (c.carried) {
          m.rotation.y = st.yaw;
        }
      });

      // Sync Buttons
      st.buttons.forEach((btn, i) => {
        const bm = buttonMeshes[i];
        if (!bm) return;
        const targetY = btn.pressed ? 0.14 : 0.21;
        bm.cap.position.y += (targetY - bm.cap.position.y) * Math.min(1, 14 * dt);
        const col = btn.pressed ? 0x22c55e : 0xef4444;
        bm.capMat.color.setHex(col);
        bm.capMat.emissive.setHex(col);
      });

      // Pulse Faith Plates & Fizzlers
      const pulse = 0.75 + Math.sin(now * 0.005) * 0.25;
      for (const fm of faithMeshes) {
        fm.pad.position.y = 0.18 + (pulse - 0.75) * 0.05;
      }
      for (const fz of fizzlerMeshes) {
        fz.mat.opacity = 0.2 + pulse * 0.14;
      }

      // Animate Exit Door Blast Leaves
      const openOffset = st.exitDoor.openAmount * (st.exitDoor.width * 0.48);
      leftLeaf.position.x = -st.exitDoor.width * 0.25 - openOffset;
      rightLeaf.position.x = st.exitDoor.width * 0.25 + openOffset;
      const doorColor = st.exitDoor.openAmount > 0.5 ? 0x22c55e : 0xf59e0b;
      beaconMat.color.setHex(doorColor);
      beaconMat.emissive.setHex(doorColor);

      renderer.render(scene, camera);

      if (!firstFrameDone) {
        firstFrameDone = true;
        setLoadProgress(100);
        setLoadStatus('Chamber Ready');
        window.setTimeout(() => {
          if (!disposed) setIsSceneReady(true);
        }, 220);
      }

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.14) {
        hudSyncAccum = 0;
        setHudSnapshot({
          bluePlaced: Boolean(st.bluePortal),
          orangePlaced: Boolean(st.orangePortal),
          carryingCube: st.cubes.some((c) => c.carried),
          doorOpen: st.exitDoor.openAmount > 0.65,
          banner: st.statusBanner,
          portalsFired: st.portalsFired,
        });
      }

      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);

      if (document.pointerLockElement === canvasEl) {
        document.exitPointerLock?.();
      }

      envTarget?.dispose();
      for (const g of geometriesToDispose) g.dispose();
      for (const m of materialsToDispose) m.dispose();
      for (const t of texturesToDispose) t.dispose();
      renderer.dispose();
    };
  }, [activeChamber, playSfx, resetCurrentChamber]);

  const handleCompileCustomVmf = () => {
    try {
      const trimmed = customVmfText.trim();
      if (!trimmed) {
        setVmfError('Paste valid Source .vmf solid or entity syntax first.');
        return;
      }
      const parsed = parseVmfBlueprint(trimmed, 'custom_aperture_d.vmf');
      setShowVmfDrawer(false);
      loadChamberDef(parsed, -1);
    } catch (err) {
      setVmfError(err instanceof Error ? err.message : 'Failed to parse .vmf file.');
    }
  };

  return (
    <div
      className={`relative w-full h-full bg-[#060911] overflow-hidden select-none ${
        isFullscreen ? '' : 'rounded-xl'
      }`}
    >
      {/* 3D WebGL Canvas Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Graceful non-crash fallback when WebGL is disabled by school Chromebook IT policy */}
      {webglUnavailable && (
        <div className="absolute inset-0 z-25 flex items-center justify-center bg-[#060911]/95 p-6">
          <div className="hub-game-modal max-w-md w-full rounded-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center mx-auto mb-3">
              <Compass className="w-6 h-6 text-cyan-300" />
            </div>
            <h3 className="font-display text-xl font-black text-white">
              3D WebGL Disabled on This Device
            </h3>
            <p className="mt-2 text-sm text-zinc-400">
              Your school browser has hardware 3D WebGL disabled. You can still inspect and edit all {SOURCE_VMF_ARCHIVE.length} Portal 2 .vmf map files below, or play the 2D Portal 2 + HTTPortal chambers in the Hub!
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowVmfDrawer(true)}
                className="hub-crimson-cta flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                Open .vmf Archive
              </button>
              <button
                type="button"
                onClick={() => loadChamberDef(activeChamber, chamberIndex)}
                className="hub-glass-btn px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Retry 3D
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Precision Aperture Dual-Arc Crosshair */}
      {isSceneReady && !webglUnavailable && !showVmfDrawer && !chamberCleared && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <svg viewBox="0 0 64 64" className="w-11 h-11 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
            {/* Left Blue Portal Arc */}
            <path
              d="M 27 14 A 18 18 0 0 0 27 50"
              fill="none"
              stroke={hudSnapshot.bluePlaced ? '#38bdf8' : 'rgba(56,189,248,0.42)'}
              strokeWidth={hudSnapshot.bluePlaced ? '3.5' : '2'}
              strokeLinecap="round"
            />
            {/* Right Orange Portal Arc */}
            <path
              d="M 37 14 A 18 18 0 0 1 37 50"
              fill="none"
              stroke={hudSnapshot.orangePlaced ? '#fb923c' : 'rgba(251,146,60,0.42)'}
              strokeWidth={hudSnapshot.orangePlaced ? '3.5' : '2'}
              strokeLinecap="round"
            />
            <circle cx="32" cy="32" r="2.2" fill="#ffffff" />
          </svg>
        </div>
      )}

      {/* Compact Top Chamber HUD (completely hidden in fullscreen) */}
      {!isFullscreen && isSceneReady && (
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#090c14]/82 backdrop-blur-md border border-cyan-400/25 shadow-lg">
            <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
            <div className="leading-tight">
              <div className="text-[11px] font-extrabold text-white tracking-wide">
                {activeChamber.title}
              </div>
              <div className="text-[10px] font-mono-num text-cyan-300/80">
                {activeChamber.vmfFile} · {clearedSet.size}/{SOURCE_CHAMBERS.length} Cleared
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowVmfDrawer((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#090c14]/85 hover:bg-cyan-500/20 border border-cyan-400/30 text-[11px] font-bold text-cyan-200 transition-colors cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Source .vmf ({SOURCE_VMF_ARCHIVE.length})
            </button>
            <button
              type="button"
              onClick={resetCurrentChamber}
              title="Reset chamber (R)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#090c14]/85 hover:bg-white/10 border border-white/12 text-[11px] font-semibold text-zinc-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Bottom Status & Controls Hint Strip (hidden in fullscreen) */}
      {!isFullscreen && isSceneReady && !webglUnavailable && !showVmfDrawer && !chamberCleared && (
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2">
          <div className="px-3 py-1.5 rounded-xl bg-[#090c14]/80 backdrop-blur-md border border-white/10 text-[11.5px] font-medium text-zinc-200 max-w-xl truncate">
            {hudSnapshot.banner}
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#090c14]/80 backdrop-blur-md border border-white/10 text-[10.5px] font-semibold text-zinc-300">
            <span>{isPointerLocked ? 'Mouse Locked (Esc free)' : 'Drag / Arrows Look'}</span>
            <span className="text-white/25">·</span>
            <span className="text-cyan-300">LMB / Q Blue</span>
            <span className="text-white/25">·</span>
            <span className="text-orange-300">RMB / E Orange</span>
            <span className="text-white/25">·</span>
            <span className={hudSnapshot.doorOpen ? 'text-emerald-300' : 'text-amber-300'}>
              Exit {hudSnapshot.doorOpen ? 'OPEN' : 'LOCKED'}
            </span>
          </div>
        </div>
      )}

      {/* Chamber Cleared Overlay */}
      {chamberCleared && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-md p-6">
          <div className="hub-game-modal max-w-md w-full rounded-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div className="text-[11px] font-mono-num uppercase tracking-[0.18em] text-cyan-300 mb-1">
              {activeChamber.vmfFile}
            </div>
            <h3 className="font-display text-2xl font-black text-white">Test Chamber Cleared!</h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              Aperture Science records {hudSnapshot.portalsFired} portals fired. Progress saved to your Hub profile.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              {chamberIndex >= 0 && chamberIndex < SOURCE_CHAMBERS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => loadChamberDef(SOURCE_CHAMBERS[chamberIndex + 1], chamberIndex + 1)}
                  className="hub-crimson-cta flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Next Chamber
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => loadChamberDef(SOURCE_CHAMBERS[0], 0)}
                  className="hub-crimson-cta flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Replay Course
                </button>
              )}
              <button
                type="button"
                onClick={resetCurrentChamber}
                className="hub-glass-btn px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Source Engine .vmf Map Archive & Live Blueprint Compiler Drawer */}
      {showVmfDrawer && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="hub-cabinet w-full max-w-3xl max-h-[86%] rounded-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-white/[0.02]">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-cyan-400" />
                  Portal 2: Source · Decompiled .vmf Archive
                </h3>
                <p className="text-xs text-zinc-400">
                  SteavenGamerYT/Portal-2-source-code maps &amp; live Valve Map Format compiler
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVmfDrawer(false)}
                aria-label="Close .vmf Archive"
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 px-5 py-2.5 border-b border-white/8 bg-[#0b0d14]">
              <button
                type="button"
                onClick={() => setVmfTab('archive')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  vmfTab === 'archive' ? 'bg-cyan-500 text-slate-950' : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                Playable Chambers &amp; .vmf Maps
              </button>
              <button
                type="button"
                onClick={() => setVmfTab('editor')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  vmfTab === 'editor' ? 'bg-cyan-500 text-slate-950' : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                Live .vmf Source Inspector &amp; Compiler
              </button>
            </div>

            {vmfTab === 'archive' ? (
              <div className="p-4 overflow-y-auto space-y-4">
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-cyan-300 mb-2">
                    6 Playable 3D Test Chambers
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SOURCE_CHAMBERS.map((ch, idx) => {
                      const isCurrent = ch.id === activeChamber.id;
                      const isCleared = clearedSet.has(idx);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setShowVmfDrawer(false);
                            loadChamberDef(ch, idx);
                          }}
                          className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                            isCurrent
                              ? 'bg-cyan-500/15 border-cyan-400/60'
                              : 'bg-white/[0.03] border-white/10 hover:border-cyan-400/40 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-white">{ch.title}</span>
                            {isCleared && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </div>
                          <div className="text-[10.5px] font-mono-num text-cyan-300/80 mt-0.5">
                            {ch.vmfFile}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-1 line-clamp-1">{ch.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-zinc-400 mb-2">
                    Repository Map Catalog (SteavenGamerYT/Portal-2-source-code/maps)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SOURCE_VMF_ARCHIVE.map((entry) => (
                      <button
                        key={entry.filename}
                        type="button"
                        onClick={() => {
                          setShowVmfDrawer(false);
                          loadChamberDef(SOURCE_CHAMBERS[entry.playableIndex], entry.playableIndex);
                        }}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.025] hover:bg-white/[0.06] border border-white/8 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono-num font-bold text-zinc-100 truncate">
                            {entry.filename}
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">{entry.summary}</div>
                        </div>
                        <span className="text-[10px] font-mono-num text-cyan-300 shrink-0">
                          {(entry.sizeKb / 1024).toFixed(1)} MB
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 flex flex-col gap-3 flex-1 min-h-0">
                <p className="text-xs text-zinc-400">
                  Edit or paste Valve Map Format (<span className="font-mono-num text-cyan-300">.vmf</span>) brush solids and entities (
                  <span className="font-mono-num text-zinc-200">info_player_start</span>,{' '}
                  <span className="font-mono-num text-zinc-200">prop_weighted_cube</span>,{' '}
                  <span className="font-mono-num text-zinc-200">prop_floor_button</span>,{' '}
                  <span className="font-mono-num text-zinc-200">trigger_catapult</span>) and compile straight into the 3D engine.
                </p>
                <textarea
                  value={customVmfText}
                  onChange={(e) => setCustomVmfText(e.target.value)}
                  spellCheck={false}
                  className="w-full h-56 rounded-xl bg-[#05070c] border border-white/12 p-3 font-mono-num text-[11px] text-cyan-100 focus:outline-none focus:border-cyan-400/60 resize-none"
                />
                {vmfError && <p className="text-xs text-rose-400 font-medium">{vmfError}</p>}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomVmfText(activeChamber.vmfSource)}
                    className="hub-glass-btn px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Reset Source
                  </button>
                  <button
                    type="button"
                    onClick={handleCompileCustomVmf}
                    className="hub-crimson-cta px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Compile &amp; Load 3D Chamber
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AAA Polished Loading Screen while WebGL PBR Environment & .vmf Chamber Compile */}
      <GameLoadingScreen
        visible={!isSceneReady}
        title="Portal 2: Source"
        subtitle={`${activeChamber.title} · Three.js 3D Source Chamber`}
        accentColor="#38bdf8"
        coverImage="./src/assets/images/portal2_source_cover_1798036957740.jpg"
        badgeLabel={`Source .vmf Engine · ${activeChamber.vmfFile}`}
        progress={loadProgress}
        statusText={loadStatus}
        tip="Aim at white Aperture tiles to deploy Blue (Left-Click) & Orange (Right-Click / E) portals."
        controls={P2_SOURCE_CONTROLS}
      />
    </div>
  );
};
