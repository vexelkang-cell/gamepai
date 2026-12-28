import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { NinjaAudio } from './audio';
import { applyRadialSensitivity } from './joystick';
import { getLevelById, getTotalCheckpoints, LEVELS } from './levels';
import { createNinjaRig, updateNinjaAnimation, type NinjaRig } from './ninjaMesh';
import {
  computeCourseProgress,
  computeHammerState,
  computeSwingingBarState,
  createInitialPlayerState,
  findHighestSupportBelow,
  PHYSICS,
  respawnPlayerAtCheckpoint,
  stepPlayerSimulation,
  updateRuntimePlatforms,
} from './physics';
import { animateArenaVisuals, buildLevelArena, type BuiltArena } from './sceneBuilder';
import { computeMedal, loadSaveData, persistSaveData, recordLevelCompletion } from './storage';
import { createGameTextures, type GameTextureSet } from './textures';
import type {
  GamePhase,
  GameSettings,
  HudSnapshot,
  InputState,
  LevelDef,
  MedalType,
  PlayerSimState,
  RuntimeHazardState,
  RuntimePlatformState,
  SaveData,
} from './types';

interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

const PARTICLE_COUNT = 96;
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _curLookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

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

export class NinjaGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: GameTextureSet;
  private audio: NinjaAudio;
  private ninja: NinjaRig;
  private arena: BuiltArena | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;

  // Pooled particles + splash ripple ring
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleItem[] = [];
  private particleCursor = 0;
  private rippleRing: THREE.Mesh;
  private rippleScale = 0;
  private rippleAlpha = 0;

  // Simulation state
  private isSoftwareGl: boolean;
  private saveData: SaveData;
  private level: LevelDef;
  private runtimePlatforms: RuntimePlatformState[] = [];
  private swingingStates: RuntimeHazardState[] = [];
  private hammerStates: RuntimeHazardState[] = [];
  private player: PlayerSimState;
  private phase: GamePhase = 'title';
  private elapsed = 0;
  private worldTime = 0;
  private lastFrameTime = 0;
  private frameId = 0;
  private disposed = false;
  private trauma = 0;
  private hitstopTimer = 0;
  private footstepAccum = 0;
  private bannerText = '';
  private bannerId = 0;
  private lastObstacleLabel = '';
  private lastMedal: MedalType = 'none';
  private isNewRecord = false;
  private unlockedNext = false;
  private hudEmitTimer = 0;

  // Input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchGrab = false;
  private touchJumpHeld = false;
  private pendingJumpPress = false;
  private pendingJumpRelease = false;

  // Listeners & callbacks
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onSaveUpdate: (save: SaveData) => void;
  private onTogglePauseKey: () => void;
  private onContextLost: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onHudUpdate: (snap: HudSnapshot) => void;
      onSaveUpdate: (save: SaveData) => void;
      onTogglePauseKey: () => void;
      onContextLost: (lost: boolean) => void;
    }
  ) {
    this.container = container;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onSaveUpdate = callbacks.onSaveUpdate;
    this.onTogglePauseKey = callbacks.onTogglePauseKey;
    this.onContextLost = callbacks.onContextLost;

    this.saveData = loadSaveData();
    this.audio = new NinjaAudio(this.saveData.settings);
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    // WebGL context listeners
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Scene & Camera
    this.scene = new THREE.Scene();
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.1, 320);

    // Studio environment map for crisp metal & water reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Gradient sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#0284c7') },
        bottomColor: { value: new THREE.Color('#bae6fd') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp((vWorldPos.y + 15.0) / 140.0, 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, pow(h, 0.72)), 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(220, 20, 14), this.skyMat);
    this.scene.add(this.skyMesh);

    // Warm/cool championship daylight lighting rig (calibrated for vivid color saturation)
    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0369a1, 0.68);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.38);
    this.sunLight.position.set(28, 48, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 34;
    this.sunLight.shadow.camera.bottom = -34;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-22, 18, -45);
    this.scene.add(rimLight);

    // Procedural textures & Ninja rig
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createGameTextures(maxAniso);
    this.ninja = createNinjaRig(this.textures.contactShadow);
    this.scene.add(this.ninja.root);
    this.scene.add(this.ninja.contactShadow);

    // Pooled InstancedMesh particles (water splash droplets, sparkles, checkpoint burst)
    const pGeo = new THREE.SphereGeometry(0.16, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        gravity: 16,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _tempColor.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Water splash ripple ring
    const ringGeo = new THREE.RingGeometry(0.55, 0.95, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rippleRing = new THREE.Mesh(ringGeo, ringMat);
    this.rippleRing.position.y = 0.08;
    this.scene.add(this.rippleRing);

    // Initialize Level 1
    this.level = getLevelById(1);
    this.player = createInitialPlayerState(this.level);
    this.loadLevel(1);

    // Compile shaders once on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearHeldInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Emit initial state & start loop
    this.syncBodyState();
    this.emitHud(true);
    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.onContextLost(false);
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.clearHeldInputs();
    }
  };

  public clearHeldInputs = () => {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.touchGrab = false;
    this.touchJumpHeld = false;
    this.pendingJumpPress = false;
    this.pendingJumpRelease = false;
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }
    this.audio.unlock();

    if (this.phase === 'playing' && (e.code === 'KeyP' || e.code === 'Escape')) {
      this.onTogglePauseKey();
      return;
    }
    if (e.code === 'KeyC' && !e.repeat) {
      this.cycleCameraMode();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      this.toggleMuteAll();
      return;
    }
    if (e.code === 'KeyR' && !e.repeat && (this.phase === 'playing' || this.phase === 'splashed')) {
      this.restartFromCheckpoint();
      return;
    }

    if (e.code === 'Space' && !e.repeat) {
      this.pendingJumpPress = true;
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space' && this.keys.has('Space')) {
      this.pendingJumpRelease = true;
    }
    this.keys.delete(e.code);
  };

  public loadLevel(levelId: number): void {
    this.level = getLevelById(levelId);
    if (this.arena) {
      this.scene.remove(this.arena.group);
      this.arena.dispose();
    }
    this.arena = buildLevelArena(this.level, this.textures);
    this.scene.add(this.arena.group);

    this.skyMat.uniforms.topColor.value.set(this.level.skyTop);
    this.skyMat.uniforms.bottomColor.value.set(this.level.skyHorizon);
    this.scene.background = new THREE.Color(this.level.skyHorizon);
    this.scene.fog = new THREE.Fog(this.level.fogColor, 58, 210);

    this.runtimePlatforms = this.level.platforms.map((def) => ({
      def,
      x: def.x,
      y: def.y,
      z: def.z,
      dx: 0,
      dy: 0,
      dz: 0,
    }));
    this.swingingStates = this.level.swingingBars.map((def) => computeSwingingBarState(def, 0));
    this.hammerStates = this.level.giantHammers.map((def) => computeHammerState(def, 0));

    this.player = createInitialPlayerState(this.level);
    this.elapsed = 0;
    this.lastObstacleLabel = '';
    this.bannerText = '';
    this.lastMedal = 'none';
    this.isNewRecord = false;
    this.unlockedNext = false;
    this.trauma = 0;
    this.rippleAlpha = 0;
    this.rippleScale = 0;
    this.rippleRing.visible = false;
    this.clearHeldInputs();

    // Reset camera near player behind start
    _curLookTarget.set(this.player.x, this.player.y + 1.5, this.player.z - 5);
    this.camera.position.set(this.player.x, this.player.y + 6.5, this.player.z + 11.5);
    this.camera.lookAt(_curLookTarget);
    updateNinjaAnimation(this.ninja, this.player, 0);
    this.emitHud(true);
  }

  public startGame(levelId?: number): void {
    this.audio.unlock();
    const targetId = levelId ?? this.level.id;
    this.loadLevel(targetId);
    this.phase = 'playing';
    this.syncBodyState();
    this.audio.setMusicActive(true);
    this.triggerBanner('MULAI!');
    this.emitHud(true);
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') {
      this.phase = 'paused';
      this.clearHeldInputs();
      this.audio.setMusicActive(false);
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameTime = performance.now();
      this.audio.setMusicActive(true);
    }
    this.syncBodyState();
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.clearHeldInputs();
    this.audio.setMusicActive(false);
    this.loadLevel(this.level.id);
    this.syncBodyState();
    this.emitHud(true);
  }

  public restartFromCheckpoint(): void {
    this.audio.unlock();
    respawnPlayerAtCheckpoint(this.player);
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.clearHeldInputs();
    this.phase = 'playing';
    this.syncBodyState();
    this.audio.setMusicActive(true);
    if (this.player.checkpointIndex > 0) {
      this.triggerBanner(`Checkpoint ${this.player.checkpointIndex}`);
    } else {
      this.triggerBanner('COBA LAGI!');
    }
    this.emitHud(true);
  }

  public restartLevelFromStart(): void {
    this.startGame(this.level.id);
  }

  public getSettings(): GameSettings {
    return { ...this.saveData.settings };
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.saveData = {
      ...this.saveData,
      settings: {
        ...this.saveData.settings,
        ...partial,
      },
    };
    this.audio.updateSettings(this.saveData.settings);
    persistSaveData(this.saveData);
    this.onSaveUpdate(this.saveData);
  }

  public cycleCameraMode(): void {
    const order: Array<GameSettings['cameraMode']> = ['normal', 'close', 'high'];
    const idx = order.indexOf(this.saveData.settings.cameraMode);
    const next = order[(idx + 1) % order.length];
    this.updateSettings({ cameraMode: next });
    const label = next === 'normal' ? 'Kamera Normal' : next === 'close' ? 'Kamera Dekat' : 'Kamera Tinggi';
    this.triggerBanner(label);
  }

  public toggleMuteAll(): void {
    const currentlyOn = this.saveData.settings.sfxEnabled || this.saveData.settings.musicEnabled;
    this.updateSettings({ sfxEnabled: !currentlyOn, musicEnabled: !currentlyOn });
  }

  public resetProgress(): void {
    localStorage.removeItem('ninja_warrior_water_challenge_v1');
    this.saveData = loadSaveData();
    this.audio.updateSettings(this.saveData.settings);
    this.onSaveUpdate(this.saveData);
    this.loadLevel(1);
  }

  // Mobile touch input setters
  public setTouchJoystick(mx: number, my: number): void {
    if (Math.hypot(mx, my) > 0.02) {
      this.audio.unlock();
    }
    const scaled = applyRadialSensitivity(mx, my, this.saveData.settings.sensitivity);
    this.touchMoveX = scaled.x;
    this.touchMoveY = scaled.y;
  }

  public setTouchSprint(active: boolean): void {
    this.audio.unlock();
    this.touchSprint = active;
  }

  public setTouchGrab(active: boolean): void {
    this.audio.unlock();
    this.touchGrab = active;
  }

  public setTouchJump(down: boolean): void {
    this.audio.unlock();
    if (down && !this.touchJumpHeld) {
      this.pendingJumpPress = true;
    } else if (!down && this.touchJumpHeld) {
      this.pendingJumpRelease = true;
    }
    this.touchJumpHeld = down;
  }

  private triggerBanner(text: string): void {
    this.bannerText = text;
    this.bannerId += 1;
    this.emitHud(true);
  }

  private syncBodyState(): void {
    if (typeof document === 'undefined') return;
    const mapped =
      this.phase === 'splashed' || this.phase === 'victory' ? 'gameover' : this.phase;
    document.body.dataset.state = mapped;
    document.body.dataset.phase = this.phase;
  }

  private buildInputState(): InputState {
    let kbX = 0;
    let kbY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbY -= 1;

    let moveX = kbX + this.touchMoveX;
    let moveY = kbY + this.touchMoveY;
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    const input: InputState = {
      moveX,
      moveY,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint,
      grab: this.keys.has('KeyE') || this.touchGrab,
      jumpHeld: this.keys.has('Space') || this.touchJumpHeld,
      jumpJustPressed: this.pendingJumpPress,
      jumpJustReleased: this.pendingJumpRelease,
    };
    this.pendingJumpPress = false;
    this.pendingJumpRelease = false;
    return input;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
    speed: number,
    upBoost: number,
    gravity: number,
    scale: number
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      const angle = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.8) * speed;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + Math.random() * 0.25;
      p.z = z + (Math.random() - 0.5) * 0.4;
      p.vx = Math.cos(angle) * sp;
      p.vy = upBoost * (0.65 + Math.random() * 0.7);
      p.vz = Math.sin(angle) * sp;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.35;
      p.scale = scale * (0.7 + Math.random() * 0.65);
      p.gravity = gravity;
      p.color.setHex(hexColor);
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      const s = p.scale * t;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Water splash ripple ring
    if (this.rippleAlpha > 0) {
      this.rippleScale += dt * 7.8;
      this.rippleAlpha = Math.max(0, this.rippleAlpha - dt * 1.1);
      this.rippleRing.visible = true;
      this.rippleRing.scale.set(this.rippleScale, this.rippleScale, 1);
      (this.rippleRing.material as THREE.MeshBasicMaterial).opacity = this.rippleAlpha;
    } else {
      this.rippleRing.visible = false;
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      // Dramatic live world flyover framing the sunlit water course & ninja on START
      const t = this.worldTime * 0.24;
      const cx = Math.sin(t) * 14;
      const cz = 14 - (Math.sin(t * 0.5) * 0.5 + 0.5) * 28;
      const cy = 9.5 + Math.cos(t * 0.8) * 1.8;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 2.5, -26);
      return;
    }

    const mode = this.saveData.settings.cameraMode;
    let dist = 9.2;
    let height = 4.9;
    let lookAhead = 5.4;
    if (mode === 'close') {
      dist = 6.8;
      height = 3.6;
      lookAhead = 4.2;
    } else if (mode === 'high') {
      dist = 12.6;
      height = 8.4;
      lookAhead = 6.2;
    }

    if (this.phase === 'victory') {
      const orbit = this.worldTime * 0.8;
      _camTargetPos.set(
        this.player.x + Math.sin(orbit) * 7.2,
        this.player.y + 4.0,
        this.player.z + Math.cos(orbit) * 7.2
      );
      _camLookTarget.set(this.player.x, this.player.y + 1.4, this.player.z);
    } else {
      _camTargetPos.set(this.player.x * 0.85, Math.max(2.8, this.player.y + height), this.player.z + dist);
      _camLookTarget.set(this.player.x, Math.max(1.2, this.player.y + 1.4), this.player.z - lookAhead);
    }

    const damp = 1 - Math.exp(-7.5 * dt);
    this.camera.position.lerp(_camTargetPos, damp);
    _curLookTarget.lerp(_camLookTarget, damp);

    // Subtle sprint FOV kick
    const hSpeed = Math.hypot(this.player.vx, this.player.vz);
    const targetFov = this.phase === 'playing' && hSpeed > 8.5 ? 69 : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Decaying trauma shake
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 2.1);
      const shake = this.trauma * this.trauma * 0.55;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }

    this.camera.lookAt(_curLookTarget);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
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
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    const dt = Math.min(PHYSICS.MAX_DT, rawDt);

    if (this.phase !== 'paused') {
      this.worldTime += dt;
    }

    // Update arena moving obstacles
    if (this.phase !== 'paused') {
      updateRuntimePlatforms(this.runtimePlatforms, this.worldTime);
      for (let i = 0; i < this.level.swingingBars.length; i++) {
        computeSwingingBarState(this.level.swingingBars[i], this.worldTime, this.swingingStates[i]);
      }
      for (let i = 0; i < this.level.giantHammers.length; i++) {
        computeHammerState(this.level.giantHammers[i], this.worldTime, this.hammerStates[i]);
      }
    }

    // Advance player physics when playing
    if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.elapsed += dt;
        const input = this.buildInputState();
        const events = stepPlayerSimulation(
          this.player,
          input,
          dt,
          this.level,
          this.runtimePlatforms,
          this.swingingStates,
          this.hammerStates,
          this.worldTime,
          0
        );

        // Handle audio & visual juice from events
        if (events.jumped) {
          this.audio.playJump(events.boostLaunched);
          this.spawnBurst(this.player.x, this.player.y + 0.1, this.player.z, 6, 0xfef08a, 3.2, 2.2, 10, 0.7);
        }
        if (events.landed) {
          this.audio.playLand();
          this.spawnBurst(this.player.x, this.player.y + 0.08, this.player.z, 5, 0xf8fafc, 2.6, 1.4, 12, 0.65);
        }
        if (events.grabbedBar || events.grabbedWall) {
          this.audio.playGrab();
          this.spawnBurst(this.player.x, this.player.y + 1.2, this.player.z, 5, 0xfacc15, 2.4, 1.6, 8, 0.6);
        }
        if (events.vaultedWall) {
          this.audio.playJump(false);
          this.triggerBanner('Hebat! Dinding Terlewati');
        }
        if (events.hitHazard) {
          this.audio.playHit();
          this.trauma = 0.85;
          this.hitstopTimer = 0.045;
          this.spawnBurst(this.player.x, this.player.y + 1.0, this.player.z, 16, 0xfacc15, 6.2, 4.2, 16, 1.1);
        }
        if (events.checkpointReached !== null) {
          this.audio.playCheckpoint();
          this.triggerBanner(`CHECKPOINT ${events.checkpointReached} AKTIF!`);
          const mat = this.arena?.checkpointGateMats.get(events.checkpointReached);
          if (mat) {
            mat.color.setHex(0x22c55e);
            mat.emissive.setHex(0x16a34a);
            mat.emissiveIntensity = 0.85;
          }
          this.spawnBurst(this.player.x, this.player.y + 1.4, this.player.z, 22, 0x4ade80, 6.5, 5.2, 10, 1.15);
        }
        if (events.obstaclePassedLabel) {
          this.lastObstacleLabel = events.obstaclePassedLabel;
          this.audio.playObstaclePass();
          this.triggerBanner(`Melewati ${events.obstaclePassedLabel}!`);
        }
        if (events.splashed) {
          this.audio.playSplash();
          this.trauma = 0.72;
          this.rippleRing.position.set(this.player.x, 0.08, this.player.z);
          this.rippleScale = 0.6;
          this.rippleAlpha = 0.95;
          this.spawnBurst(this.player.x, 0.15, this.player.z, 30, 0xe0f2fe, 6.8, 7.6, 16, 1.25);
          this.phase = 'splashed';
          this.audio.setMusicActive(false);
          this.syncBodyState();
          this.emitHud(true);
        }
        if (events.finished) {
          this.audio.playVictory();
          this.audio.setMusicActive(false);
          this.lastMedal = computeMedal(this.elapsed, this.level);
          const result = recordLevelCompletion(
            this.saveData,
            this.level.id,
            this.elapsed,
            this.lastMedal,
            LEVELS.length
          );
          this.saveData = result.next;
          this.isNewRecord = result.isNewRecord;
          this.unlockedNext = result.unlockedNext;
          persistSaveData(this.saveData);
          this.onSaveUpdate(this.saveData);
          this.spawnBurst(this.player.x, this.player.y + 2.2, this.player.z, 28, 0xfacc15, 7.5, 7.0, 9, 1.2);
          this.phase = 'victory';
          this.syncBodyState();
          this.emitHud(true);
        }

        // Sync footsteps to movement speed
        const speed = Math.hypot(this.player.vx, this.player.vz);
        if (this.player.grounded && speed > 1.2) {
          this.footstepAccum += speed * dt;
          if (this.footstepAccum >= (speed > 8.5 ? 2.65 : 2.35)) {
            this.footstepAccum = 0;
            this.audio.playFootstep(speed > 8.5);
          }
        }
      }
    }

    // Update contact shadow right beneath player on nearest platform
    const support = findHighestSupportBelow(
      this.player.x,
      this.player.z,
      this.player.y,
      this.runtimePlatforms
    );
    if (support && this.player.y >= support.y - 0.5) {
      const h = Math.max(0, this.player.y - support.y);
      this.ninja.contactShadow.visible = true;
      this.ninja.contactShadow.position.set(this.player.x, support.y + 0.025, this.player.z);
      const s = Math.max(0.42, 1.0 - h * 0.12);
      this.ninja.contactShadow.scale.set(s, s, 1);
      (this.ninja.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.18, 0.56 - h * 0.1);
    } else {
      this.ninja.contactShadow.visible = false;
    }

    // Update shadow camera to follow player smoothly
    this.sunLight.position.set(this.player.x + 26, 46, this.player.z + 20);
    this.sunLight.target.position.set(this.player.x, 1.8, this.player.z - 8);
    this.sunLight.target.updateMatrixWorld();

    // Update visuals
    if (this.arena) {
      animateArenaVisuals(
        this.arena,
        this.level,
        this.runtimePlatforms,
        this.swingingStates,
        this.hammerStates,
        this.textures,
        this.worldTime,
        this.isSoftwareGl
      );
      if (this.arena.buzzerButton) {
        const pulse = 0.65 + Math.sin(this.worldTime * 5) * 0.35;
        (this.arena.buzzerButton.material as THREE.MeshStandardMaterial).emissiveIntensity =
          this.phase === 'victory' ? 1.8 : pulse;
      }
    }

    updateNinjaAnimation(this.ninja, this.player, this.worldTime);
    this.updateParticles(dt);
    this.updateCamera(dt);

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD updates (~10Hz)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.095) {
      this.hudEmitTimer = 0;
      this.emitHud(false);
    }

    this.scheduleNextFrame();
  }

  private emitHud(force: boolean): void {
    if (!force && this.phase === 'paused') return;
    const progress = computeCourseProgress(this.player.z, 1.0, this.level.finishZ);
    const saved = this.saveData.levels[this.level.id];
    const snap: HudSnapshot = {
      phase: this.phase,
      levelId: this.level.id,
      elapsed: this.elapsed,
      progress,
      checkpointIndex: this.player.checkpointIndex,
      totalCheckpoints: getTotalCheckpoints(this.level),
      canGrabHint: this.player.canGrabHint,
      isGrabbing: Boolean(this.player.grabbingBarId || this.player.climbingWallId),
      isSprinting: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint,
      lastObstacleLabel: this.lastObstacleLabel,
      bannerText: this.bannerText,
      bannerId: this.bannerId,
      medal: this.lastMedal,
      bestTime: saved?.bestTime ?? null,
      isNewRecord: this.isNewRecord,
      falls: this.player.falls,
      nextLevelUnlocked: this.unlockedNext,
      hasNextLevel: this.level.id < LEVELS.length,
      speed: Math.hypot(this.player.vx, this.player.vz),
    };
    this.onHudUpdate(snap);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearHeldInputs);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    if (this.arena) this.arena.dispose();
    this.ninja.dispose();
    this.textures.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.rippleRing.geometry.dispose();
    (this.rippleRing.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
