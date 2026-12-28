import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundManager } from './audio';
import { createProceduralTextures, ProceduralTextures } from './materials';
import {
  analyzeRocket,
  ATMO_HEIGHT,
  createInitialFlightState,
  EARTH_RADIUS,
  evaluateMissions,
  MOON_ANGLE,
  MOON_DISTANCE,
  MOON_RADIUS,
  stepFlightPhysics,
} from './physics';
import { buildRocketMesh, BuiltRocket } from './rocketMesh';
import {
  CameraMode,
  FlightInput,
  FlightState,
  GameScreen,
  GameSettings,
  RocketDesign,
  RocketStats,
} from './types';

interface ParticleItem {
  active: boolean;
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
}

export interface EngineCallbacks {
  onTelemetry: (state: FlightState) => void;
  onMissionsUnlocked: (newlyUnlocked: string[], allCompleted: string[]) => void;
  onFlightEnd: (state: FlightState) => void;
  onRequestPause: () => void;
  onCameraChange: (mode: CameraMode) => void;
  onWebglError: (msg: string) => void;
}

const CAMERA_MODES: CameraMode[] = ['chase', 'side', 'launch', 'cockpit', 'free', 'earth'];

// Reusable scratch math objects (zero GC in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _skyDay = new THREE.Color('#4a90d9');
const _skyTwilight = new THREE.Color('#1a2b56');
const _skySpace = new THREE.Color('#040814');
const _skyBuilder = new THREE.Color('#0d1626');
const _fogDay = new THREE.Color('#8bbbe8');
const _fogCurrent = new THREE.Color('#4a90d9');

export class SpaceSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private callbacks: EngineCallbacks;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private engineLight: THREE.PointLight;

  private titleGroup: THREE.Group;
  private builderGroup: THREE.Group;
  private flightWorldGroup: THREE.Group;
  private earthGroup: THREE.Group;
  private earthMesh: THREE.Mesh;
  private earthCloudMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private starsPoints: THREE.Points;
  private nebulaGroup: THREE.Group;
  private padCloudsGroup: THREE.Group;
  private atmoHaloMat: THREE.ShaderMaterial;

  private activeRocket: BuiltRocket | null = null;
  private activeRocketAnchor: THREE.Group;
  private comMarker: THREE.Mesh;
  private copMarker: THREE.Mesh;
  private sepMeshes: Map<string, THREE.Group> = new Map();

  // Pooled particle arrays
  private smokePool: ParticleItem[] = [];
  private flamePool: ParticleItem[] = [];
  private smokeCursor = 0;
  private flameCursor = 0;
  private smokeSpawnAccum = 0;

  // State
  private mode: GameScreen = 'title';
  private settings: GameSettings;
  private design: RocketDesign;
  private stats: RocketStats;
  private flight: FlightState;
  private completedMissions: string[] = [];
  private cameraMode: CameraMode = 'chase';
  private elapsed = 0;
  private lastTime = 0;
  private frameId = 0;
  private isTimer = false;
  private disposed = false;
  private lastHudEmit = 0;
  private shakeTrauma = 0;
  private showMarkers = true;

  // Input state
  private keys = new Set<string>();
  private touchSteer = 0;
  private touchThrottleDelta = 0;
  private pendingStage = false;
  private pendingIgnite = false;
  private pendingParachute = false;

  // Orbit camera interaction (builder & free cam)
  private orbitYaw = 0.55;
  private orbitPitch = 0.22;
  private orbitDist = 28;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pinchStartDist = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialDesign: RocketDesign,
    initialSettings: GameSettings,
    completedMissions: string[],
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.design = initialDesign;
    this.settings = initialSettings;
    this.completedMissions = [...completedMissions];
    this.cameraMode = initialSettings.defaultCamera;
    this.stats = analyzeRocket(initialDesign);
    this.flight = createInitialFlightState(initialDesign, this.stats);
    this.callbacks = callbacks;

    // Detect software WebGL strictly from renderer string
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && initialSettings.graphics !== 'rendah',
        powerPreference: 'high-performance',
      });
    } catch {
      callbacks.onWebglError('WebGL tidak tersedia di perangkat atau browser ini.');
      throw new Error('WebGL unavailable');
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyQualityPixelRatio();
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialSettings.graphics === 'tinggi';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('data-testid', 'rocket-canvas');
    container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040814');
    this.scene.fog = new THREE.FogExp2('#040814', 0.0005);

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.25, 25000);
    this.camera.position.set(0, 12, 34);

    // Procedural studio environment map for metallic nozzles, gold foil & hull reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Balanced 3-point warm/cool lighting rig
    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.5);
    this.sunLight.position.set(70, 95, 65);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.camera.left = -45;
    this.sunLight.shadow.camera.right = 45;
    this.sunLight.shadow.camera.top = 60;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x9bd0ff, 0x2e4033, 0.85);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 1.0);
    this.rimLight.position.set(-55, 35, -60);
    this.scene.add(this.rimLight);

    this.engineLight = new THREE.PointLight(0xff8a2b, 0, 55, 1.5);
    this.scene.add(this.engineLight);

    // Scene hierarchy groups
    this.titleGroup = new THREE.Group();
    this.builderGroup = new THREE.Group();
    this.flightWorldGroup = new THREE.Group();
    this.earthGroup = new THREE.Group();
    this.activeRocketAnchor = new THREE.Group();
    this.scene.add(this.titleGroup);
    this.scene.add(this.builderGroup);
    this.scene.add(this.flightWorldGroup);
    this.scene.add(this.earthGroup);
    this.scene.add(this.activeRocketAnchor);

    // CoM / CoP visual markers for builder workshop
    this.comMarker = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.075, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false }),
    );
    this.comMarker.rotation.x = Math.PI / 2;
    this.comMarker.renderOrder = 20;
    this.comMarker.visible = false;
    this.builderGroup.add(this.comMarker);

    this.copMarker = new THREE.Mesh(
      new THREE.TorusGeometry(2.25, 0.06, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false }),
    );
    this.copMarker.rotation.x = Math.PI / 2;
    this.copMarker.renderOrder = 19;
    this.copMarker.visible = false;
    this.builderGroup.add(this.copMarker);

    // Build sky elements (stars + nebula + Moon + Earth)
    this.starsPoints = this.createStars();
    this.scene.add(this.starsPoints);

    this.nebulaGroup = this.createNebula();
    this.scene.add(this.nebulaGroup);

    const earthBuilt = this.createEarthAndHalo();
    this.earthMesh = earthBuilt.earthMesh;
    this.earthCloudMesh = earthBuilt.cloudMesh;
    this.atmoHaloMat = earthBuilt.haloMat;
    this.earthGroup.add(earthBuilt.group);

    this.moonMesh = this.createMoon();
    this.scene.add(this.moonMesh);

    this.createBuilderPedestal();
    this.padCloudsGroup = this.createLaunchpadComplex();

    this.initParticlePools();
    this.rebuildRocket();
    this.setScreen('title');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind input & resize
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.handleTouchEnd);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.scheduleNext();
  }

  private applyQualityPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr =
      this.settings.graphics === 'rendah' ? 1.0 : this.settings.graphics === 'sedang' ? 1.5 : 2.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onWebglError('Konteks grafis 3D terputus. Muat ulang halaman.');
  };

  private createStars(): THREE.Points {
    const count = 1600;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = 4500 + Math.random() * 4500;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = Math.random();
      colors[i * 3] = tint > 0.7 ? 0.78 : 1.0;
      colors[i * 3 + 1] = tint > 0.7 ? 0.88 : tint < 0.2 ? 0.86 : 1.0;
      colors[i * 3 + 2] = tint < 0.2 ? 0.72 : 1.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 16,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      sizeAttenuation: true,
      depthWrite: false,
      fog: false,
    });
    return new THREE.Points(geo, mat);
  }

  private createNebula(): THREE.Group {
    const g = new THREE.Group();
    const configs = [
      { pos: [-1600, 900, -3200], scale: 2600, opacity: 0.55 },
      { pos: [1400, 1100, -3400], scale: 2200, opacity: 0.45 },
      { pos: [200, -400, -3600], scale: 2400, opacity: 0.32 },
    ];
    for (const c of configs) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.nebulaMap,
        transparent: true,
        opacity: c.opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const s = new THREE.Sprite(mat);
      s.position.set(c.pos[0], c.pos[1], c.pos[2]);
      s.scale.set(c.scale, c.scale * 0.75, 1);
      g.add(s);
    }
    return g;
  }

  private createEarthAndHalo() {
    const group = new THREE.Group();
    const radius = 1400;

    const earthGeo = new THREE.SphereGeometry(radius, 48, 36);
    const earthMat = new THREE.MeshStandardMaterial({
      map: this.textures.earthMap,
      roughness: 0.72,
      metalness: 0.08,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    group.add(earthMesh);

    const cloudGeo = new THREE.SphereGeometry(radius * 1.012, 42, 32);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: this.textures.earthClouds,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      roughness: 0.9,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    group.add(cloudMesh);

    // Luminous Fresnel atmosphere glow halo (FrontSide soft rim shell)
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#38bdf8') },
        uIntensity: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float ndv = clamp(dot(vNormal, vViewDir), 0.0, 1.0);
          float rim = pow(1.0 - ndv, 2.8);
          gl_FragColor = vec4(uColor, rim * 0.92 * uIntensity);
        }
      `,
    });
    const haloMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.032, 48, 36), haloMat);
    group.add(haloMesh);

    return { group, earthMesh, cloudMesh, haloMat };
  }

  private createMoon(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(135, 32, 24);
    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.moonMap,
      bumpMap: this.textures.moonBump,
      bumpScale: 3.5,
      roughness: 0.92,
      metalness: 0.02,
      fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(1750, 1180, -2500);
    return m;
  }

  private createBuilderPedestal(): void {
    // Sleek circular hangar floor & turntable pedestal
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 17, 0.6, 48),
      new THREE.MeshStandardMaterial({
        color: 0x162032,
        roughness: 0.62,
        metalness: 0.35,
      }),
    );
    floor.position.y = -0.32;
    floor.receiveShadow = true;
    this.builderGroup.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.5, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    this.builderGroup.add(ring);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(9.5, 9.65, 64),
      new THREE.MeshBasicMaterial({
        color: 0x64748b,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.015;
    this.builderGroup.add(outerRing);

    // Subtle measurement height pylons behind rocket
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.55,
      metalness: 0.6,
    });
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.35, 28, 0.35), pylonMat);
      pylon.position.set(side * 8.5, 14, -7.5);
      this.builderGroup.add(pylon);
      for (let h = 5; h <= 25; h += 5) {
        const tick = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.12), pylonMat);
        tick.position.set(side * 7.8, h, -7.5);
        this.builderGroup.add(tick);
      }
    }

    // Ground contact shadow disc
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 32),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.builderGroup.add(shadow);
  }

  private createLaunchpadComplex(): THREE.Group {
    // Broad natural grassy coastal plain extending smoothly to horizon fog
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(2800, 48),
      new THREE.MeshStandardMaterial({
        color: 0x3f6b3a,
        roughness: 0.96,
        metalness: 0.0,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    this.flightWorldGroup.add(ground);

    // Distant mountain ring (natural outdoor horizon perimeter)
    const mtnMat = new THREE.MeshStandardMaterial({
      color: 0x4b5c6e,
      roughness: 0.95,
      metalness: 0.02,
      flatShading: true,
    });
    const mtnCount = 28;
    const mtnGeo = new THREE.ConeGeometry(160, 220, 6);
    const mtns = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < mtnCount; i += 1) {
      const a = (i / mtnCount) * Math.PI * 2;
      const dist = 780 + Math.sin(i * 3.7) * 140;
      const scY = 0.65 + ((i * 7) % 10) * 0.14;
      const scX = 0.9 + ((i * 5) % 8) * 0.16;
      dummy.position.set(Math.cos(a) * dist, 75 * scY, Math.sin(a) * dist);
      dummy.rotation.y = a + i * 0.4;
      dummy.scale.set(scX, scY, scX);
      dummy.updateMatrix();
      mtns.setMatrixAt(i, dummy.matrix);
    }
    mtns.computeBoundingSphere();
    this.flightWorldGroup.add(mtns);

    // Concrete launchpad deck
    const padDeck = new THREE.Mesh(
      new THREE.BoxGeometry(36, 0.7, 36),
      new THREE.MeshStandardMaterial({
        map: this.textures.concreteMap,
        roughness: 0.88,
        metalness: 0.05,
      }),
    );
    padDeck.position.y = -0.36;
    padDeck.receiveShadow = true;
    this.flightWorldGroup.add(padDeck);

    // Exhaust flame trench ring
    const trench = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 5.2, 0.18, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.92 }),
    );
    trench.position.y = 0.04;
    this.flightWorldGroup.add(trench);

    // Launch stand ring holding the rocket base
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.48,
      metalness: 0.72,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.56,
      metalness: 0.68,
    });
    const warningMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.48,
      metalness: 0.18,
    });

    // Main service gantry tower next to rocket
    const tower = new THREE.Group();
    const tH = 34;
    const tW = 3.2;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, tH, 0.45), steelMat);
        leg.position.set(sx * tW * 0.5, tH * 0.5, sz * tW * 0.5);
        leg.castShadow = true;
        tower.add(leg);
      }
    }
    // Horizontal cross-platforms, X-braces & red warning levels
    for (let y = 5; y <= tH; y += 5) {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(tW + 0.5, 0.25, tW + 0.5),
        y % 10 === 0 ? warningMat : darkSteelMat,
      );
      deck.position.y = y;
      tower.add(deck);
      // Diagonal truss cross-brace facing camera
      const brace = new THREE.Mesh(new THREE.BoxGeometry(tW * 1.48, 0.14, 0.14), darkSteelMat);
      brace.position.set(0, y - 2.5, tW * 0.5);
      brace.rotation.z = y % 10 === 0 ? 0.98 : -0.98;
      tower.add(brace);
    }
    // Umbilical fuel swing arms reaching cleanly toward rocket core
    for (const ay of [11, 17]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 0.5), warningMat);
      arm.position.set(-4.8, ay, 0);
      tower.add(arm);
    }
    // Lightning rod tip
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 6, 8), steelMat);
    mast.position.y = tH + 3;
    tower.add(mast);

    tower.position.set(8.5, 0, -0.8);
    this.flightWorldGroup.add(tower);

    // Propellant spherical storage tanks & fuel pipes
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.4,
      metalness: 0.35,
    });
    for (const [tx, tz] of [
      [-14, -10],
      [-21, -8],
    ]) {
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(3.1, 20, 14), tankMat);
      sphere.position.set(tx, 3.6, tz);
      sphere.castShadow = true;
      this.flightWorldGroup.add(sphere);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 1.8, 12), darkSteelMat);
      base.position.set(tx, 0.9, tz);
      this.flightWorldGroup.add(base);
    }
    const fuelPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 16, 10), steelMat);
    fuelPipe.rotation.z = Math.PI / 2;
    fuelPipe.position.set(-7, 0.55, -8.5);
    this.flightWorldGroup.add(fuelPipe);

    // Soft floating atmospheric clouds
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 18; i += 1) {
      const cg = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p += 1) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(14 + p * 4, 1), cloudMat);
        puff.position.set((p - 1) * 16, (p % 2) * 5, (p - 1) * 3);
        puff.scale.set(1.4, 0.58, 1.1);
        cg.add(puff);
      }
      const a = (i / 18) * Math.PI * 2;
      const dist = 190 + (i % 3) * 120;
      cg.position.set(Math.cos(a) * dist, 150 + (i % 5) * 45, Math.sin(a) * dist);
      cloudsGroup.add(cg);
    }
    this.flightWorldGroup.add(cloudsGroup);

    // Contact shadow beneath rocket pad
    const cShadow = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 24),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    cShadow.rotation.x = -Math.PI / 2;
    cShadow.position.y = 0.06;
    this.flightWorldGroup.add(cShadow);

    return cloudsGroup;
  }

  private initParticlePools(): void {
    const smokeCount = this.settings.graphics === 'rendah' ? 40 : 72;
    const flameCount = this.settings.graphics === 'rendah' ? 20 : 36;

    for (let i = 0; i < smokeCount; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.smokeSprite,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.smokePool.push({
        active: false,
        sprite,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 1,
        startScale: 1,
        endScale: 5,
        startOpacity: 0.6,
      });
    }

    for (let i = 0; i < flameCount; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.flameSprite,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.flamePool.push({
        active: false,
        sprite,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.5,
        startScale: 1.5,
        endScale: 0.2,
        startOpacity: 0.9,
      });
    }
  }

  private spawnParticle(
    pool: ParticleItem[],
    cursorKey: 'smoke' | 'flame',
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    startScale: number,
    endScale: number,
    startOpacity: number,
    tint = 0xffffff,
  ): void {
    const idx = cursorKey === 'smoke' ? this.smokeCursor : this.flameCursor;
    const p = pool[idx];
    if (cursorKey === 'smoke') {
      this.smokeCursor = (idx + 1) % pool.length;
    } else {
      this.flameCursor = (idx + 1) % pool.length;
    }
    if (!p) return;
    p.active = true;
    p.sprite.visible = true;
    p.sprite.position.set(x, y, z);
    p.sprite.scale.set(startScale, startScale, 1);
    (p.sprite.material as THREE.SpriteMaterial).opacity = startOpacity;
    (p.sprite.material as THREE.SpriteMaterial).color.setHex(tint);
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.startScale = startScale;
    p.endScale = endScale;
    p.startOpacity = startOpacity;
  }

  private clearParticles(): void {
    for (const p of this.smokePool) {
      p.active = false;
      p.sprite.visible = false;
    }
    for (const p of this.flamePool) {
      p.active = false;
      p.sprite.visible = false;
    }
  }

  private clearSeparatedMeshes(): void {
    for (const [, g] of this.sepMeshes) {
      this.scene.remove(g);
    }
    this.sepMeshes.clear();
  }

  public rebuildRocket(): void {
    this.stats = analyzeRocket(this.design);
    if (this.activeRocket) {
      this.activeRocketAnchor.remove(this.activeRocket.group);
      this.activeRocket.dispose();
    }
    const stageUids = this.stats.stages.map((s) => s.partUids);
    this.activeRocket = buildRocketMesh(this.design, this.textures, stageUids);
    this.activeRocketAnchor.add(this.activeRocket.group);

    // Update CoM / CoP builder markers
    this.comMarker.position.y = this.stats.comY;
    this.copMarker.position.y = this.stats.copY;
  }

  public updateDesign(design: RocketDesign): void {
    this.design = design;
    this.rebuildRocket();
    if (this.mode === 'flight') {
      this.resetFlight();
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    this.applyQualityPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphics === 'tinggi';
    soundManager.configure(settings.soundEnabled, settings.volume);
  }

  public setCompletedMissions(ids: string[]): void {
    this.completedMissions = [...ids];
  }

  public setScreen(screen: GameScreen): void {
    const prev = this.mode;
    this.mode = screen;

    if (screen === 'title') {
      this.clearParticles();
      this.clearSeparatedMeshes();
      soundManager.silence();
      this.titleGroup.visible = true;
      this.builderGroup.visible = false;
      this.flightWorldGroup.visible = false;
      this.earthGroup.visible = true;
      this.starsPoints.visible = true;
      this.nebulaGroup.visible = true;
      this.moonMesh.visible = true;
      this.comMarker.visible = false;
      this.copMarker.visible = false;
      this.scene.background = _skySpace;
      this.scene.fog = new THREE.FogExp2('#040814', 0.00018);
      this.sunLight.intensity = 2.6;
      this.sunLight.position.set(140, 80, 120);
      this.hemiLight.intensity = 0.7;
      this.atmoHaloMat.uniforms.uIntensity.value = 1.05;
      // Place Earth sweeping gracefully along the lower-right horizon so left side stays calm deep space
      this.earthGroup.position.set(1120, -1480, -1680);
      this.earthGroup.scale.setScalar(0.95);
      this.activeRocketAnchor.position.set(7.6, -8.8, 0);
      this.activeRocketAnchor.rotation.set(0.14, 0.25, -0.26);
      if (this.activeRocket) {
        this.activeRocket.stageGroups.forEach((sg) => {
          sg.visible = true;
        });
        this.activeRocket.flameMeshes.forEach((f) => {
          f.mesh.visible = false;
          f.inner.visible = false;
        });
      }
      this.camera.position.set(0, 2.5, 38);
      this.camera.lookAt(0, 1.5, 0);
    } else if (screen === 'builder') {
      this.clearParticles();
      this.clearSeparatedMeshes();
      soundManager.silence();
      this.titleGroup.visible = false;
      this.builderGroup.visible = true;
      this.flightWorldGroup.visible = false;
      this.earthGroup.visible = false;
      this.starsPoints.visible = true;
      (this.starsPoints.material as THREE.PointsMaterial).opacity = 0.28;
      this.nebulaGroup.visible = false;
      this.moonMesh.visible = false;
      this.comMarker.visible = this.showMarkers;
      this.copMarker.visible = this.showMarkers;
      this.scene.background = _skyBuilder;
      this.scene.fog = new THREE.FogExp2('#0d1626', 0.008);
      this.sunLight.intensity = 2.2;
      this.sunLight.position.set(30, 45, 35);
      this.hemiLight.intensity = 1.05;
      this.activeRocketAnchor.position.set(0, 0, 0);
      this.activeRocketAnchor.rotation.set(0, 0, 0);
      this.orbitYaw = 0.48;
      this.orbitPitch = 0.12;
      this.orbitDist = Math.max(29, this.stats.height * 1.75);
      if (this.activeRocket) {
        this.activeRocket.stageGroups.forEach((sg) => {
          sg.visible = true;
        });
        this.activeRocket.flameMeshes.forEach((f) => {
          f.mesh.visible = false;
          f.inner.visible = false;
        });
        if (this.activeRocket.parachuteGroup) {
          this.activeRocket.parachuteGroup.visible = false;
        }
      }
    } else if (screen === 'flight') {
      this.titleGroup.visible = false;
      this.builderGroup.visible = false;
      this.flightWorldGroup.visible = true;
      this.comMarker.visible = false;
      this.copMarker.visible = false;
      this.nebulaGroup.visible = true;
      this.moonMesh.visible = false;
      if (prev !== 'paused') {
        this.resetFlight();
      }
    } else if (screen === 'paused') {
      soundManager.silence();
    } else if (screen === 'result') {
      soundManager.silence();
    }
  }

  public resetFlight(): void {
    this.clearParticles();
    this.clearSeparatedMeshes();
    this.rebuildRocket();
    this.stats = analyzeRocket(this.design);
    this.flight = createInitialFlightState(this.design, this.stats);
    this.cameraMode = this.settings.defaultCamera;
    this.shakeTrauma = 0;
    this.pendingIgnite = false;
    this.pendingStage = false;
    this.pendingParachute = false;
    this.touchSteer = 0;
    this.touchThrottleDelta = 0;
    this.keys.clear();
    this.activeRocketAnchor.position.set(0, 0, 0);
    this.activeRocketAnchor.rotation.set(0, 0, 0);
    this.orbitYaw = 0.6;
    this.orbitPitch = 0.25;
    this.orbitDist = Math.max(26, this.stats.height * 1.6);
    if (this.activeRocket) {
      this.activeRocket.stageGroups.forEach((sg) => {
        sg.visible = true;
      });
      if (this.activeRocket.parachuteGroup) {
        this.activeRocket.parachuteGroup.visible = false;
      }
    }
    this.callbacks.onTelemetry({ ...this.flight });
    this.callbacks.onCameraChange(this.cameraMode);
  }

  public setShowMarkers(show: boolean): void {
    this.showMarkers = show;
    if (this.mode === 'builder') {
      this.comMarker.visible = show;
      this.copMarker.visible = show;
    }
  }

  public cycleCamera(): void {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.callbacks.onCameraChange(this.cameraMode);
    soundManager.playClick();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.callbacks.onCameraChange(mode);
  }

  // Mobile/HUD imperative input actions
  public setTouchSteer(val: number): void {
    this.touchSteer = Math.max(-1, Math.min(1, val));
  }

  public setTouchThrottleDelta(val: number): void {
    this.touchThrottleDelta = Math.max(-1, Math.min(1, val));
  }

  public triggerIgnite(): void {
    soundManager.unlock();
    this.pendingIgnite = true;
  }

  public triggerStage(): void {
    soundManager.unlock();
    this.pendingStage = true;
  }

  public triggerParachute(): void {
    soundManager.unlock();
    this.pendingParachute = true;
  }

  public setThrottleAbsolute(val: number): void {
    this.flight.throttle = Math.max(0, Math.min(1, val));
    this.callbacks.onTelemetry({ ...this.flight });
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    // Allow typing inside inputs/textareas
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (this.mode !== 'flight') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    soundManager.unlock();

    if (!this.keys.has(e.code)) {
      if (e.code === 'Space') this.pendingIgnite = true;
      if (e.code === 'KeyX') this.pendingStage = true;
      if (e.code === 'KeyC') this.cycleCamera();
      if (e.code === 'KeyP') this.pendingParachute = true;
      if (e.code === 'Escape') this.callbacks.onRequestPause();
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.touchSteer = 0;
    this.touchThrottleDelta = 0;
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.mode !== 'builder' && !(this.mode === 'flight' && this.cameraMode === 'free')) {
      return;
    }
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = Math.max(-0.35, Math.min(1.15, this.orbitPitch + dy * 0.006));
  };

  private handlePointerUp = () => {
    this.isDragging = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.mode !== 'builder' && !(this.mode === 'flight' && this.cameraMode === 'free')) {
      return;
    }
    e.preventDefault();
    this.orbitDist = Math.max(10, Math.min(120, this.orbitDist + e.deltaY * 0.03));
  };

  private handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.pinchStartDist = Math.hypot(dx, dy);
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (this.mode !== 'builder' && !(this.mode === 'flight' && this.cameraMode === 'free')) {
      return;
    }
    if (e.touches.length === 2 && this.pinchStartDist > 0) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const delta = (this.pinchStartDist - dist) * 0.08;
      this.pinchStartDist = dist;
      this.orbitDist = Math.max(10, Math.min(120, this.orbitDist + delta));
    }
  };

  private handleTouchEnd = () => {
    this.pinchStartDist = 0;
  };

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.isTimer = true;
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 65);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.isTimer = false;
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += rawDt;

    if (this.mode === 'title') {
      this.updateTitle(rawDt);
    } else if (this.mode === 'builder') {
      this.updateBuilder(rawDt);
    } else if (this.mode === 'flight') {
      this.updateFlight(rawDt, now);
    }

    this.updateParticles(rawDt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNext();
  }

  private updateTitle(dt: number): void {
    this.activeRocketAnchor.rotation.y += dt * 0.35;
    this.activeRocketAnchor.position.y = -8.2 + Math.sin(this.elapsed * 0.8) * 0.45;
    this.earthMesh.rotation.y += dt * 0.014;
    this.earthCloudMesh.rotation.y += dt * 0.02;
    this.moonMesh.rotation.y += dt * 0.01;
    // Frame hero rocket completely inside viewport on right third
    const narrow = this.camera.aspect < 0.85;
    this.activeRocketAnchor.position.x = narrow ? 0 : 8.2;
    this.camera.position.lerp(_targetPos.set(0, 2.2, narrow ? 48 : 39), 1 - Math.exp(-3 * dt));
    this.camera.lookAt(narrow ? 0 : 1.0, 1.5, 0);
  }

  private updateBuilder(dt: number): void {
    // Shift look target slightly below mid-height so full rocket + nozzle clear the bottom component dock
    const centerH = this.stats.height * 0.34;
    const desiredX = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    const desiredY = centerH + Math.sin(this.orbitPitch) * this.orbitDist + 1.2;
    const desiredZ = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    const k = 1 - Math.exp(-9 * dt);
    this.camera.position.lerp(_targetPos.set(desiredX, Math.max(2.0, desiredY), desiredZ), k);
    this.camera.lookAt(0, centerH, 0);
  }

  private updateFlight(dt: number, now: number): void {
    // Compose unified keyboard + touch flight input
    let steer = this.touchSteer;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) steer -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) steer += 1;
    steer = Math.max(-1, Math.min(1, steer));

    let throttleDelta = this.touchThrottleDelta;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('ArrowUp') || this.keys.has('KeyW')) {
      throttleDelta += 1;
    }
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('ArrowDown') || this.keys.has('KeyS')) {
      throttleDelta -= 1;
    }

    const input: FlightInput = {
      steer,
      throttleDelta,
      stageTriggered: this.pendingStage,
      igniteToggle: this.pendingIgnite,
      parachuteToggle: this.pendingParachute,
    };
    const wasOn = this.flight.engineOn;
    const prevStageIdx = this.flight.currentStageIndex;
    const wasCrashed = this.flight.crashed;
    const wasLanded = this.flight.landed;

    this.pendingIgnite = false;
    this.pendingStage = false;
    this.pendingParachute = false;

    this.flight = stepFlightPhysics(
      this.flight,
      this.stats,
      input,
      dt,
      this.settings.controlSensitivity,
    );

    // Sound & one-shot visual juice triggers
    if (!wasOn && this.flight.engineOn) {
      soundManager.playIgnition();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
    }
    if (this.flight.currentStageIndex > prevStageIdx) {
      soundManager.playStage();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.5);
      // Spawn dramatic staging burst!
      const worldX = this.activeRocketAnchor.position.x;
      const worldY = this.activeRocketAnchor.position.y;
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        this.spawnParticle(
          this.smokePool,
          'smoke',
          worldX + Math.cos(a) * 1.4,
          worldY + 4,
          Math.sin(a) * 1.4,
          Math.cos(a) * 14,
          Math.sin(a) * 5 - 3,
          Math.sin(a) * 14,
          1.4,
          1.8,
          6.5,
          0.75,
          0xffe4b5,
        );
      }
      // Hide separated stage mesh on main rocket & create floating debris piece
      if (this.activeRocket) {
        const prevSg = this.activeRocket.stageGroups[prevStageIdx];
        if (prevSg) {
          prevSg.visible = false;
          const debris = prevSg.clone(true);
          debris.visible = true;
          this.scene.add(debris);
          const sep = this.flight.separatedStages[this.flight.separatedStages.length - 1];
          if (sep) {
            this.sepMeshes.set(sep.id, debris);
          }
        }
      }
    }

    if (this.flight.lowFuelWarning && this.flight.engineOn) {
      soundManager.playLowFuelWarning();
    }
    soundManager.updateEngine(
      this.flight.engineOn && this.flight.thrustNow > 0,
      this.flight.throttle,
      this.flight.atmoDensity,
    );

    if ((!wasCrashed && this.flight.crashed) || (!wasLanded && this.flight.landed)) {
      if (this.flight.crashed) {
        soundManager.playCrash();
        this.shakeTrauma = 1.0;
        for (let i = 0; i < 20; i += 1) {
          this.spawnParticle(
            this.flamePool,
            'flame',
            this.activeRocketAnchor.position.x,
            this.activeRocketAnchor.position.y + 2,
            0,
            (Math.random() - 0.5) * 30,
            Math.random() * 24,
            (Math.random() - 0.5) * 30,
            0.9,
            3.5,
            10,
            1,
            0xff6a00,
          );
        }
      } else {
        soundManager.playMissionComplete();
      }
      this.callbacks.onFlightEnd({ ...this.flight });
    }

    // Check missions
    const updatedMissions = evaluateMissions(this.flight, this.stats, this.completedMissions);
    if (updatedMissions.length > this.completedMissions.length) {
      const newly = updatedMissions.filter((m) => !this.completedMissions.includes(m));
      this.completedMissions = updatedMissions;
      soundManager.playMissionComplete();
      this.callbacks.onMissionsUnlocked(newly, updatedMissions);
    }

    // Map physics coordinates (2D polar plane centered on Earth) into local Three.js visual coordinates
    // Launchpad starts at (0, 0, 0) and scales cleanly so transition to orbit shows gorgeous curved Earth!
    const alt = this.flight.altitude;
    const visualScale = alt < 2500 ? 1.0 : alt < 20000 ? 0.55 : 0.28;
    const localX = this.flight.x * visualScale;
    const localY = alt < 2500 ? alt : 2500 + (alt - 2500) * 0.14;
    this.activeRocketAnchor.position.set(localX, localY, 0);
    // Rotate rocket mesh so positive tilt tilts right (+X)
    this.activeRocketAnchor.rotation.set(0, 0, -this.flight.angle);

    // Update separated debris positions relative to rocket
    for (const sep of this.flight.separatedStages) {
      const mesh = this.sepMeshes.get(sep.id);
      if (mesh) {
        const dx = sep.x - this.flight.x;
        const dy = sep.y - this.flight.y;
        mesh.position.set(localX + dx, localY + dy, 0);
        mesh.rotation.set(0, 0, -sep.angle);
      }
    }

    // Update active engine flame cones, gimbal tilt & exhaust light
    const thrustActive = this.flight.engineOn && this.flight.thrustNow > 0.1;
    if (this.activeRocket) {
      for (const fm of this.activeRocket.flameMeshes) {
        const active = thrustActive && fm.stageIdx === this.flight.currentStageIndex;
        fm.mesh.visible = active;
        fm.inner.visible = active;
        if (active) {
          const flicker = 0.88 + Math.sin(this.elapsed * 45 + fm.stageIdx) * 0.14;
          const sy = (0.35 + this.flight.throttle * 1.15) * flicker;
          fm.mesh.scale.set(0.85 + this.flight.throttle * 0.25, sy, 0.85 + this.flight.throttle * 0.25);
          fm.inner.scale.set(0.85, sy * 0.9, 0.85);
        }
      }
      for (const gp of this.activeRocket.gimbalPivots) {
        const targetZ = gp.stageIdx === this.flight.currentStageIndex ? -this.flight.gimbalInput * 0.24 : 0;
        gp.pivot.rotation.z = THREE.MathUtils.damp(gp.pivot.rotation.z, targetZ, 12, dt);
      }
      if (this.activeRocket.parachuteGroup) {
        this.activeRocket.parachuteGroup.visible = this.flight.parachuteDeployed;
      }
    }

    // Engine light & exhaust/launchpad smoke particles
    if (thrustActive) {
      const nozzlePos = _vecA.set(0, -0.5, 0).applyMatrix4(this.activeRocketAnchor.matrixWorld);
      this.engineLight.position.copy(nozzlePos);
      this.engineLight.intensity = 4 + this.flight.throttle * 12;
      this.shakeTrauma = Math.max(this.shakeTrauma, alt < 200 ? 0.24 * this.flight.throttle : 0.06 * this.flight.throttle);

      this.smokeSpawnAccum += dt * (this.settings.graphics === 'rendah' ? 20 : 38);
      while (this.smokeSpawnAccum >= 1) {
        this.smokeSpawnAccum -= 1;
        const nearPad = alt < 90;
        const spread = nearPad ? 18 : 6;
        if (this.flight.atmoDensity > 0.08) {
          this.spawnParticle(
            this.smokePool,
            'smoke',
            nozzlePos.x + (Math.random() - 0.5) * 1.5,
            nearPad ? Math.max(0.4, nozzlePos.y) : nozzlePos.y,
            nozzlePos.z + (Math.random() - 0.5) * 1.5,
            (Math.random() - 0.5) * spread,
            nearPad ? Math.random() * 2.5 : -10 - Math.random() * 8,
            (Math.random() - 0.5) * spread,
            nearPad ? 2.4 : 1.3,
            nearPad ? 2.4 : 1.6,
            nearPad ? 11.0 : 5.5,
            nearPad ? 0.65 : 0.4,
            nearPad ? 0xeef2f6 : 0xd8dee6,
          );
        }
        this.spawnParticle(
          this.flamePool,
          'flame',
          nozzlePos.x,
          nozzlePos.y,
          nozzlePos.z,
          (Math.random() - 0.5) * 4,
          -18 * this.flight.throttle,
          (Math.random() - 0.5) * 4,
          0.26,
          2.2 * (0.5 + this.flight.throttle * 0.6),
          0.6,
          0.85,
          this.flight.currentStageIndex > 0 ? 0x93c5fd : 0xff9f40,
        );
      }
    } else {
      this.engineLight.intensity = 0;
    }

    // Seamless transition from daylight blue sky -> twilight indigo -> deep starry space!
    const spaceFrac = THREE.MathUtils.clamp(alt / ATMO_HEIGHT, 0, 1);
    const sky = _fogCurrent;
    if (spaceFrac < 0.45) {
      sky.lerpColors(_skyDay, _skyTwilight, spaceFrac / 0.45);
    } else {
      sky.lerpColors(_skyTwilight, _skySpace, (spaceFrac - 0.45) / 0.55);
    }
    this.scene.background = sky;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerpColors(_fogDay, _skySpace, spaceFrac);
      this.scene.fog.density = THREE.MathUtils.lerp(0.00065, 0.00002, spaceFrac);
    }

    // Stars & nebula fade in smoothly as atmosphere thins
    const starVis = THREE.MathUtils.clamp((spaceFrac - 0.25) / 0.65, 0.0, 1.0);
    (this.starsPoints.material as THREE.PointsMaterial).opacity = starVis;
    this.nebulaGroup.children.forEach((child) => {
      if (child instanceof THREE.Sprite) {
        (child.material as THREE.SpriteMaterial).opacity = starVis * 0.45;
      }
    });

    // Curved Earth sphere rises dramatically below the rocket once leaving lower atmosphere
    this.earthGroup.visible = spaceFrac > 0.16;
    if (this.earthGroup.visible) {
      const earthDrop = THREE.MathUtils.lerp(1850, 1490, spaceFrac);
      this.earthGroup.position.set(localX, localY - earthDrop, -spaceFrac * 180);
      this.earthMesh.rotation.y += dt * 0.008;
      this.earthCloudMesh.rotation.y += dt * 0.012;
      this.atmoHaloMat.uniforms.uIntensity.value = Math.min(1.2, spaceFrac * 1.4);
    }

    // Fade launchpad ground out gently after climbing high above clouds
    this.flightWorldGroup.visible = alt < 18_000;
    this.padCloudsGroup.rotation.y += dt * 0.004;

    // Position Moon prominently only as rocket climbs out of thick daylight atmosphere
    this.moonMesh.visible = spaceFrac > 0.25;
    if (this.moonMesh.visible) {
      const moonDistFactor = THREE.MathUtils.clamp(1 - this.flight.moonDistance / (MOON_DISTANCE * 1.1), 0, 1);
      const moonScale = 0.75 + moonDistFactor * 3.0;
      this.moonMesh.scale.setScalar(moonScale);
      this.moonMesh.position.set(
        localX + Math.sin(MOON_ANGLE) * 1850,
        localY + Math.cos(MOON_ANGLE) * 1250,
        -2100,
      );
    }

    // Dynamic Camera Rig (6 smooth damped modes!)
    this.updateFlightCamera(dt, localX, localY, spaceFrac);

    // Decay camera shake
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.6);

    // Emit React HUD telemetry at <= 10 Hz
    if (now - this.lastHudEmit > 95) {
      this.lastHudEmit = now;
      this.callbacks.onTelemetry({ ...this.flight });
    }
  }

  private updateFlightCamera(dt: number, rx: number, ry: number, spaceFrac: number): void {
    const h = this.stats.height;
    const centerY = ry + h * 0.42;
    const k = 1 - Math.exp(-5.5 * dt);

    switch (this.cameraMode) {
      case 'chase': {
        _targetPos.set(rx - Math.sin(this.flight.angle) * 12, centerY - 3, 30 + spaceFrac * 14);
        _targetLook.set(rx, centerY + 3, 0);
        break;
      }
      case 'side': {
        _targetPos.set(rx + 42, centerY, 8);
        _targetLook.set(rx, centerY, 0);
        break;
      }
      case 'launch': {
        if (ry < 220) {
          _targetPos.set(-34, 10, 42);
        } else {
          _targetPos.set(rx - 40, ry - 48, 60);
        }
        _targetLook.set(rx, centerY, 0);
        break;
      }
      case 'cockpit': {
        const noseOffset = _vecB.set(0, h + 1.2, 2.2).applyMatrix4(this.activeRocketAnchor.matrixWorld);
        const lookAhead = _vecC.set(0, h + 60, 0).applyMatrix4(this.activeRocketAnchor.matrixWorld);
        _targetPos.copy(noseOffset);
        _targetLook.copy(lookAhead);
        break;
      }
      case 'free': {
        const fx = rx + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
        const fy = centerY + Math.sin(this.orbitPitch) * this.orbitDist;
        const fz = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
        _targetPos.set(fx, Math.max(2, fy), fz);
        _targetLook.set(rx, centerY, 0);
        break;
      }
      case 'earth': {
        _targetPos.set(rx + 28, centerY + 28, 72);
        _targetLook.set(rx, centerY - 22, -40);
        break;
      }
    }

    this.camera.position.lerp(_targetPos, k);

    if (this.shakeTrauma > 0.01) {
      const mag = this.shakeTrauma * this.shakeTrauma * 1.1;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    }

    this.camera.lookAt(_targetLook);

    // Subtle FOV kick at high speed
    const desiredFov = 52 + Math.min(12, this.flight.speed * 0.012);
    if (Math.abs(this.camera.fov - desiredFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, desiredFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateParticles(dt: number): void {
    const updatePool = (pool: ParticleItem[]) => {
      for (const p of pool) {
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          p.sprite.visible = false;
          continue;
        }
        const t = p.age / p.life;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        // Drag spread slows down smoke puffs naturally
        p.vx *= 1 - 1.2 * dt;
        p.vz *= 1 - 1.2 * dt;
        const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
        p.sprite.scale.set(sc, sc, 1);
        (p.sprite.material as THREE.SpriteMaterial).opacity = p.startOpacity * (1 - t * t);
      }
    };
    updatePool(this.smokePool);
    updatePool(this.flamePool);
  }

  public getFlightState(): FlightState {
    return this.flight;
  }

  public getStats(): RocketStats {
    return this.stats;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimer) window.clearTimeout(this.frameId);
    else cancelAnimationFrame(this.frameId);

    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('wheel', this.handleWheel);
    canvas.removeEventListener('touchstart', this.handleTouchStart);
    canvas.removeEventListener('touchmove', this.handleTouchMove);
    canvas.removeEventListener('touchend', this.handleTouchEnd);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);

    this.activeRocket?.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
    soundManager.silence();
  }
}

export { MOON_RADIUS, EARTH_RADIUS };
