import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DrivingAudio } from './audio';
import {
  calculateEvaluation,
  getLessonById,
  saveLessonResult,
} from './lessons';
import {
  buildPlayerCar,
  buildRoundaboutMonument,
  buildTrafficLightPole,
  buildTrafficSign,
  buildTrafficVehicle,
  type PlayerCarRig,
  type TrafficLightRig,
} from './models';
import {
  canShiftToGear,
  createInitialVehicleState,
  evaluateParkingAccuracy,
  nextGear,
  normalizeAngle,
  stepVehiclePhysics,
} from './physics';
import { createTextureLibrary, type TextureLibrary } from './textures';
import type {
  CameraMode,
  ControlInputs,
  GameScreenState,
  GearMode,
  HudSnapshot,
  LessonEvaluation,
  LessonId,
  LessonObjective,
  ParkingBay,
  SignalMode,
  TrafficSignalState,
  TrafficVehicleKind,
  UserSettings,
  VehicleState,
} from './types';
import {
  BUILDINGS,
  HILL_HALF_WIDTH,
  HILL_Z_MAX,
  HILL_Z_MIN,
  PARKING_BAYS,
  ROAD_WIDTH,
  ROAD_XS,
  ROAD_ZS,
  ROUNDABOUT_CENTER,
  ROUNDABOUT_INNER_R,
  ROUNDABOUT_OUTER_R,
  SIDEWALK_HEIGHT,
  STATIC_PARKED_CARS,
  STREET_LAMP_POSITIONS,
  TRAFFIC_LIGHT_INTERSECTIONS,
  TRAFFIC_ROUTES,
  TRAFFIC_SIGNS,
  TREE_POSITIONS,
  buildStaticColliders,
  getSpeedLimitAt,
  groundHeightAt,
  roadSlopeAlong,
} from './worldData';

interface TrafficActor {
  id: string;
  kind: TrafficVehicleKind;
  routeIndex: number;
  waypointIndex: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  maxSpeed: number;
  radius: number;
  group: THREE.Group;
  brakeMat: THREE.MeshStandardMaterial;
}

interface MirrorTargets {
  center: THREE.WebGLRenderTarget;
  left: THREE.WebGLRenderTarget;
  right: THREE.WebGLRenderTarget;
  camCenter: THREE.PerspectiveCamera;
  camLeft: THREE.PerspectiveCamera;
  camRight: THREE.PerspectiveCamera;
}

const _vTmp1 = new THREE.Vector3();
const _vTmp2 = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _dummyPos = new THREE.Vector3();
const _colorTmp = new THREE.Color();

export class DrivingGameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: TextureLibrary;
  private audio = new DrivingAudio();
  private carRig!: PlayerCarRig;
  private mirrors!: MirrorTargets;
  private isSoftwareGl = false;

  private rectColliders = buildStaticColliders().rects;
  private circleColliders = buildStaticColliders().circles;
  private trafficActors: TrafficActor[] = [];
  private trafficLights: Array<{
    state: TrafficSignalState;
    nsRigs: TrafficLightRig[];
    ewRigs: TrafficLightRig[];
  }> = [];

  private targetMarkerGroup!: THREE.Group;
  private parkingHighlightGroup!: THREE.Group;

  private screen: GameScreenState = 'title';
  private lessonId: LessonId = 'free';
  private cameraMode: CameraMode = 'cockpit';
  private prevCameraBeforeReverse: CameraMode = 'cockpit';
  private vehicle: VehicleState = createInitialVehicleState();
  private inputs: ControlInputs = {
    throttle: 0,
    brake: 0,
    steerLeft: 0,
    steerRight: 0,
    handbrake: false,
    horn: false,
  };
  private touchInputs: ControlInputs = {
    throttle: 0,
    brake: 0,
    steerLeft: 0,
    steerRight: 0,
    handbrake: false,
    horn: false,
  };
  private keys = new Set<string>();
  private settings: UserSettings = {
    audioEnabled: true,
    buttonScale: 'medium',
    mirrorsVisible: true,
    steerSensitivity: 1.0,
    autoReverseCam: true,
  };

  // Runtime tracking & lesson evaluation state
  private frameId = 0;
  private lastTime = 0;
  private simElapsed = 0;
  private titleTime = 0;
  private snapshotAccum = 0;
  private gaugeAccum = 0;
  private mirrorFrameCount = 0;
  private blinkTimer = 0;
  private blinkOn = false;
  private shakeTrauma = 0;
  private collisions = 0;
  private lastCollisionCooldown = 0;
  private overspeedSeconds = 0;
  private hardBrakeCount = 0;
  private lastHardBrakeCooldown = 0;
  private redLightViolations = 0;
  private redLightCooldown = 0;
  private signalExpectedCount = 0;
  private signalCorrectCount = 0;
  private checkpointIdx = 0;
  private objectives: LessonObjective[] = [];
  private introFlags = {
    engine: false,
    steer: false,
    gas: false,
    brake: false,
    gear: false,
    signal: false,
    horn: false,
  };
  private startFlags = {
    engine: false,
    gearD: false,
    handbrakeOff: false,
    moved: false,
    stopped: false,
  };
  private reverseFlags = {
    gearR: false,
    usedMirrorOrCam: false,
    reached: false,
  };
  private instructorMessage = 'Selamat datang di Vexel Drive School 3D.';
  private instructorTone: 'info' | 'good' | 'warn' | 'alert' = 'info';
  private messageTimer = 0;
  private evaluation: LessonEvaluation | null = null;
  private redLightAhead = false;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.initScene();
    this.attachEvents();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startLesson('free');
    } else {
      this.setScreen('title');
      this.resetVehicleForLesson('free');
    }

    this.lastTime = performance.now();
    this.emitSnapshot(true);
    this.loop(this.lastTime);
  }

  private detectSoftwareGl(): boolean {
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

  private initScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    this.renderer = renderer;

    renderer.domElement.setAttribute('data-testid', 'game-canvas');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    this.container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9bc4e8);
    scene.fog = new THREE.FogExp2(0xb8d4eb, 0.0048);
    this.scene = scene;

    // Mandatory Studio Environment Map for crisp PBR metal/glass reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(62, width / height, 0.12, 420);
    this.camera = camera;

    // Balanced daylight warm/cool lighting rig (1 shadow-casting directional sun + hemisphere sky/ground)
    const hemi = new THREE.HemisphereLight(0xbde0ff, 0x5c6e4d, 0.92);
    hemi.position.set(0, 80, 0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.85);
    sun.position.set(55, 88, 42);
    sun.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 220;
      sun.shadow.camera.left = -75;
      sun.shadow.camera.right = 75;
      sun.shadow.camera.top = 75;
      sun.shadow.camera.bottom = -75;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
    }
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.35);
    fill.position.set(-45, 25, -50);
    scene.add(fill);

    this.textures = createTextureLibrary(renderer.capabilities.getMaxAnisotropy());

    this.buildWorldGeometry();
    this.carRig = buildPlayerCar(this.textures, this.isSoftwareGl);
    scene.add(this.carRig.root);

    this.setupMirrorTargets();
    this.spawnTraffic();
    this.buildObjectiveMarkers();

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Handle WebGL context loss gracefully
    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
  }

  private setupMirrorTargets(): void {
    const mkTarget = (w: number, h: number) => {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      return rt;
    };
    const centerW = this.isSoftwareGl ? 160 : 256;
    const centerH = this.isSoftwareGl ? 54 : 80;
    const sideW = this.isSoftwareGl ? 120 : 160;
    const sideH = this.isSoftwareGl ? 72 : 96;

    const center = mkTarget(centerW, centerH);
    const left = mkTarget(sideW, sideH);
    const right = mkTarget(sideW, sideH);

    // Horizontally flipped UVs on mirror planes to behave like true mirrors
    const applyMirrorTex = (mesh: THREE.Mesh, tex: THREE.Texture) => {
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      mesh.material = mat;
      const uv = mesh.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setX(i, 1 - uv.getX(i));
      }
      uv.needsUpdate = true;
    };

    applyMirrorTex(this.carRig.mirrorCenterScreen, center.texture);
    applyMirrorTex(this.carRig.mirrorLeftScreen, left.texture);
    applyMirrorTex(this.carRig.mirrorRightScreen, right.texture);

    const camCenter = new THREE.PerspectiveCamera(48, centerW / centerH, 0.2, 180);
    const camLeft = new THREE.PerspectiveCamera(46, sideW / sideH, 0.2, 150);
    const camRight = new THREE.PerspectiveCamera(46, sideW / sideH, 0.2, 150);

    this.mirrors = { center, left, right, camCenter, camLeft, camRight };
  }

  private buildWorldGeometry(): void {
    const scene = this.scene;

    // 1. Deformed outdoor terrain extending far beyond playable roads
    const terrainGeo = new THREE.PlaneGeometry(420, 420, 56, 56);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let h = groundHeightAt(x, z);
      // Push terrain slightly beneath flat roads so roads never z-fight
      if (Math.abs(x) < 120 && Math.abs(z) < 120 && h < 0.05) {
        h = 0;
      }
      pos.setY(i, h);
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.grass,
      roughness: 0.94,
      metalness: 0.0,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    scene.add(terrain);

    // 2. Modular Straight Roads (two-way asphalt with center dashes)
    const roadMatBase = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.asphalt,
      roughness: 0.86,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plainRoadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.asphaltPlain,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.sidewalk,
      roughness: 0.84,
      metalness: 0.02,
    });

    const makeRoadStripZ = (cx: number, zMin: number, zMax: number) => {
      const len = zMax - zMin;
      const mat = roadMatBase.clone();
      const tex = this.textures.asphalt.clone();
      tex.needsUpdate = true;
      tex.repeat.set(1, len / 12);
      mat.map = tex;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, len), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(cx, 0.08, (zMin + zMax) / 2);
      mesh.receiveShadow = true;
      scene.add(mesh);
    };

    const makeRoadStripX = (cz: number, xMin: number, xMax: number) => {
      const len = xMax - xMin;
      const mat = roadMatBase.clone();
      const tex = this.textures.asphalt.clone();
      tex.needsUpdate = true;
      tex.repeat.set(1, len / 12);
      mat.map = tex;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, len), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set((xMin + xMax) / 2, 0.08, cz);
      mesh.receiveShadow = true;
      scene.add(mesh);
    };

    // Vertical roads (split around center roundabout & east hill)
    makeRoadStripZ(-60, -108, 108);
    makeRoadStripZ(0, -108, -ROUNDABOUT_OUTER_R + 1.5);
    makeRoadStripZ(0, ROUNDABOUT_OUTER_R - 1.5, 108);
    makeRoadStripZ(60, -108, HILL_Z_MIN);
    makeRoadStripZ(60, HILL_Z_MAX, 108);

    // Smooth curved Hill/Ramp road ribbon on East Avenue (x = 60, z in [-48, -12])
    const hillSegs = 28;
    const hillLen = HILL_Z_MAX - HILL_Z_MIN;
    const hillGeo = new THREE.PlaneGeometry(ROAD_WIDTH + 0.4, hillLen, 2, hillSegs);
    hillGeo.rotateX(-Math.PI / 2);
    const hPos = hillGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      const lx = hPos.getX(i);
      const lz = hPos.getZ(i) + (HILL_Z_MIN + HILL_Z_MAX) / 2;
      hPos.setY(i, groundHeightAt(60 + lx, lz) + 0.09);
    }
    hillGeo.computeVertexNormals();
    const hillMat = roadMatBase.clone();
    const hillTex = this.textures.asphalt.clone();
    hillTex.needsUpdate = true;
    hillTex.repeat.set(1, hillLen / 12);
    hillMat.map = hillTex;
    const hillMesh = new THREE.Mesh(hillGeo, hillMat);
    hillMesh.position.set(60, 0, (HILL_Z_MIN + HILL_Z_MAX) / 2);
    hillMesh.receiveShadow = true;
    scene.add(hillMesh);

    // Side guardrails along hill slope for visual clarity
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.4 });
    [-HILL_HALF_WIDTH + 2.2, HILL_HALF_WIDTH - 2.2].forEach((offsetX) => {
      for (let z = HILL_Z_MIN + 2; z <= HILL_Z_MAX - 2; z += 4) {
        const y = groundHeightAt(60 + offsetX, z);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.14), railMat);
        post.position.set(60 + offsetX, y + 0.42, z);
        scene.add(post);
      }
    });

    // Horizontal roads (split around roundabout)
    makeRoadStripX(-60, -108, 108);
    makeRoadStripX(0, -108, -ROUNDABOUT_OUTER_R + 1.5);
    makeRoadStripX(0, ROUNDABOUT_OUTER_R - 1.5, 108);
    makeRoadStripX(60, -108, 108);

    // Clean intersection patches (covering overlapping dashes)
    for (const ix of ROAD_XS) {
      for (const iz of ROAD_ZS) {
        if (ix === 0 && iz === 0) continue;
        const patch = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH + 0.2, ROAD_WIDTH + 0.2), plainRoadMat);
        patch.rotation.x = -Math.PI / 2;
        patch.position.set(ix, 0.095, iz);
        patch.receiveShadow = true;
        scene.add(patch);
        this.addCrosswalkStripes(ix, iz);
      }
    }

    // Roundabout ring road + landscaped island + clocktower landmark
    const ringGeo = new THREE.RingGeometry(ROUNDABOUT_INNER_R, ROUNDABOUT_OUTER_R, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, plainRoadMat);
    ring.position.set(ROUNDABOUT_CENTER.x, 0.095, ROUNDABOUT_CENTER.z);
    ring.receiveShadow = true;
    scene.add(ring);

    // Dashed lane guide inside roundabout
    const guideRing = new THREE.RingGeometry(14.1, 14.35, 36);
    guideRing.rotateX(-Math.PI / 2);
    const guideMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide });
    const guideMesh = new THREE.Mesh(guideRing, guideMat);
    guideMesh.position.set(0, 0.11, 0);
    scene.add(guideMesh);

    const islandCurb = new THREE.Mesh(
      new THREE.CylinderGeometry(ROUNDABOUT_INNER_R, ROUNDABOUT_INNER_R + 0.2, 0.36, 32),
      sidewalkMat
    );
    islandCurb.position.set(0, 0.18, 0);
    scene.add(islandCurb);

    const islandGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(ROUNDABOUT_INNER_R - 0.55, ROUNDABOUT_INNER_R - 0.55, 0.38, 32),
      new THREE.MeshStandardMaterial({ color: 0x4d8b46, roughness: 0.92 })
    );
    islandGrass.position.set(0, 0.185, 0);
    scene.add(islandGrass);

    const monument = buildRoundaboutMonument();
    monument.position.set(0, 0.36, 0);
    scene.add(monument);

    // 3. Dedicated Parking Lots (SE Driving School Lot & SW Shop Lot)
    const lotSE = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), plainRoadMat);
    lotSE.rotation.x = -Math.PI / 2;
    lotSE.position.set(30, 0.075, 32);
    lotSE.receiveShadow = true;
    scene.add(lotSE);

    const lotSW = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), plainRoadMat);
    lotSW.rotation.x = -Math.PI / 2;
    lotSW.position.set(-30, 0.075, 32);
    lotSW.receiveShadow = true;
    scene.add(lotSW);

    // Painted white lines for ALL parking bays
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    for (const bay of PARKING_BAYS) {
      this.addPaintedParkingBay(bay, lineMat);
    }

    // Extra visual curb blocks / sidewalks bordering central roads
    const curbGeo = new THREE.BoxGeometry(2.2, SIDEWALK_HEIGHT, 32);
    [
      [-7.4, 36], [7.4, 36], [-7.4, -36], [7.4, -36],
      [-7.4, 86], [7.4, 86], [-7.4, -86], [7.4, -86],
    ].forEach(([sx, sz]) => {
      const m = new THREE.Mesh(curbGeo, sidewalkMat);
      m.position.set(sx, SIDEWALK_HEIGHT / 2, sz);
      m.receiveShadow = true;
      scene.add(m);
    });

    // 4. Buildings with textured facades & distinct roofs
    for (const b of BUILDINGS) {
      const g = new THREE.Group();
      const baseH = groundHeightAt(b.x, b.z);
      const tex = this.textures.buildingFacades[b.style] || this.textures.buildingFacades.office;
      const wallMat = new THREE.MeshStandardMaterial({
        color: b.color,
        map: tex,
        roughness: 0.72,
        metalness: 0.06,
      });
      const roofMat = new THREE.MeshStandardMaterial({ color: b.roofColor, roughness: 0.65, metalness: 0.12 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wallMat);
      body.position.y = b.h / 2;
      body.castShadow = !this.isSoftwareGl;
      body.receiveShadow = true;
      g.add(body);

      if (b.style === 'residential') {
        const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.72, 2.8, 4), roofMat);
        roof.position.y = b.h + 1.4;
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(b.w / Math.max(b.w, b.d), 1, b.d / Math.max(b.w, b.d));
        g.add(roof);
      } else {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.4, 0.55, b.d + 0.4), roofMat);
        parapet.position.y = b.h + 0.27;
        g.add(parapet);
      }

      if (b.style === 'school') {
        // Driving school rooftop sign board
        const signCanvas = document.createElement('canvas');
        signCanvas.width = 512;
        signCanvas.height = 96;
        const sctx = signCanvas.getContext('2d')!;
        sctx.fillStyle = '#0f172a';
        sctx.fillRect(0, 0, 512, 96);
        sctx.fillStyle = '#f59e0b';
        sctx.font = 'bold 40px sans-serif';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText('VEXEL DRIVE SCHOOL', 256, 48);
        const stex = new THREE.CanvasTexture(signCanvas);
        stex.colorSpace = THREE.SRGBColorSpace;
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(10.5, 1.8, 0.35),
          new THREE.MeshBasicMaterial({ map: stex })
        );
        board.position.set(0, b.h + 1.3, b.d / 2 - 0.5);
        g.add(board);
      }

      g.position.set(b.x, baseH, b.z);
      scene.add(g);
    }

    // 5. Static Parked Cars (in parking lots for realistic parking drills)
    for (const pc of STATIC_PARKED_CARS) {
      const built = buildTrafficVehicle('car', pc.color, this.textures.contactShadow);
      built.group.position.set(pc.x, groundHeightAt(pc.x, pc.z), pc.z);
      built.group.rotation.y = pc.heading;
      scene.add(built.group);
    }

    // 6. Instanced Trees (trunk + layered canopy for low draw calls & natural variation!)
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.92 });
    const canopyGeo = new THREE.IcosahedronGeometry(1.7, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, TREE_POSITIONS.length);
    const canopies1 = new THREE.InstancedMesh(canopyGeo, canopyMat, TREE_POSITIONS.length);
    const canopies2 = new THREE.InstancedMesh(canopyGeo, canopyMat, TREE_POSITIONS.length);

    TREE_POSITIONS.forEach((t, i) => {
      const gy = groundHeightAt(t.x, t.z);
      _dummyPos.set(t.x, gy + 1.1 * t.scale, t.z);
      _dummyScale.set(t.scale, t.scale, t.scale);
      _dummyQuat.setFromAxisAngle(_vTmp1.set(0, 1, 0), (i * 1.7) % (Math.PI * 2));
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      trunks.setMatrixAt(i, _dummyMat);

      _dummyPos.set(t.x, gy + 3.1 * t.scale, t.z);
      _dummyScale.set(t.scale * 1.05, t.scale * 1.15, t.scale * 1.05);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      canopies1.setMatrixAt(i, _dummyMat);
      _colorTmp.setHSL(0.28 + ((i * 13) % 10) * 0.008, 0.42, 0.32 + ((i * 7) % 10) * 0.012);
      canopies1.setColorAt(i, _colorTmp);

      _dummyPos.set(t.x, gy + 4.4 * t.scale, t.z);
      _dummyScale.set(t.scale * 0.7, t.scale * 0.78, t.scale * 0.7);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      canopies2.setMatrixAt(i, _dummyMat);
      _colorTmp.setHSL(0.30 + ((i * 11) % 8) * 0.008, 0.46, 0.38 + ((i * 5) % 8) * 0.012);
      canopies2.setColorAt(i, _colorTmp);
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies1.instanceMatrix.needsUpdate = true;
    canopies2.instanceMatrix.needsUpdate = true;
    if (canopies1.instanceColor) canopies1.instanceColor.needsUpdate = true;
    if (canopies2.instanceColor) canopies2.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies1.computeBoundingSphere();
    canopies2.computeBoundingSphere();
    scene.add(trunks, canopies1, canopies2);

    // 7. Instanced Street Lamps
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.8, 6);
    const armGeo = new THREE.BoxGeometry(1.4, 0.09, 0.12);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.38 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
    const bulbGeo = new THREE.BoxGeometry(0.36, 0.08, 0.18);

    const lampPoles = new THREE.InstancedMesh(poleGeo, lampMat, STREET_LAMP_POSITIONS.length);
    const lampArms = new THREE.InstancedMesh(armGeo, lampMat, STREET_LAMP_POSITIONS.length);
    const lampBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, STREET_LAMP_POSITIONS.length);

    STREET_LAMP_POSITIONS.forEach((l, i) => {
      const gy = groundHeightAt(l.x, l.z);
      _dummyQuat.setFromAxisAngle(_vTmp1.set(0, 1, 0), l.rotY);
      _dummyScale.set(1, 1, 1);

      _dummyPos.set(l.x, gy + 2.9, l.z);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      lampPoles.setMatrixAt(i, _dummyMat);

      _vTmp2.set(0.65, 5.75, 0).applyQuaternion(_dummyQuat);
      _dummyPos.set(l.x + _vTmp2.x, gy + _vTmp2.y, l.z + _vTmp2.z);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      lampArms.setMatrixAt(i, _dummyMat);

      _vTmp2.set(1.15, 5.66, 0).applyQuaternion(_dummyQuat);
      _dummyPos.set(l.x + _vTmp2.x, gy + _vTmp2.y, l.z + _vTmp2.z);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      lampBulbs.setMatrixAt(i, _dummyMat);
    });
    lampPoles.computeBoundingSphere();
    lampArms.computeBoundingSphere();
    lampBulbs.computeBoundingSphere();
    scene.add(lampPoles, lampArms, lampBulbs);

    // 8. Traffic Lights (3 colors, live phase switching)
    TRAFFIC_LIGHT_INTERSECTIONS.forEach((inter, idx) => {
      const state: TrafficSignalState = {
        id: inter.id,
        x: inter.x,
        z: inter.z,
        nsPhase: idx % 2 === 0 ? 'green' : 'red',
        ewPhase: idx % 2 === 0 ? 'red' : 'green',
        timer: (idx * 3.5) % 12,
      };
      const pNS1 = buildTrafficLightPole(Math.PI);
      pNS1.group.position.set(inter.x + 7.2, 0, inter.z + 7.2);
      const pNS2 = buildTrafficLightPole(0);
      pNS2.group.position.set(inter.x - 7.2, 0, inter.z - 7.2);
      const pEW1 = buildTrafficLightPole(-Math.PI / 2);
      pEW1.group.position.set(inter.x + 7.2, 0, inter.z - 7.2);
      const pEW2 = buildTrafficLightPole(Math.PI / 2);
      pEW2.group.position.set(inter.x - 7.2, 0, inter.z + 7.2);
      scene.add(pNS1.group, pNS2.group, pEW1.group, pEW2.group);

      this.trafficLights.push({
        state,
        nsRigs: [pNS1, pNS2],
        ewRigs: [pEW1, pEW2],
      });
    });

    // 9. Traffic Signs
    for (const s of TRAFFIC_SIGNS) {
      scene.add(buildTrafficSign(s, this.textures));
    }
  }

  private addCrosswalkStripes(ix: number, iz: number): void {
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide });
    const offsets = [-4.2, -2.5, -0.8, 0.9, 2.6, 4.3];
    for (const off of offsets) {
      // North & South zebra stripes
      const nS = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.2), stripeMat);
      nS.rotation.x = -Math.PI / 2;
      nS.position.set(ix + off, 0.11, iz - 7.6);
      const sS = nS.clone();
      sS.position.set(ix + off, 0.11, iz + 7.6);
      // East & West zebra stripes
      const eS = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.7), stripeMat);
      eS.rotation.x = -Math.PI / 2;
      eS.position.set(ix + 7.6, 0.11, iz + off);
      const wS = eS.clone();
      wS.position.set(ix - 7.6, 0.11, iz + off);
      this.scene.add(nS, sS, eS, wS);
    }
  }

  private addPaintedParkingBay(bay: ParkingBay, lineMat: THREE.MeshBasicMaterial): void {
    const g = new THREE.Group();
    const w = bay.width;
    const l = bay.length;
    const t = 0.14;
    const leftLine = new THREE.Mesh(new THREE.PlaneGeometry(t, l), lineMat);
    leftLine.rotation.x = -Math.PI / 2;
    leftLine.position.set(-w / 2, 0.105, 0);
    const rightLine = leftLine.clone();
    rightLine.position.x = w / 2;
    const endLine = new THREE.Mesh(new THREE.PlaneGeometry(w + t, t), lineMat);
    endLine.rotation.x = -Math.PI / 2;
    endLine.position.set(0, 0.105, -l / 2);
    g.add(leftLine, rightLine, endLine);
    g.position.set(bay.x, 0, bay.z);
    g.rotation.y = bay.heading;
    this.scene.add(g);
  }

  private buildObjectiveMarkers(): void {
    // Checkpoint beacon (amber diamond + ground ring)
    this.targetMarkerGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.3, 28),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.6, roughness: 0.25 })
    );
    beacon.position.y = 3.2;
    this.targetMarkerGroup.add(ring, beacon);
    this.targetMarkerGroup.visible = false;
    this.scene.add(this.targetMarkerGroup);

    // Parking bay highlight frame
    this.parkingHighlightGroup = new THREE.Group();
    const floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 5.6),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })
    );
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.y = 0.125;
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.3, 4),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.set(0, 0.4, -1.6);
    this.parkingHighlightGroup.add(floorGlow, arrow);
    this.parkingHighlightGroup.visible = false;
    this.scene.add(this.parkingHighlightGroup);
  }

  private spawnTraffic(): void {
    const specs: Array<{ kind: TrafficVehicleKind; color: string; route: number; wp: number; spd: number }> = [
      { kind: 'car', color: '#dc2626', route: 0, wp: 0, spd: 9.5 },
      { kind: 'motorcycle', color: '#f59e0b', route: 0, wp: 3, spd: 11.0 },
      { kind: 'bus', color: '#2563eb', route: 0, wp: 6, spd: 8.5 },
      { kind: 'truck', color: '#0f766e', route: 1, wp: 1, spd: 7.8 },
      { kind: 'car', color: '#e2e8f0', route: 1, wp: 4, spd: 10.0 },
      { kind: 'motorcycle', color: '#0ea5e9', route: 1, wp: 7, spd: 11.2 },
      { kind: 'car', color: '#334155', route: 2, wp: 2, spd: 7.5 },
      { kind: 'car', color: '#16a34a', route: 2, wp: 11, spd: 7.8 },
      { kind: 'motorcycle', color: '#e11d48', route: 2, wp: 13, spd: 8.5 },
      { kind: 'car', color: '#64748b', route: 3, wp: 1, spd: 8.2 },
      { kind: 'truck', color: '#b45309', route: 3, wp: 5, spd: 7.0 },
      { kind: 'car', color: '#4f46e5', route: 3, wp: 8, spd: 8.0 },
    ];

    specs.forEach((sp, i) => {
      const route = TRAFFIC_ROUTES[sp.route];
      const node = route[sp.wp % route.length];
      const next = route[(sp.wp + 1) % route.length];
      const heading = Math.atan2(-(next.x - node.x), -(next.z - node.z));
      const built = buildTrafficVehicle(sp.kind, sp.color, this.textures.contactShadow);
      built.group.position.set(node.x, groundHeightAt(node.x, node.z), node.z);
      built.group.rotation.y = heading;
      this.scene.add(built.group);

      this.trafficActors.push({
        id: `ai_${i}`,
        kind: sp.kind,
        routeIndex: sp.route,
        waypointIndex: (sp.wp + 1) % route.length,
        x: node.x,
        y: groundHeightAt(node.x, node.z),
        z: node.z,
        heading,
        speed: sp.spd * 0.6,
        maxSpeed: sp.spd,
        radius: built.radius,
        group: built.group,
        brakeMat: built.brakeMat,
      });
    });
  }

  private attachEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', this.handleResize);
    }
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    // Widen horizontal view comfortably on portrait phones so steering wheel + road + mirrors fit well
    this.camera.fov = w / h < 0.85 ? 74 : 60;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.resetTouchInputs();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.resetTouchInputs();
    }
  };

  private resetTouchInputs(): void {
    this.touchInputs.throttle = 0;
    this.touchInputs.brake = 0;
    this.touchInputs.steerLeft = 0;
    this.touchInputs.steerRight = 0;
    this.touchInputs.handbrake = false;
    this.touchInputs.horn = false;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.screen === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startLesson(this.lessonId);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === 'playing') this.setScreen('paused');
      else if (this.screen === 'paused') this.setScreen('playing');
      return;
    }

    if (code === 'KeyM') {
      this.setSettings({ ...this.settings, audioEnabled: !this.settings.audioEnabled });
      return;
    }

    if (this.screen !== 'playing') return;

    this.audio.unlock();
    const isRepeat = e.repeat;
    this.keys.add(code);

    if (!isRepeat) {
      if (code === 'KeyE') {
        this.shiftNextGear();
      } else if (code === 'Space') {
        this.toggleHandbrake();
      } else if (code === 'KeyI' || code === 'KeyF') {
        this.toggleEngine();
      } else if (code === 'KeyQ') {
        this.setSignal(this.vehicle.signal === 'left' ? 'off' : 'left');
      } else if (code === 'KeyR') {
        this.setSignal(this.vehicle.signal === 'right' ? 'off' : 'right');
      } else if (code === 'KeyL') {
        this.toggleHeadlights();
      } else if (code === 'KeyC') {
        this.cycleCameraMode();
      } else if (code === 'KeyZ') {
        this.setSignal(this.vehicle.signal === 'hazard' ? 'off' : 'hazard');
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  // ---------------- PUBLIC IMPERATIVE ACTIONS ----------------

  public setScreen(screen: GameScreenState): void {
    this.screen = screen;
    document.body.dataset.state = screen;
    if (screen === 'paused' || screen === 'gameover') {
      this.audio.pause();
      this.keys.clear();
      this.resetTouchInputs();
    } else if (screen === 'playing') {
      this.keys.clear();
      this.resetTouchInputs();
      this.handleResize();
    }
    this.emitSnapshot(true);
  }

  public startLesson(id: LessonId): void {
    this.audio.unlock();
    this.lessonId = id;
    this.evaluation = null;
    this.resetVehicleForLesson(id);
    this.setScreen('playing');
  }

  public restartLesson(): void {
    this.startLesson(this.lessonId);
  }

  public resetVehicleForLesson(id: LessonId): void {
    const def = getLessonById(id);
    this.vehicle = createInitialVehicleState(
      def.spawn.x,
      def.spawn.z,
      def.spawn.heading,
      def.spawn.engineOn,
      def.spawn.gear,
      def.spawn.handbrake
    );
    this.cameraMode = 'cockpit';
    this.prevCameraBeforeReverse = 'cockpit';
    this.collisions = 0;
    this.overspeedSeconds = 0;
    this.hardBrakeCount = 0;
    this.redLightViolations = 0;
    this.signalExpectedCount = 0;
    this.signalCorrectCount = 0;
    this.simElapsed = 0;
    this.checkpointIdx = 0;
    this.shakeTrauma = 0;
    this.introFlags = { engine: false, steer: false, gas: false, brake: false, gear: false, signal: false, horn: false };
    this.startFlags = { engine: def.spawn.engineOn, gearD: def.spawn.gear === 'D', handbrakeOff: !def.spawn.handbrake, moved: false, stopped: false };
    this.reverseFlags = { gearR: false, usedMirrorOrCam: false, reached: false };
    this.carRig.updateGearLever(this.vehicle.gear);
    this.refreshObjectives();
    this.syncCarVisuals(0);

    if (id === 'free') {
      this.say('Mode jelajah bebas. Nyalakan mesin, pindah ke D, lepas rem tangan.', 'info', 6);
    } else if (id === 'mode1_intro') {
      this.say('Mode 1: Kenali tombol mesin, setir, gas, rem, transmisi, sein & klakson.', 'info', 6);
    } else if (id === 'mode2_start') {
      this.say('Mode 2: Nyalakan mesin, masukkan D, dan lepas rem tangan.', 'info', 6);
    } else if (id === 'mode3_turn') {
      this.say('Mode 3: Gunakan lampu sein sebelum berbelok di bundaran.', 'info', 6);
    } else if (id === 'mode4_reverse') {
      this.say('Mode 4: Hentikan mobil, pindah ke R, dan pantau spion belakang.', 'info', 6);
    } else if (id.startsWith('mode5_')) {
      this.say(`${def.title}: Arahkan mobil tepat ke dalam kotak hijau, lalu pindah ke P & rem tangan.`, 'info', 6);
    } else if (id === 'mode6_highway') {
      this.say('Mode 6: Patuhi lampu lalu lintas, rambu batas kecepatan, dan gunakan sein.', 'info', 6);
    }
    this.emitSnapshot(true);
  }

  public setTouchInput(field: keyof ControlInputs, value: number | boolean): void {
    this.audio.unlock();
    if (field === 'handbrake' || field === 'horn') {
      this.touchInputs[field] = Boolean(value);
    } else {
      this.touchInputs[field] = Number(value);
    }
  }

  public toggleEngine(): void {
    this.audio.unlock();
    this.vehicle.engineOn = !this.vehicle.engineOn;
    if (this.vehicle.engineOn) {
      this.vehicle.rpm = 900;
      this.introFlags.engine = true;
      this.startFlags.engine = true;
      this.audio.playStarter();
      this.say('Bagus, mesin mobil sudah menyala.', 'good', 3.5);
    } else {
      this.vehicle.rpm = 0;
      this.say('Mesin dimatikan.', 'info', 2.5);
    }
    this.emitSnapshot(true);
  }

  public setGear(target: GearMode): void {
    this.audio.unlock();
    if (target === this.vehicle.gear) return;
    if (!canShiftToGear(target, this.vehicle.speed)) {
      this.audio.playBrakeHint();
      this.say('Hentikan kendaraan terlebih dahulu sebelum pindah ke P atau R.', 'warn', 3);
      return;
    }
    const prev = this.vehicle.gear;
    this.vehicle.gear = target;
    this.carRig.updateGearLever(target);
    this.audio.playGearShift();
    this.introFlags.gear = true;
    if (target === 'D') {
      this.startFlags.gearD = true;
      this.say('Transmisi D aktif. Lepas rem tangan untuk berjalan.', 'good', 3);
    } else if (target === 'R') {
      this.reverseFlags.gearR = true;
      if (this.settings.autoReverseCam && this.cameraMode !== 'rear' && this.cameraMode !== 'exterior') {
        this.prevCameraBeforeReverse = this.cameraMode;
        this.cameraMode = 'rear';
      }
      this.say('Transmisi R aktif. Perhatikan kaca spion dan jarak belakang.', 'info', 4);
    } else if (target === 'P') {
      this.say('Transmisi P (Parkir) terkunci.', 'info', 2.5);
    } else {
      this.say('Transmisi N (Netral).', 'info', 2.5);
    }

    if (prev === 'R' && target !== 'R' && this.settings.autoReverseCam && this.cameraMode === 'rear') {
      this.cameraMode = this.prevCameraBeforeReverse;
    }
    this.emitSnapshot(true);
  }

  public shiftNextGear(): void {
    const target = nextGear(this.vehicle.gear, this.vehicle.speed);
    if (target !== this.vehicle.gear) {
      this.setGear(target);
    } else {
      this.say('Kurangi kecepatan sebelum memindahkan transmisi.', 'warn', 2.5);
    }
  }

  public toggleHandbrake(): void {
    this.audio.unlock();
    this.vehicle.handbrake = !this.vehicle.handbrake;
    this.audio.playGearShift();
    if (!this.vehicle.handbrake) {
      this.startFlags.handbrakeOff = true;
      this.say('Rem tangan dilepas.', 'good', 2.5);
    } else {
      this.say('Rem tangan diaktifkan.', 'info', 2.5);
    }
    this.emitSnapshot(true);
  }

  public setSignal(mode: SignalMode): void {
    this.audio.unlock();
    this.vehicle.signal = mode;
    this.blinkTimer = 0;
    this.blinkOn = mode !== 'off';
    if (mode !== 'off') {
      this.introFlags.signal = true;
      this.audio.playSignalTick(true);
      const label = mode === 'left' ? 'Sein kiri aktif.' : mode === 'right' ? 'Sein kanan aktif.' : 'Lampu hazard aktif.';
      this.say(label, 'info', 2.5);
    }
    this.emitSnapshot(true);
  }

  public toggleHeadlights(): void {
    this.audio.unlock();
    this.vehicle.headlights = !this.vehicle.headlights;
    this.audio.playSignalTick(this.vehicle.headlights);
    this.say(this.vehicle.headlights ? 'Lampu utama menyala.' : 'Lampu utama dimatikan.', 'info', 2.2);
    this.emitSnapshot(true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode === 'rear' || mode === 'exterior') {
      this.reverseFlags.usedMirrorOrCam = true;
    }
    this.emitSnapshot(true);
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['cockpit', 'dashboard', 'rear', 'exterior'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.setCameraMode(next);
  }

  public setSettings(next: UserSettings): void {
    this.settings = next;
    this.audio.setEnabled(next.audioEnabled);
    this.emitSnapshot(true);
  }

  public triggerHornPulse(down: boolean): void {
    this.audio.unlock();
    this.touchInputs.horn = down;
    if (down) {
      this.introFlags.horn = true;
    }
  }

  public say(msg: string, tone: 'info' | 'good' | 'warn' | 'alert' = 'info', duration = 3.5): void {
    this.instructorMessage = msg;
    this.instructorTone = tone;
    this.messageTimer = duration;
  }

  // ---------------- MAIN LOOP ----------------

  private loop = (now: number): void => {
    if (this.disposed) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateTrafficLights(dt);
    this.updateTrafficActors(dt);

    if (this.screen === 'title') {
      this.titleTime += dt;
      this.syncCarVisuals(dt);
      this.updateTitleCamera();
    } else if (this.screen === 'playing') {
      this.stepGameplay(dt);
    }

    this.updateMarkers(dt);
    this.renderFrame();

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepGameplay(dt: number): void {
    this.simElapsed += dt;
    this.lastCollisionCooldown = Math.max(0, this.lastCollisionCooldown - dt);
    this.lastHardBrakeCooldown = Math.max(0, this.lastHardBrakeCooldown - dt);
    this.redLightCooldown = Math.max(0, this.redLightCooldown - dt);
    if (this.messageTimer > 0) this.messageTimer -= dt;

    // Combine keyboard + touch inputs
    const throttle = Math.max(
      this.touchInputs.throttle,
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0
    );
    const brake = Math.max(
      this.touchInputs.brake,
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0
    );
    const steerLeft = Math.max(
      this.touchInputs.steerLeft,
      this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0
    );
    const steerRight = Math.max(
      this.touchInputs.steerRight,
      this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0
    );
    const horn = this.touchInputs.horn || this.keys.has('KeyH');

    this.inputs.throttle = throttle;
    this.inputs.brake = brake;
    this.inputs.steerLeft = steerLeft;
    this.inputs.steerRight = steerRight;
    this.inputs.horn = horn;

    if (steerLeft > 0.1 || steerRight > 0.1) this.introFlags.steer = true;
    if (throttle > 0.2) this.introFlags.gas = true;
    if (brake > 0.2) this.introFlags.brake = true;
    if (horn) this.introFlags.horn = true;

    const dynTraffic = this.trafficActors.map((a) => ({ x: a.x, z: a.z, radius: a.radius }));
    const prevSpeed = this.vehicle.speed;

    const res = stepVehiclePhysics(
      this.vehicle,
      this.inputs,
      dt,
      this.rectColliders,
      this.circleColliders,
      dynTraffic,
      this.settings.steerSensitivity,
      this.simElapsed
    );

    // Collision feedback & penalty
    if (res.collided && this.lastCollisionCooldown <= 0) {
      this.lastCollisionCooldown = 1.0;
      this.collisions++;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55 + res.impactSpeed * 0.04);
      this.audio.playCollision(res.impactSpeed / 12);
      this.say('Hati-hati! Terjadi benturan. Kurangi kecepatan dan perhatikan sekitar.', 'alert', 3.5);
    }

    // Hard braking detection
    const decel = (Math.abs(prevSpeed) - Math.abs(this.vehicle.speed)) / dt;
    if (decel > 8.0 && Math.abs(prevSpeed) > 6 && this.lastHardBrakeCooldown <= 0) {
      this.lastHardBrakeCooldown = 2.0;
      this.hardBrakeCount++;
      this.say('Pengereman mendadak. Injak rem secara halus dan bertahap.', 'warn', 2.8);
    }

    // Speed limit check
    const speedKmh = Math.abs(this.vehicle.speed) * 3.6;
    const limit = getSpeedLimitAt(this.vehicle.x, this.vehicle.z);
    if (speedKmh > limit + 5) {
      this.overspeedSeconds += dt;
      if (this.messageTimer <= 0) {
        this.say(`Kecepatan melebihi batas ${limit} km/jam!`, 'warn', 2.5);
      }
    }

    // Turn signal blinker cycle
    if (this.vehicle.signal !== 'off') {
      this.blinkTimer += dt;
      if (this.blinkTimer >= 0.48) {
        this.blinkTimer = 0;
        this.blinkOn = !this.blinkOn;
        this.audio.playSignalTick(this.blinkOn);
      }
    } else {
      this.blinkOn = false;
    }

    // Red light ahead / violation check
    this.checkTrafficLightCompliance(speedKmh);

    // Camera shake decay
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);

    // Sync audio engine
    this.audio.updateContinuous({
      engineOn: this.vehicle.engineOn,
      rpm: this.vehicle.rpm,
      speedKmh,
      throttle,
      horn,
      braking: this.vehicle.braking,
      gear: this.vehicle.gear,
      rearDistanceM: this.vehicle.rearDistance,
      paused: false,
    });

    // Update car meshes & camera
    this.syncCarVisuals(dt);
    this.updateGameplayCamera(dt);

    // Lesson objective progress
    this.evaluateLessonProgress(speedKmh);

    // Update 3D dashboard gauge canvas at ~15Hz
    this.gaugeAccum += dt;
    if (this.gaugeAccum >= 0.066) {
      this.gaugeAccum = 0;
      this.textures.updateGaugeCluster({
        speedKmh,
        rpm: this.vehicle.rpm,
        fuel: this.vehicle.fuel,
        gear: this.vehicle.gear,
        signal: this.vehicle.signal,
        blinkOn: this.blinkOn,
        headlights: this.vehicle.headlights,
        handbrake: this.vehicle.handbrake,
        engineOn: this.vehicle.engineOn,
      });
    }

    // Throttle React HUD snapshots to ~10Hz
    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.1) {
      this.snapshotAccum = 0;
      this.emitSnapshot(false);
    }
  }

  private checkTrafficLightCompliance(speedKmh: number): void {
    this.redLightAhead = false;
    const fx = -Math.sin(this.vehicle.heading);
    const fz = -Math.cos(this.vehicle.heading);
    const movingNS = Math.abs(fz) > Math.abs(fx);

    for (const tl of this.trafficLights) {
      const dx = tl.state.x - this.vehicle.x;
      const dz = tl.state.z - this.vehicle.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 28) continue;
      const dot = (dx * fx + dz * fz) / (dist || 1);
      if (dot < 0.65) continue;

      const phase = movingNS ? tl.state.nsPhase : tl.state.ewPhase;
      if (phase === 'red') {
        this.redLightAhead = true;
        if (dist < 10.5 && speedKmh > 12 && this.redLightCooldown <= 0) {
          this.redLightCooldown = 5.0;
          this.redLightViolations++;
          this.audio.playChime(false);
          this.say('Pelanggaran! Anda menerobos lampu merah.', 'alert', 3.5);
        }
      }
    }
  }

  private evaluateLessonProgress(speedKmh: number): void {
    const def = getLessonById(this.lessonId);
    if (this.lessonId === 'free') return;

    if (this.lessonId === 'mode1_intro') {
      this.refreshObjectives();
      if (this.objectives.every((o) => o.done)) {
        this.completeLesson(null);
      }
      return;
    }

    if (this.lessonId === 'mode2_start') {
      if (speedKmh > 16) this.startFlags.moved = true;
      const cp = def.checkpoints?.[0];
      if (cp && Math.hypot(this.vehicle.x - cp.x, this.vehicle.z - cp.z) <= cp.radius + 1.5 && speedKmh < 1.2) {
        this.startFlags.stopped = true;
      }
      this.refreshObjectives();
      if (this.startFlags.engine && this.startFlags.gearD && this.startFlags.handbrakeOff && this.startFlags.moved && this.startFlags.stopped) {
        this.completeLesson(null);
      }
      return;
    }

    if (this.lessonId === 'mode4_reverse') {
      if (this.vehicle.gear === 'R' && (this.cameraMode === 'rear' || this.cameraMode === 'cockpit' || this.cameraMode === 'exterior')) {
        if (this.vehicle.speed < -0.5) this.reverseFlags.usedMirrorOrCam = true;
      }
      const cp = def.checkpoints?.[0];
      if (cp && Math.hypot(this.vehicle.x - cp.x, this.vehicle.z - cp.z) <= cp.radius && speedKmh < 2.0) {
        this.reverseFlags.reached = true;
      }
      this.refreshObjectives();
      if (this.reverseFlags.gearR && this.reverseFlags.reached) {
        this.completeLesson(null);
      }
      return;
    }

    // Parking modes (5A-5E)
    if (def.parkingBayId) {
      const bay = PARKING_BAYS.find((b) => b.id === def.parkingBayId);
      if (bay) {
        const acc = evaluateParkingAccuracy(this.vehicle, bay);
        if (acc.inBay && Math.abs(this.vehicle.speed) < 0.35 && this.vehicle.gear === 'P' && this.vehicle.handbrake) {
          this.completeLesson(acc.score);
        } else if (acc.inBay && Math.abs(this.vehicle.speed) < 0.5 && this.messageTimer <= 0) {
          this.say(acc.feedback, 'good', 2.5);
        }
      }
      this.refreshObjectives();
      return;
    }

    // Checkpoint driving modes (Mode 3 & Mode 6)
    if (def.checkpoints && this.checkpointIdx < def.checkpoints.length) {
      const cp = def.checkpoints[this.checkpointIdx];
      const dist = Math.hypot(this.vehicle.x - cp.x, this.vehicle.z - cp.z);
      if (dist <= cp.radius) {
        if (cp.requireSignal) {
          this.signalExpectedCount++;
          if (this.vehicle.signal === cp.requireSignal || this.vehicle.signal === 'hazard') {
            this.signalCorrectCount++;
            this.say('Bagus! Lampu sein aktif saat bermanuver.', 'good', 2.8);
          } else {
            this.say(`Jangan lupa gunakan lampu sein ${cp.requireSignal === 'left' ? 'kiri' : 'kanan'} sebelum berbelok!`, 'warn', 3.5);
          }
        } else {
          this.say('Titik latihan tercapai! Lanjutkan.', 'good', 2.5);
        }
        this.audio.playChime(true);
        this.checkpointIdx++;
        this.refreshObjectives();
        if (this.checkpointIdx >= def.checkpoints.length) {
          this.completeLesson(null);
        }
      }
    }
  }

  private refreshObjectives(): void {
    const def = getLessonById(this.lessonId);
    if (this.lessonId === 'free') {
      this.objectives = [];
    } else if (this.lessonId === 'mode1_intro') {
      this.objectives = [
        { id: 'eng', label: 'Nyalakan mesin mobil', done: this.introFlags.engine },
        { id: 'steer', label: 'Putar setir kiri / kanan', done: this.introFlags.steer },
        { id: 'gear', label: 'Pindahkan tuas transmisi', done: this.introFlags.gear },
        { id: 'sig', label: 'Coba lampu sein', done: this.introFlags.signal },
        { id: 'gas', label: 'Tekan pedal gas & rem', done: this.introFlags.gas && this.introFlags.brake },
        { id: 'horn', label: 'Bunyikan klakson', done: this.introFlags.horn },
      ];
    } else if (this.lessonId === 'mode2_start') {
      this.objectives = [
        { id: 'eng', label: 'Nyalakan mesin', done: this.startFlags.engine },
        { id: 'gear', label: 'Masukkan transmisi D', done: this.startFlags.gearD },
        { id: 'hb', label: 'Lepas rem tangan', done: this.startFlags.handbrakeOff },
        { id: 'mv', label: 'Melaju stabil (>16 km/jam)', done: this.startFlags.moved },
        { id: 'st', label: 'Berhenti halus di titik depan', done: this.startFlags.stopped },
      ];
    } else if (this.lessonId === 'mode4_reverse') {
      this.objectives = [
        { id: 'r', label: 'Masukkan transmisi R (Mundur)', done: this.reverseFlags.gearR },
        { id: 'm', label: 'Mundur perlahan sambil pantau spion', done: this.reverseFlags.usedMirrorOrCam },
        { id: 'reach', label: 'Hentikan mobil di garis belakang', done: this.reverseFlags.reached },
      ];
    } else if (def.parkingBayId) {
      const bay = PARKING_BAYS.find((b) => b.id === def.parkingBayId);
      const acc = bay ? evaluateParkingAccuracy(this.vehicle, bay) : null;
      this.objectives = [
        { id: 'in', label: 'Masukkan mobil ke kotak parkir', done: Boolean(acc?.inBay) },
        { id: 'ang', label: 'Luruskan sudut kendaraan', done: Boolean(acc?.inBay && acc.angleOffsetDeg <= 14) },
        { id: 'p', label: 'Pindah ke P & aktifkan rem tangan', done: Boolean(acc?.inBay && this.vehicle.gear === 'P' && this.vehicle.handbrake) },
      ];
    } else if (def.checkpoints) {
      this.objectives = def.checkpoints.map((cp, idx) => ({
        id: `cp_${idx}`,
        label: cp.label,
        done: idx < this.checkpointIdx,
      }));
    }
  }

  private completeLesson(parkingScore: number | null): void {
    const signalCompliance =
      this.signalExpectedCount > 0
        ? (this.signalCorrectCount / this.signalExpectedCount) * 100
        : this.introFlags.signal
          ? 100
          : 90;
    const evalResult = calculateEvaluation({
      lessonId: this.lessonId,
      durationSec: this.simElapsed,
      collisions: this.collisions,
      signalCompliance,
      redLightViolations: this.redLightViolations,
      overspeedSeconds: this.overspeedSeconds,
      hardBrakeCount: this.hardBrakeCount,
      parkingScore,
    });
    this.evaluation = evalResult;
    saveLessonResult(this.lessonId, evalResult.totalScore, evalResult.passed);
    this.audio.playChime(evalResult.passed);
    this.setScreen('gameover');
  }

  private updateTrafficLights(dt: number): void {
    for (const tl of this.trafficLights) {
      tl.state.timer = (tl.state.timer + dt) % 18;
      const t = tl.state.timer;
      if (t < 7) {
        tl.state.nsPhase = 'green';
        tl.state.ewPhase = 'red';
      } else if (t < 9) {
        tl.state.nsPhase = 'yellow';
        tl.state.ewPhase = 'red';
      } else if (t < 16) {
        tl.state.nsPhase = 'red';
        tl.state.ewPhase = 'green';
      } else {
        tl.state.nsPhase = 'red';
        tl.state.ewPhase = 'yellow';
      }

      const applyPhase = (rigs: TrafficLightRig[], phase: 'green' | 'yellow' | 'red') => {
        for (const r of rigs) {
          r.redMat.emissiveIntensity = phase === 'red' ? 2.4 : 0.08;
          r.yellowMat.emissiveIntensity = phase === 'yellow' ? 2.2 : 0.08;
          r.greenMat.emissiveIntensity = phase === 'green' ? 2.2 : 0.08;
        }
      };
      applyPhase(tl.nsRigs, tl.state.nsPhase);
      applyPhase(tl.ewRigs, tl.state.ewPhase);
    }
  }

  private updateTrafficActors(dt: number): void {
    for (const actor of this.trafficActors) {
      const route = TRAFFIC_ROUTES[actor.routeIndex];
      const target = route[actor.waypointIndex];
      const dx = target.x - actor.x;
      const dz = target.z - actor.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 2.2) {
        actor.waypointIndex = (actor.waypointIndex + 1) % route.length;
      }

      const desiredHeading = Math.atan2(-dx, -dz);
      const diff = normalizeAngle(desiredHeading - actor.heading);
      actor.heading = normalizeAngle(actor.heading + diff * Math.min(1, dt * 4.5));

      let targetSpeed = Math.min(actor.maxSpeed, target.speedLimit);
      let braking = false;

      // Stop at red light ahead
      if (target.stopIntersectionId) {
        const tl = this.trafficLights.find((l) => l.state.id === target.stopIntersectionId);
        if (tl) {
          const movingNS = Math.abs(Math.cos(actor.heading)) > Math.abs(Math.sin(actor.heading));
          const phase = movingNS ? tl.state.nsPhase : tl.state.ewPhase;
          const distInter = Math.hypot(tl.state.x - actor.x, tl.state.z - actor.z);
          if (phase !== 'green' && distInter > 6.5 && distInter < 16.5) {
            targetSpeed = 0;
            braking = true;
          }
        }
      }

      // Check safe following distance to player car & other AI vehicles
      const fx = -Math.sin(actor.heading);
      const fz = -Math.cos(actor.heading);

      const checkAhead = (ox: number, oz: number, otherR: number) => {
        const vx = ox - actor.x;
        const vz = oz - actor.z;
        const d = Math.hypot(vx, vz);
        if (d < 1.0 || d > 13.0) return;
        const fwdDot = (vx * fx + vz * fz) / d;
        if (fwdDot > 0.85 && d < actor.radius + otherR + 5.8) {
          targetSpeed = Math.min(targetSpeed, d < actor.radius + otherR + 3.2 ? 0 : 3.0);
          braking = true;
        }
      };

      checkAhead(this.vehicle.x, this.vehicle.z, 1.35);
      for (const other of this.trafficActors) {
        if (other.id === actor.id) continue;
        checkAhead(other.x, other.z, other.radius);
      }

      const accelRate = targetSpeed < actor.speed ? 7.5 : 3.5;
      actor.speed += Math.sign(targetSpeed - actor.speed) * Math.min(Math.abs(targetSpeed - actor.speed), accelRate * dt);

      actor.x += fx * actor.speed * dt;
      actor.z += fz * actor.speed * dt;
      actor.y = groundHeightAt(actor.x, actor.z);

      actor.group.position.set(actor.x, actor.y, actor.z);
      actor.group.rotation.y = actor.heading;
      actor.group.rotation.x = roadSlopeAlong(actor.x, actor.z, actor.heading);
      actor.brakeMat.emissiveIntensity = braking ? 2.2 : 0.15;
    }
  }

  private syncCarVisuals(dt: number): void {
    const v = this.vehicle;
    this.carRig.root.position.set(v.x, v.y, v.z);
    this.carRig.root.rotation.y = v.heading;
    this.carRig.bodyTilt.position.y = v.bumpOffset;
    this.carRig.bodyTilt.rotation.x = v.pitch;
    this.carRig.bodyTilt.rotation.z = v.roll;

    // Steering wheel rotates counter-clockwise (+Z) when turning left (+steerAngle)
    this.carRig.steeringWheel.rotation.z = v.steerAngle * 3.1;
    // Turn signal stalk tilts down/up with signal
    this.carRig.signalStalk.rotation.z = v.signal === 'left' ? -0.18 : v.signal === 'right' ? 0.18 : 0;

    // Animate gas & brake pedals
    this.carRig.gasPedal.rotation.x = -0.35 - this.inputs.throttle * 0.28;
    this.carRig.brakePedal.rotation.x = -0.35 - this.inputs.brake * 0.26;

    // Front wheel steering & wheel spin
    for (const p of this.carRig.frontWheelPivots) {
      p.rotation.y = v.steerAngle;
    }
    for (const w of this.carRig.wheelMeshes) {
      w.rotation.x = -v.wheelRotation;
    }

    // Brake, reverse, headlight, turn signals
    const blInt = v.braking ? 2.4 : v.headlights ? 0.7 : 0.18;
    for (const m of this.carRig.brakeLights) {
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = blInt;
    }
    const revInt = v.gear === 'R' ? 2.2 : 0;
    for (const m of this.carRig.reverseLights) {
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = revInt;
    }
    const hlInt = v.headlights ? 2.5 : 0.2;
    for (const m of this.carRig.headlightMeshes) {
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = hlInt;
    }
    for (const beam of this.carRig.headlightBeams) {
      beam.intensity = v.headlights ? 38 : 0;
    }

    const leftOn = (v.signal === 'left' || v.signal === 'hazard') && this.blinkOn;
    const rightOn = (v.signal === 'right' || v.signal === 'hazard') && this.blinkOn;
    for (const m of this.carRig.leftSignals) {
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = leftOn ? 2.6 : 0;
    }
    for (const m of this.carRig.rightSignals) {
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = rightOn ? 2.6 : 0;
    }

    // Hide interior roof obstructing exterior camera? Keep cockpit visible in cockpit/dashboard
    this.carRig.cockpitGroup.visible = this.cameraMode === 'cockpit' || this.cameraMode === 'dashboard';
    // Prevent unused dt warning
    void dt;
  }

  private updateTitleCamera(): void {
    const t = this.titleTime * 0.14 + 0.55;
    const radius = 12.5;
    const cx = this.vehicle.x + Math.sin(t) * radius;
    const cz = this.vehicle.z + Math.cos(t) * radius;
    const cy = Math.max(groundHeightAt(cx, cz) + 3.6, 4.4 + Math.sin(t * 1.6) * 0.5);
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.vehicle.x, this.vehicle.y + 1.1, this.vehicle.z - 6.0);
  }

  private updateGameplayCamera(dt: number): void {
    const v = this.vehicle;
    const shakeAmt = this.shakeTrauma * this.shakeTrauma;
    const sx = (Math.random() - 0.5) * shakeAmt * 0.18;
    const sy = (Math.random() - 0.5) * shakeAmt * 0.14;

    if (this.cameraMode === 'cockpit') {
      // First-Person driver head POV inside the cabin!
      const localEye = _vTmp1.set(-0.30, 1.29 + v.bumpOffset * 0.55, 0.14);
      const lookLocal = _vTmp2.set(-0.20, 1.10 + v.pitch * 0.25, -14.0);
      localEye.applyAxisAngle(_dummyPos.set(1, 0, 0), v.pitch * 0.6);
      localEye.applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      lookLocal.applyAxisAngle(_dummyPos.set(1, 0, 0), v.pitch * 0.8);
      lookLocal.applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      this.camera.position.set(v.x + localEye.x + sx, v.y + localEye.y + sy, v.z + localEye.z);
      this.camera.lookAt(v.x + lookLocal.x, v.y + lookLocal.y, v.z + lookLocal.z);
    } else if (this.cameraMode === 'dashboard') {
      // Closer dashboard/hood POV emphasizing steering wheel, gauges & hood edge
      const localEye = _vTmp1.set(-0.24, 1.13 + v.bumpOffset * 0.5, -0.14);
      const lookLocal = _vTmp2.set(-0.22, 0.96, -12.0);
      localEye.applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      lookLocal.applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      this.camera.position.set(v.x + localEye.x + sx, v.y + localEye.y + sy, v.z + localEye.z);
      this.camera.lookAt(v.x + lookLocal.x, v.y + lookLocal.y, v.z + lookLocal.z);
    } else if (this.cameraMode === 'rear') {
      // Rear backup camera
      const eye = _vTmp1.set(0, 1.12, 2.25).applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      const look = _vTmp2.set(0, 0.35, 13.0).applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      this.camera.position.set(v.x + eye.x, v.y + eye.y, v.z + eye.z);
      this.camera.lookAt(v.x + look.x, v.y + look.y, v.z + look.z);
    } else {
      // Exterior chase / parking-helper view (smoothly damped!)
      const eye = _vTmp1.set(0, 5.2, 8.8).applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      const targetPos = _dummyScale.set(v.x + eye.x, v.y + eye.y, v.z + eye.z);
      const damp = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(targetPos, damp);
      this.camera.lookAt(v.x, v.y + 0.9, v.z);
    }
  }

  private updateMarkers(dt: number): void {
    const def = getLessonById(this.lessonId);
    if (this.screen !== 'playing') {
      this.targetMarkerGroup.visible = false;
      this.parkingHighlightGroup.visible = false;
      return;
    }
    if (def.parkingBayId) {
      const bay = PARKING_BAYS.find((b) => b.id === def.parkingBayId);
      if (bay) {
        this.parkingHighlightGroup.visible = true;
        this.parkingHighlightGroup.position.set(bay.x, groundHeightAt(bay.x, bay.z), bay.z);
        this.parkingHighlightGroup.rotation.y = bay.heading;
        this.targetMarkerGroup.visible = false;
        return;
      }
    }
    this.parkingHighlightGroup.visible = false;
    if (def.checkpoints && this.checkpointIdx < def.checkpoints.length) {
      const cp = def.checkpoints[this.checkpointIdx];
      this.targetMarkerGroup.visible = true;
      this.targetMarkerGroup.position.set(cp.x, groundHeightAt(cp.x, cp.z), cp.z);
      const diamond = this.targetMarkerGroup.children[1];
      if (diamond) {
        diamond.rotation.y += dt * 1.8;
        diamond.position.y = 3.0 + Math.sin(this.simElapsed * 3) * 0.35;
      }
    } else {
      this.targetMarkerGroup.visible = false;
    }
  }

  private renderMirrors(): void {
    if (!this.settings.mirrorsVisible || (this.cameraMode !== 'cockpit' && this.cameraMode !== 'dashboard')) {
      return;
    }
    this.mirrorFrameCount++;
    // On software GL, throttle mirror renders to every 3rd frame for smooth interaction while still staying live!
    if (this.isSoftwareGl && this.mirrorFrameCount % 3 !== 1) return;

    const v = this.vehicle;
    const prevTarget = this.renderer.getRenderTarget();
    const prevCockpit = this.carRig.cockpitGroup.visible;
    const prevExt = this.carRig.exteriorGroup.visible;
    this.carRig.cockpitGroup.visible = false;
    this.carRig.exteriorGroup.visible = false;

    const renderMirror = (
      cam: THREE.PerspectiveCamera,
      rt: THREE.WebGLRenderTarget,
      lx: number,
      ly: number,
      lz: number,
      tx: number,
      ty: number,
      tz: number
    ) => {
      _vTmp1.set(lx, ly, lz).applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      _vTmp2.set(tx, ty, tz).applyAxisAngle(_dummyPos.set(0, 1, 0), v.heading);
      cam.position.set(v.x + _vTmp1.x, v.y + _vTmp1.y, v.z + _vTmp1.z);
      cam.lookAt(v.x + _vTmp2.x, v.y + _vTmp2.y, v.z + _vTmp2.z);
      this.renderer.setRenderTarget(rt);
      this.renderer.render(this.scene, cam);
    };

    // Center mirror looks straight behind
    renderMirror(this.mirrors.camCenter, this.mirrors.center, 0, 1.38, 1.2, 0, 1.05, 18);
    if (!this.isSoftwareGl || this.mirrorFrameCount % 6 === 1) {
      renderMirror(this.mirrors.camLeft, this.mirrors.left, -1.04, 1.07, -0.5, -2.8, 0.9, 14);
      renderMirror(this.mirrors.camRight, this.mirrors.right, 1.04, 1.07, -0.5, 2.8, 0.9, 14);
    }

    this.renderer.setRenderTarget(prevTarget);
    this.carRig.cockpitGroup.visible = prevCockpit;
    this.carRig.exteriorGroup.visible = prevExt;
  }

  private renderFrame(): void {
    if (this.screen === 'playing') {
      this.renderMirrors();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private emitSnapshot(force: boolean): void {
    void force;
    const def = getLessonById(this.lessonId);
    const speedKmh = Math.abs(this.vehicle.speed) * 3.6;

    let targetDistanceM: number | null = null;
    let targetDirectionDeg: number | null = null;
    let parkingPreview = null;

    if (def.parkingBayId) {
      const bay = PARKING_BAYS.find((b) => b.id === def.parkingBayId);
      if (bay) {
        parkingPreview = evaluateParkingAccuracy(this.vehicle, bay);
        const dx = bay.x - this.vehicle.x;
        const dz = bay.z - this.vehicle.z;
        targetDistanceM = Math.hypot(dx, dz);
        const absAng = Math.atan2(-dx, -dz);
        targetDirectionDeg = Math.round((normalizeAngle(absAng - this.vehicle.heading) * 180) / Math.PI);
      }
    } else if (def.checkpoints && this.checkpointIdx < def.checkpoints.length) {
      const cp = def.checkpoints[this.checkpointIdx];
      const dx = cp.x - this.vehicle.x;
      const dz = cp.z - this.vehicle.z;
      targetDistanceM = Math.hypot(dx, dz);
      const absAng = Math.atan2(-dx, -dz);
      targetDirectionDeg = Math.round((normalizeAngle(absAng - this.vehicle.heading) * 180) / Math.PI);
    }

    this.onSnapshot({
      screen: this.screen,
      lessonId: this.lessonId,
      lessonTitle: def.title,
      speedKmh: Math.round(speedKmh),
      rpm: Math.round(this.vehicle.rpm),
      fuel: Math.round(this.vehicle.fuel),
      gear: this.vehicle.gear,
      engineOn: this.vehicle.engineOn,
      handbrake: this.vehicle.handbrake,
      signal: this.vehicle.signal,
      blinkOn: this.blinkOn,
      headlights: this.vehicle.headlights,
      braking: this.vehicle.braking,
      cameraMode: this.cameraMode,
      speedLimitKmh: getSpeedLimitAt(this.vehicle.x, this.vehicle.z),
      rearDistanceM: Number(this.vehicle.rearDistance.toFixed(1)),
      frontDistanceM: Number(this.vehicle.frontDistance.toFixed(1)),
      collisions: this.collisions,
      elapsedSec: Math.round(this.simElapsed),
      objectives: this.objectives.map((o) => ({ ...o })),
      instructorMessage: this.instructorMessage,
      instructorTone: this.instructorTone,
      parkingPreview,
      targetDistanceM: targetDistanceM !== null ? Number(targetDistanceM.toFixed(1)) : null,
      targetDirectionDeg,
      redLightAhead: this.redLightAhead,
      evaluation: this.evaluation,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.audio.dispose();
    this.mirrors?.center.dispose();
    this.mirrors?.left.dispose();
    this.mirrors?.right.dispose();
    this.textures?.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement?.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
