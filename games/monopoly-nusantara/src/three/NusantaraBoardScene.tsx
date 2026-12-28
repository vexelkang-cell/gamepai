import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BOARD_TILES } from '../game/boardData';
import type { GameState } from '../game/types';
import {
  BOARD_SIZE,
  BOARD_TOP_Y,
  TILE_TRANSFORMS,
  getBuildingWorldPos,
  getOwnershipBarTransform,
  getPawnWorldPos,
} from './boardLayout';
import {
  createBatikTexture,
  createBoardCenterTexture,
  createContactShadowTexture,
  createDiceFaceTexture,
  createTileTexture,
} from './textures';
import {
  createCloudCluster,
  createJogloHouse,
  createMonasLandmark,
  createNusantaraHotel,
  createPalmTree,
  createPawnMesh,
  createPinisiBoat,
  createVolcano,
} from './models';

export type CameraPreset = 'isometric' | 'top' | 'follow';

export interface ActiveMoveAnim {
  animId: number;
  playerId: string;
  stepsPath: number[];
}

export interface ActiveDiceAnim {
  animId: number;
  values: [number, number];
}

interface Props {
  screenMode: 'title' | 'playing';
  gameState: GameState | null;
  cameraPreset: CameraPreset;
  moveAnim: ActiveMoveAnim | null;
  diceAnim: ActiveDiceAnim | null;
  onTileClick: (tileId: number) => void;
  onMoveAnimComplete?: (animId: number) => void;
  onDiceAnimComplete?: (animId: number) => void;
}

// Reusable scratch objects to prevent GC churn inside animation loop
const _tmpVec = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

// Exact orientation Euler angles so the given face value points UP (+Y)
// BoxGeometry material order: +X (0), -X (1), +Y (2), -Y (3), +Z (4), -Z (5)
// We assign values: +X=2, -X=5, +Y=1, -Y=6, +Z=3, -Z=4
function getDiceTargetEuler(val: number): THREE.Euler {
  switch (val) {
    case 1:
      return new THREE.Euler(0, 0, 0);
    case 2:
      return new THREE.Euler(0, 0, Math.PI / 2);
    case 3:
      return new THREE.Euler(-Math.PI / 2, 0, 0);
    case 4:
      return new THREE.Euler(Math.PI / 2, 0, 0);
    case 5:
      return new THREE.Euler(0, 0, -Math.PI / 2);
    case 6:
      return new THREE.Euler(Math.PI, 0, 0);
    default:
      return new THREE.Euler(0, 0, 0);
  }
}

export const NusantaraBoardScene: React.FC<Props> = ({
  screenMode,
  gameState,
  cameraPreset,
  moveAnim,
  diceAnim,
  onTileClick,
  onMoveAnimComplete,
  onDiceAnimComplete,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Refs synced from props so WebGL scene never unmounts/rebuilds on React updates
  const propsRef = useRef({
    screenMode,
    gameState,
    cameraPreset,
    moveAnim,
    diceAnim,
    onTileClick,
    onMoveAnimComplete,
    onDiceAnimComplete,
  });
  propsRef.current = {
    screenMode,
    gameState,
    cameraPreset,
    moveAnim,
    diceAnim,
    onTileClick,
    onMoveAnimComplete,
    onDiceAnimComplete,
  };

  // Dirty signal for syncing dynamic 3D entities (pawns, buildings, ownership strips)
  const syncTriggerRef = useRef<(() => void) | null>(null);
  const camTransitionRef = useRef<{ active: boolean; preset: CameraPreset }>({
    active: false,
    preset: cameraPreset,
  });

  useEffect(() => {
    syncTriggerRef.current?.();
  }, [gameState, moveAnim, diceAnim, screenMode]);

  useEffect(() => {
    camTransitionRef.current = { active: true, preset: cameraPreset };
  }, [cameraPreset, screenMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL (SwiftShader / llvmpipe / WARP) strictly by GPU string
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Context loss safety
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde8ef);
    scene.fog = new THREE.Fog(0xcde8ef, 78, 175);

    // Studio environment reflection for crisp gold/ceramic speculars
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 180);
    camera.position.set(17, 19, 19);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.22;
    controls.minPolarAngle = 0.12;
    controls.minDistance = 8.5;
    controls.maxDistance = 75;
    controls.target.set(0, 0, 0);
    controls.update();

    const onControlStart = () => {
      camTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Lighting rig: warm tropical sun + cool sky/ground hemisphere + subtle rim
    const hemiLight = new THREE.HemisphereLight(0xd9f2ff, 0x806d4c, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffeed0, 1.38);
    sunLight.position.set(16, 26, 14);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 65;
    const d = 14;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x9bd7ff, 0.55);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    // --- Surrounding Tropical Ocean & Natural Horizon ---
    const oceanGeo = new THREE.PlaneGeometry(180, 180, 1, 1);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x208ca8,
      roughness: 0.34,
      metalness: 0.14,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.9;
    ocean.receiveShadow = true;
    scene.add(ocean);

    // Compact sandy reef terrace hugging the board plinth so turquoise ocean shines around it
    const sandBank = new THREE.Mesh(
      new THREE.CylinderGeometry(12.2, 13.8, 0.72, 24),
      new THREE.MeshStandardMaterial({ color: 0xe3cf99, roughness: 0.92 }),
    );
    sandBank.position.y = -0.58;
    sandBank.receiveShadow = true;
    scene.add(sandBank);

    // --- Board Plinth with Nusantara Batik Frame ---
    const batikTex = createBatikTexture(maxAniso);
    const woodSideMat = new THREE.MeshStandardMaterial({
      map: batikTex,
      roughness: 0.56,
      metalness: 0.12,
    });
    const plinthTopMat = new THREE.MeshStandardMaterial({
      color: 0x4b2e1d,
      roughness: 0.65,
      metalness: 0.08,
    });

    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_SIZE + 0.7, 0.52, BOARD_SIZE + 0.7),
      [woodSideMat, woodSideMat, plinthTopMat, plinthTopMat, woodSideMat, woodSideMat],
    );
    boardFrame.position.y = 0.02;
    boardFrame.castShadow = true;
    boardFrame.receiveShadow = true;
    scene.add(boardFrame);

    // Center Nusantara Archipelago Map Basin
    const centerMapTex = createBoardCenterTexture(maxAniso);
    const centerSize = BOARD_SIZE - 2 * 2.6 - 0.04;
    const centerPlane = new THREE.Mesh(
      new THREE.BoxGeometry(centerSize, 0.08, centerSize),
      new THREE.MeshStandardMaterial({
        map: centerMapTex,
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.05,
      }),
    );
    centerPlane.position.y = BOARD_TOP_Y - 0.02;
    centerPlane.receiveShadow = true;
    scene.add(centerPlane);

    // --- Inner Island Landmarks & Scenery ---
    const islandDecor = new THREE.Group();
    islandDecor.position.y = BOARD_TOP_Y + 0.02;
    scene.add(islandDecor);

    const monas = createMonasLandmark();
    monas.position.set(0, 0, -0.4);
    monas.scale.setScalar(0.88);
    islandDecor.add(monas);

    const volcanoWest = createVolcano(1.35, 1.85);
    volcanoWest.position.set(-3.35, 0, -2.6);
    islandDecor.add(volcanoWest);

    const volcanoEast = createVolcano(1.15, 1.45);
    volcanoEast.position.set(3.45, 0, -2.35);
    islandDecor.add(volcanoEast);

    // Terraced green sawah hills
    const sawahMat1 = new THREE.MeshStandardMaterial({ color: 0x6cb859, roughness: 0.88 });
    const sawahMat2 = new THREE.MeshStandardMaterial({ color: 0x89cc62, roughness: 0.86 });
    const hill1 = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.9, 0.24, 7), sawahMat1);
    hill1.position.set(-3.1, 0.12, 2.3);
    hill1.receiveShadow = true;
    islandDecor.add(hill1);
    const hill1b = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 0.18, 7), sawahMat2);
    hill1b.position.set(-3.1, 0.31, 2.3);
    islandDecor.add(hill1b);

    const hill2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.65, 0.2, 7), sawahMat1);
    hill2.position.set(3.3, 0.1, 2.5);
    hill2.receiveShadow = true;
    islandDecor.add(hill2);

    // Palm trees around inner island & outer sandy beach
    const palmSpots: [number, number, number][] = [
      [-4.2, -1.0, 0.72],
      [-2.1, -3.5, 0.65],
      [2.2, -3.4, 0.68],
      [4.1, -0.7, 0.62],
      [-4.0, 3.2, 0.72],
      [4.2, 3.1, 0.68],
      [-1.9, 3.4, 0.58],
    ];
    for (const [px, pz, sc] of palmSpots) {
      const palm = createPalmTree(sc);
      palm.position.set(px, 0, pz);
      palm.rotation.y = px * 1.7 + pz;
      islandDecor.add(palm);
    }

    const outerPalms: [number, number, number][] = [
      [-10.1, -9.8, 1.0],
      [10.2, -9.7, 0.95],
      [-10.2, 9.8, 0.9],
      [10.3, 10.1, 0.95],
      [-10.8, 2.2, 0.85],
      [10.8, -2.2, 0.85],
    ];
    for (const [px, pz, sc] of outerPalms) {
      const palm = createPalmTree(sc);
      palm.position.set(px, -0.22, pz);
      palm.rotation.y = px * 0.9;
      scene.add(palm);
    }

    // Bobbing Pinisi boat cruising outside the board
    const pinisiBoat = createPinisiBoat();
    pinisiBoat.position.set(14.5, -0.82, 8.5);
    scene.add(pinisiBoat);

    // Clouds drifting gracefully around horizon
    const clouds: { group: THREE.Group; speed: number; angle: number; radius: number; y: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const c = createCloudCluster();
      const angle = (i / 6) * Math.PI * 2;
      const radius = 20 + (i % 3) * 4.5;
      const y = 7.5 + (i % 2) * 2.4;
      c.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      c.scale.setScalar(0.9 + (i % 3) * 0.25);
      scene.add(c);
      clouds.push({ group: c, speed: 0.03 + (i % 3) * 0.012, angle, radius, y });
    }

    // --- Dice Tray & Two 3D Dice ---
    const diceTray = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: 0x5f3a22, roughness: 0.68, metalness: 0.08 }),
    );
    diceTray.position.set(0, BOARD_TOP_Y + 0.07, 2.35);
    diceTray.receiveShadow = true;
    scene.add(diceTray);

    const diceFelt = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.04, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f6b63, roughness: 0.95 }),
    );
    diceFelt.position.set(0, BOARD_TOP_Y + 0.145, 2.35);
    diceFelt.receiveShadow = true;
    scene.add(diceFelt);

    const diceFaceOrder = [2, 5, 1, 6, 3, 4]; // +X,-X,+Y,-Y,+Z,-Z
    const diceMats = diceFaceOrder.map(
      (v) =>
        new THREE.MeshStandardMaterial({
          map: createDiceFaceTexture(v, maxAniso),
          color: 0xffffff,
          roughness: 0.34,
          metalness: 0.06,
        }),
    );
    const dieGeo = new THREE.BoxGeometry(0.68, 0.68, 0.68);
    const die1 = new THREE.Mesh(dieGeo, diceMats);
    const die2 = new THREE.Mesh(dieGeo, diceMats);
    die1.castShadow = true;
    die2.castShadow = true;
    die1.position.set(-0.56, BOARD_TOP_Y + 0.5, 2.35);
    die2.position.set(0.56, BOARD_TOP_Y + 0.5, 2.35);
    scene.add(die1, die2);

    // --- 40 Interactive Board Tiles ---
    const tileMeshes: THREE.Mesh[] = [];
    const tileTextures: THREE.CanvasTexture[] = [];
    const tileHighlightMat = new THREE.MeshBasicMaterial({
      color: 0xf3c654,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const activeTileRing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 2.75),
      tileHighlightMat,
    );
    activeTileRing.rotation.x = -Math.PI / 2;
    activeTileRing.position.y = BOARD_TOP_Y + 0.032;
    scene.add(activeTileRing);

    const tileBaseMat = new THREE.MeshStandardMaterial({
      color: 0xe6dcc5,
      roughness: 0.72,
      metalness: 0.04,
    });

    for (const tile of BOARD_TILES) {
      const tr = TILE_TRANSFORMS[tile.id];
      const tex = createTileTexture(tile, maxAniso);
      tileTextures.push(tex);
      const topMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: 0xffffff,
        roughness: 0.68,
        metalness: 0.02,
      });
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(tr.width - 0.04, 0.05, tr.depth - 0.04),
        [tileBaseMat, tileBaseMat, topMat, tileBaseMat, tileBaseMat, tileBaseMat],
      );
      mesh.position.set(tr.x, BOARD_TOP_Y, tr.z);
      mesh.rotation.y = tr.rotY;
      mesh.receiveShadow = true;
      mesh.userData = { tileId: tile.id };
      scene.add(mesh);
      tileMeshes.push(mesh);
    }

    // --- Dynamic Groups for Ownership Bars, Buildings & Pawns ---
    const ownershipGroup = new THREE.Group();
    const buildingsGroup = new THREE.Group();
    const pawnsGroup = new THREE.Group();
    scene.add(ownershipGroup, buildingsGroup, pawnsGroup);

    const shadowTex = createContactShadowTexture();
    const pawnEntries = new Map<
      string,
      {
        mesh: THREE.Group;
        avatar: string;
        color: string;
        displayTile: number;
      }
    >();
    const buildingCache = new Map<string, THREE.Group>();
    const ownerBarCache = new Map<number, { ownerId: string; mortgaged: boolean; mesh: THREE.Mesh }>();

    // Runtime animation state
    let activeMoveState: {
      animId: number;
      playerId: string;
      steps: number[];
      stepIdx: number;
      progress: number;
      fromPos: THREE.Vector3;
      toPos: THREE.Vector3;
    } | null = null;
    let lastHandledMoveId = -1;

    let activeDiceState: {
      animId: number;
      elapsed: number;
      duration: number;
      values: [number, number];
      startRot1: THREE.Euler;
      startRot2: THREE.Euler;
    } | null = null;
    let lastHandledDiceId = -1;

    const syncSceneFromState = () => {
      const gs = propsRef.current.gameState;

      // Sync ownership bars & buildings
      if (!gs) {
        // Show sample decorative Joglo houses on title screen for vibrancy
        if (buildingsGroup.children.length === 0) {
          [
            { id: 39, color: '#d13c34', houses: 5 },
            { id: 37, color: '#d13c34', houses: 2 },
            { id: 24, color: '#2364aa', houses: 3 },
            { id: 34, color: '#188663', houses: 5 },
            { id: 9, color: '#d49a20', houses: 2 },
          ].forEach((demo) => {
            const isHotel = demo.houses >= 5;
            const count = isHotel ? 1 : demo.houses;
            for (let i = 0; i < count; i++) {
              const g = isHotel ? createNusantaraHotel(demo.color) : createJogloHouse(demo.color);
              const bp = getBuildingWorldPos(demo.id, i, isHotel);
              g.position.set(bp.x, bp.y, bp.z);
              g.rotation.y = bp.rotY;
              g.userData.isDemo = true;
              buildingsGroup.add(g);
            }
          });
        }
        return;
      }

      // Remove demo buildings once real game starts
      for (let i = buildingsGroup.children.length - 1; i >= 0; i--) {
        if (buildingsGroup.children[i].userData.isDemo) {
          buildingsGroup.remove(buildingsGroup.children[i]);
        }
      }

      const playerColorMap = new Map(gs.players.map((p) => [p.id, p.color]));

      // Sync ownership bars
      for (const [tileIdStr, prop] of Object.entries(gs.properties)) {
        const tileId = Number(tileIdStr);
        const existing = ownerBarCache.get(tileId);
        if (!prop.ownerId) {
          if (existing) {
            ownershipGroup.remove(existing.mesh);
            ownerBarCache.delete(tileId);
          }
        } else {
          if (!existing || existing.ownerId !== prop.ownerId || existing.mortgaged !== prop.mortgaged) {
            if (existing) ownershipGroup.remove(existing.mesh);
            const tr = getOwnershipBarTransform(tileId);
            const barMat = new THREE.MeshStandardMaterial({
              color: new THREE.Color(prop.mortgaged ? '#8b8d8a' : (playerColorMap.get(prop.ownerId) ?? '#888')),
              roughness: prop.mortgaged ? 0.9 : 0.35,
              metalness: prop.mortgaged ? 0.0 : 0.2,
            });
            const bar = new THREE.Mesh(new THREE.BoxGeometry(tr.width, 0.06, 0.2), barMat);
            bar.position.set(tr.x, tr.y, tr.z);
            bar.rotation.y = tr.rotY;
            ownershipGroup.add(bar);
            ownerBarCache.set(tileId, { ownerId: prop.ownerId, mortgaged: prop.mortgaged, mesh: bar });
          }
        }

        // Sync houses / hotels
        const expectedCount = prop.ownerId ? (prop.houses >= 5 ? 1 : prop.houses) : 0;
        const isHotel = prop.houses >= 5;
        const cacheKey = `${tileId}`;
        const prevKey = buildingsGroup.userData[cacheKey];
        const nextKey = `${prop.ownerId ?? 'none'}_${prop.houses}`;
        if (prevKey !== nextKey) {
          // remove old meshes for this tileId
          for (const [k, g] of Array.from(buildingCache.entries())) {
            if (k.startsWith(`${tileId}:`)) {
              buildingsGroup.remove(g);
              buildingCache.delete(k);
            }
          }
          if (prop.ownerId && expectedCount > 0) {
            const pColor = playerColorMap.get(prop.ownerId) ?? '#188663';
            for (let i = 0; i < expectedCount; i++) {
              const bMesh = isHotel ? createNusantaraHotel(pColor) : createJogloHouse(pColor);
              const bp = getBuildingWorldPos(tileId, i, isHotel);
              bMesh.position.set(bp.x, bp.y, bp.z);
              bMesh.rotation.y = bp.rotY;
              buildingsGroup.add(bMesh);
              buildingCache.set(`${tileId}:${i}`, bMesh);
            }
          }
          buildingsGroup.userData[cacheKey] = nextKey;
        }
      }

      // Sync players' pawns
      const aliveIds = new Set(gs.players.map((p) => p.id));
      for (const [pid, entry] of Array.from(pawnEntries.entries())) {
        if (!aliveIds.has(pid)) {
          pawnsGroup.remove(entry.mesh);
          pawnEntries.delete(pid);
        }
      }

      gs.players.forEach((p, idx) => {
        let entry = pawnEntries.get(p.id);
        if (!entry || entry.avatar !== p.avatar || entry.color !== p.color) {
          if (entry) pawnsGroup.remove(entry.mesh);
          const mesh = createPawnMesh(p.avatar, p.color, shadowTex);
          const pos = getPawnWorldPos(p.position, idx, p.inJail);
          mesh.position.set(pos.x, pos.y, pos.z);
          pawnsGroup.add(mesh);
          entry = { mesh, avatar: p.avatar, color: p.color, displayTile: p.position };
          pawnEntries.set(p.id, entry);
        }
        entry.mesh.visible = !p.bankrupt;

        // Update position only if not currently animating this pawn
        if (!activeMoveState || activeMoveState.playerId !== p.id) {
          const isPendingThisMove =
            propsRef.current.moveAnim &&
            propsRef.current.moveAnim.playerId === p.id &&
            propsRef.current.moveAnim.animId !== lastHandledMoveId;
          if (!isPendingThisMove) {
            const pos = getPawnWorldPos(p.position, idx, p.inJail);
            entry.mesh.position.set(pos.x, pos.y, pos.z);
            entry.displayTile = p.position;
          }
        }
      });

      // Position active player tile highlight ring
      const curPlayer = gs.players[gs.currentPlayerIndex];
      if (curPlayer && !curPlayer.bankrupt && propsRef.current.screenMode === 'playing') {
        const tr = TILE_TRANSFORMS[curPlayer.position];
        activeTileRing.position.set(tr.x, BOARD_TOP_Y + 0.032, tr.z);
        activeTileRing.rotation.z = tr.rotY;
        const scaleX = tr.side === 'corner' ? 1.65 : 1.0;
        activeTileRing.scale.set(scaleX, 1, 1);
        tileHighlightMat.color.set(curPlayer.color);
        tileHighlightMat.opacity = 0.28;
      } else {
        tileHighlightMat.opacity = 0;
      }

      // Check new move animation trigger
      const mv = propsRef.current.moveAnim;
      if (mv && mv.animId !== lastHandledMoveId) {
        lastHandledMoveId = mv.animId;
        const pIdx = gs.players.findIndex((p) => p.id === mv.playerId);
        const entry = pawnEntries.get(mv.playerId);
        if (entry && pIdx >= 0 && mv.stepsPath.length > 0) {
          const firstTarget = getPawnWorldPos(mv.stepsPath[0], pIdx, false);
          activeMoveState = {
            animId: mv.animId,
            playerId: mv.playerId,
            steps: mv.stepsPath,
            stepIdx: 0,
            progress: 0,
            fromPos: entry.mesh.position.clone(),
            toPos: new THREE.Vector3(firstTarget.x, firstTarget.y, firstTarget.z),
          };
        } else {
          propsRef.current.onMoveAnimComplete?.(mv.animId);
        }
      }

      // Check new dice animation trigger
      const da = propsRef.current.diceAnim;
      if (da && da.animId !== lastHandledDiceId) {
        lastHandledDiceId = da.animId;
        activeDiceState = {
          animId: da.animId,
          elapsed: 0,
          duration: isSoftwareGl ? 0.5 : 0.9,
          values: da.values,
          startRot1: die1.rotation.clone(),
          startRot2: die2.rotation.clone(),
        };
      } else if (!activeDiceState && gs) {
        die1.rotation.copy(getDiceTargetEuler(gs.lastDice[0]));
        die2.rotation.copy(getDiceTargetEuler(gs.lastDice[1]));
      }
    };

    syncTriggerRef.current = syncSceneFromState;
    syncSceneFromState();

    // Pointer raycasting for clicking board tiles
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (propsRef.current.screenMode !== 'playing') return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // drag/orbit, not click

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(tileMeshes, false);
      if (hits.length > 0) {
        const tileId = hits[0].object.userData.tileId;
        if (typeof tileId === 'number') {
          propsRef.current.onTileClick(tileId);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp responsive sizing
    const resize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      camTransitionRef.current.active = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Pre-warm shaders on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Signal ready for testing
    (window as unknown as Record<string, unknown>).__nusantaraSceneReady = true;

    // Animation loop with software WebGL afterDraw pacing
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 90);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function stepFrame() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.06);
      lastTime = now;
      elapsedTotal += dt;

      // Ambient drifting clouds
      for (const c of clouds) {
        c.angle += c.speed * dt;
        c.group.position.set(Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius);
      }

      // Gentle Pinisi boat cruise around outer island sea
      const boatAngle = elapsedTotal * 0.14;
      pinisiBoat.position.set(
        Math.cos(boatAngle) * 16.5,
        -0.82 + Math.sin(elapsedTotal * 2.2) * 0.06,
        Math.sin(boatAngle) * 16.5,
      );
      pinisiBoat.rotation.y = -boatAngle + Math.PI;
      pinisiBoat.rotation.z = Math.sin(elapsedTotal * 1.6) * 0.04;

      // Camera choreography
      if (propsRef.current.screenMode === 'title') {
        const orbitAngle = elapsedTotal * 0.1 + 0.76;
        const dist = 25.5;
        camera.position.set(
          Math.sin(orbitAngle) * dist,
          17.2 + Math.sin(elapsedTotal * 0.25) * 0.5,
          Math.cos(orbitAngle) * dist,
        );
        camera.lookAt(0, -0.4, 0.8);
      } else if (camTransitionRef.current.active) {
        const preset = camTransitionRef.current.preset;
        const gs = propsRef.current.gameState;
        const curPlayer = gs?.players[gs.currentPlayerIndex];

        if (preset === 'top') {
          _targetPos.set(0, 29, 1.8);
          _targetLook.set(0, 0, 0);
        } else if (preset === 'follow' && curPlayer) {
          const pPos = getPawnWorldPos(curPlayer.position, gs.currentPlayerIndex, curPlayer.inJail);
          const dirX = pPos.x === 0 ? 0.5 : pPos.x;
          const dirZ = pPos.z === 0 ? 0.5 : pPos.z;
          const len = Math.hypot(dirX, dirZ) || 1;
          _targetPos.set(pPos.x + (dirX / len) * 7.5, 9.5, pPos.z + (dirZ / len) * 7.5);
          _targetLook.set(pPos.x, 0.4, pPos.z);
        } else {
          // Adaptive isometric framing so full board sits cleanly inside both desktop HUD & portrait phone
          const aspect = camera.aspect;
          const pull = aspect < 0.7 ? 1.62 : aspect < 1.0 ? 1.35 : aspect < 1.3 ? 1.2 : 1.08;
          _targetPos.set(15.5 * pull, 21.0 * pull, 18.8 * pull);
          _targetLook.set(0, -0.2, 0.4);
        }

        const k = isSoftwareGl ? 1 : 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_targetPos, k);
        controls.target.lerp(_targetLook, k);
        if (camera.position.distanceTo(_targetPos) < 0.08 && controls.target.distanceTo(_targetLook) < 0.08) {
          camTransitionRef.current.active = false;
        }
        controls.update();
      } else {
        controls.update();
      }

      // Active dice tumble animation
      if (activeDiceState) {
        activeDiceState.elapsed += dt;
        const t = Math.min(activeDiceState.elapsed / activeDiceState.duration, 1);
        const easeOut = 1 - Math.pow(1 - t, 3);
        const arc = Math.sin(t * Math.PI) * 2.4 * (1 - t * 0.35);

        die1.position.set(-0.56 + Math.sin(t * 9) * 0.14 * (1 - t), BOARD_TOP_Y + 0.5 + arc, 2.35 + Math.cos(t * 7) * 0.14 * (1 - t));
        die2.position.set(0.56 + Math.cos(t * 8) * 0.14 * (1 - t), BOARD_TOP_Y + 0.5 + arc * 0.92, 2.35 + Math.sin(t * 10) * 0.14 * (1 - t));

        const target1 = getDiceTargetEuler(activeDiceState.values[0]);
        const target2 = getDiceTargetEuler(activeDiceState.values[1]);
        const spins = Math.PI * 4 * (1 - easeOut);
        die1.rotation.set(target1.x + spins, target1.y + spins * 0.7, target1.z);
        die2.rotation.set(target2.x - spins * 0.8, target2.y + spins, target2.z + spins * 0.3);

        if (t >= 1) {
          die1.position.set(-0.56, BOARD_TOP_Y + 0.5, 2.35);
          die2.position.set(0.56, BOARD_TOP_Y + 0.5, 2.35);
          die1.rotation.copy(target1);
          die2.rotation.copy(target2);
          const doneId = activeDiceState.animId;
          activeDiceState = null;
          propsRef.current.onDiceAnimComplete?.(doneId);
        }
      }

      // Active pawn hop animation along stepsPath
      if (activeMoveState) {
        const gs = propsRef.current.gameState;
        const entry = pawnEntries.get(activeMoveState.playerId);
        if (!gs || !entry) {
          const doneId = activeMoveState.animId;
          activeMoveState = null;
          propsRef.current.onMoveAnimComplete?.(doneId);
        } else {
          const stepSpeed = isSoftwareGl ? 6.0 : 5.4;
          activeMoveState.progress += dt * stepSpeed;
          const u = Math.min(activeMoveState.progress, 1);
          _tmpVec.lerpVectors(activeMoveState.fromPos, activeMoveState.toPos, u);
          const hopY = Math.sin(u * Math.PI) * 0.62;
          entry.mesh.position.set(_tmpVec.x, _tmpVec.y + hopY, _tmpVec.z);

          if (u >= 1) {
            activeMoveState.stepIdx += 1;
            if (activeMoveState.stepIdx >= activeMoveState.steps.length) {
              const doneId = activeMoveState.animId;
              activeMoveState = null;
              propsRef.current.onMoveAnimComplete?.(doneId);
            } else {
              const pIdx = gs.players.findIndex((p) => p.id === activeMoveState!.playerId);
              const nextTileId = activeMoveState.steps[activeMoveState.stepIdx];
              const nextPos = getPawnWorldPos(nextTileId, Math.max(0, pIdx), false);
              activeMoveState.fromPos.copy(activeMoveState.toPos);
              activeMoveState.toPos.set(nextPos.x, nextPos.y, nextPos.z);
              activeMoveState.progress = 0;
            }
          }
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(stepFrame);
      } else {
        frameId = requestAnimationFrame(stepFrame);
      }
    }

    frameId = requestAnimationFrame(stepFrame);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      tileTextures.forEach((t) => t.dispose());
      batikTex.dispose();
      centerMapTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="nusantara-3d-canvas"
      className="fixed inset-0 w-full h-full touch-none select-none"
    />
  );
};
