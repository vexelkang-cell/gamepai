import * as THREE from 'three';
import type { GameTextureSet } from './textures';
import type { LevelDef, RuntimeHazardState, RuntimePlatformState } from './types';

export interface BuiltArena {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  waterBaseY: Float32Array;
  platformMeshes: Map<string, THREE.Group>;
  rotatingBeamMeshes: Map<string, THREE.Group>;
  swingingBarMeshes: Map<string, THREE.Group>;
  hammerMeshes: Map<string, THREE.Group>;
  checkpointGateMats: Map<number, THREE.MeshStandardMaterial>;
  spectatorMesh: THREE.InstancedMesh;
  spectatorHeadMesh: THREE.InstancedMesh;
  spectatorBaseMatrices: THREE.Matrix4[];
  spectatorPhases: Float32Array;
  buzzerButton: THREE.Mesh | null;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _tempMat = new THREE.Matrix4();
const _tempPos = new THREE.Vector3();
const _tempScale = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();

export function buildLevelArena(
  level: LevelDef,
  textures: GameTextureSet
): BuiltArena {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const platformMeshes = new Map<string, THREE.Group>();
  const rotatingBeamMeshes = new Map<string, THREE.Group>();
  const swingingBarMeshes = new Map<string, THREE.Group>();
  const hammerMeshes = new Map<string, THREE.Group>();
  const checkpointGateMats = new Map<number, THREE.MeshStandardMaterial>();
  let buzzerButton: THREE.Mesh | null = null;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Shared metallic frame material
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.78,
      roughness: 0.28,
    })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.62,
      roughness: 0.42,
    })
  );
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.hazardStripes,
      color: 0xffffff,
      roughness: 0.6,
      metalness: 0.08,
    })
  );
  const checkerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.checker,
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.05,
    })
  );

  // ===== 1. MASSIVE POOL WATER =====
  const courseSpan = Math.abs(level.finishZ) + 46;
  const poolCenterZ = level.finishZ * 0.5;
  const waterGeo = trackGeo(new THREE.PlaneGeometry(180, courseSpan + 110, 32, 44));
  waterGeo.rotateX(-Math.PI / 2);
  const posAttr = waterGeo.attributes.position as THREE.BufferAttribute;
  const waterBaseY = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    waterBaseY[i] = posAttr.getY(i);
  }

  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.waterCaustics,
      color: new THREE.Color('#ffffff'),
      roughness: 0.34,
      metalness: 0.08,
      transparent: true,
      opacity: 0.92,
    })
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, 0, poolCenterZ);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Pool deep floor below water for rich depth illusion
  const poolFloorGeo = trackGeo(new THREE.PlaneGeometry(190, courseSpan + 120));
  poolFloorGeo.rotateX(-Math.PI / 2);
  const poolFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(level.waterDeepColor),
      roughness: 0.9,
      metalness: 0.0,
    })
  );
  const poolFloor = new THREE.Mesh(poolFloorGeo, poolFloorMat);
  poolFloor.position.set(0, -2.6, poolCenterZ);
  group.add(poolFloor);

  // ===== 2. OUTDOOR STADIUM PERIMETER (Pool Deck, Lane Buoys, Grandstands & Animated Spectators) =====
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82, metalness: 0.02 })
  );
  const curbBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.5, metalness: 0.1 })
  );
  const canopyRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72, metalness: 0.04 })
  );
  const canopyBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.72, metalness: 0.04 })
  );
  const seatMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.02 })
  );

  const arenaHalfW = 19.5;
  const arenaLen = courseSpan + 36;
  const sideDeckGeo = trackGeo(new THREE.BoxGeometry(10, 1.4, arenaLen));
  const curbGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.75, arenaLen));

  for (const side of [-1, 1] as const) {
    const deck = new THREE.Mesh(sideDeckGeo, deckMat);
    deck.position.set(side * (arenaHalfW + 5), 0.3, poolCenterZ);
    deck.receiveShadow = true;
    group.add(deck);

    const curb = new THREE.Mesh(curbGeo, curbBlueMat);
    curb.position.set(side * arenaHalfW, 0.35, poolCenterZ);
    group.add(curb);

    // Tiered grandstand bleachers
    for (let tier = 0; tier < 4; tier++) {
      const standGeo = trackGeo(new THREE.BoxGeometry(2.6, 1.3 + tier * 1.1, arenaLen - 8));
      const stand = new THREE.Mesh(standGeo, seatMat);
      stand.position.set(
        side * (arenaHalfW + 3.2 + tier * 2.3),
        0.9 + (tier * 1.1) * 0.5,
        poolCenterZ
      );
      group.add(stand);
    }

    // Colorful overhead stadium shade canopy supported by steel posts
    const canopyGeo = trackGeo(new THREE.BoxGeometry(10.5, 0.45, arenaLen - 12));
    const canopy = new THREE.Mesh(canopyGeo, side === -1 ? canopyRedMat : canopyBlueMat);
    canopy.position.set(side * (arenaHalfW + 6.8), 10.6, poolCenterZ);
    canopy.rotation.z = side * 0.14;
    group.add(canopy);

    const postGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 10.5, 8));
    const postCount = 6;
    for (let i = 0; i < postCount; i++) {
      const pz = poolCenterZ - arenaLen * 0.42 + (i / (postCount - 1)) * arenaLen * 0.84;
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(side * (arenaHalfW + 10.2), 5.3, pz);
      group.add(post);
    }
  }

  // Far end stadium wall & banner arch behind FINISH
  const backDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(arenaHalfW * 2 + 20, 1.8, 12)),
    deckMat
  );
  backDeck.position.set(0, 0.4, level.finishZ - 22);
  group.add(backDeck);

  // Floating lane buoys flanking the course
  const buoyGeo = trackGeo(new THREE.SphereGeometry(0.42, 10, 8));
  const buoyRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }));
  const buoyWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  for (let z = 6; z >= level.finishZ - 8; z -= 6) {
    for (const side of [-1, 1] as const) {
      const buoy = new THREE.Mesh(buoyGeo, Math.abs(Math.round(z)) % 12 === 0 ? buoyRedMat : buoyWhiteMat);
      buoy.position.set(side * 12.2, 0.05, z);
      group.add(buoy);
    }
  }

  // Instanced cheering spectators (body + head) along both grandstands
  const specCount = 220;
  const specGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.32, 0.95, 7));
  specGeo.translate(0, 0.48, 0);
  const specMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.0 }));
  const spectatorMesh = new THREE.InstancedMesh(specGeo, specMat, specCount);
  spectatorMesh.frustumCulled = false;

  const headGeo = trackGeo(new THREE.SphereGeometry(0.22, 7, 6));
  headGeo.translate(0, 1.15, 0);
  const headMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7, metalness: 0.0 }));
  const spectatorHeadMesh = new THREE.InstancedMesh(headGeo, headMat, specCount);
  spectatorHeadMesh.frustumCulled = false;

  const spectatorBaseMatrices: THREE.Matrix4[] = [];
  const spectatorPhases = new Float32Array(specCount);
  const shirtPalette = [
    0xdc2626, 0xea580c, 0xca8a04, 0x16a34a, 0x0284c7, 0x4f46e5, 0xdb2777, 0xf8fafc,
  ];
  const colorObj = new THREE.Color();

  for (let i = 0; i < specCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tier = i % 4;
    const rowT = ((i * 37) % 100) / 100;
    const sx = side * (arenaHalfW + 3.2 + tier * 2.3 + ((i % 3) - 1) * 0.25);
    const sy = 1.55 + tier * 1.1;
    const sz = poolCenterZ - (arenaLen * 0.44) + rowT * (arenaLen * 0.88);
    const sc = 0.88 + ((i * 13) % 30) / 100;
    _dummy.position.set(sx, sy, sz);
    _dummy.rotation.set(0, side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
    _dummy.scale.set(sc, sc, sc);
    _dummy.updateMatrix();
    spectatorMesh.setMatrixAt(i, _dummy.matrix);
    spectatorHeadMesh.setMatrixAt(i, _dummy.matrix);
    spectatorBaseMatrices.push(_dummy.matrix.clone());
    spectatorPhases[i] = (i * 0.73) % (Math.PI * 2);

    colorObj.setHex(shirtPalette[i % shirtPalette.length]);
    spectatorMesh.setColorAt(i, colorObj);
  }
  spectatorMesh.instanceMatrix.needsUpdate = true;
  spectatorHeadMesh.instanceMatrix.needsUpdate = true;
  if (spectatorMesh.instanceColor) spectatorMesh.instanceColor.needsUpdate = true;
  spectatorMesh.computeBoundingSphere();
  spectatorHeadMesh.computeBoundingSphere();
  group.add(spectatorMesh, spectatorHeadMesh);

  // ===== 3. PLATFORMS (Composite multi-part PBR meshes!) =====
  for (const p of level.platforms) {
    const pGroup = new THREE.Group();
    pGroup.position.set(p.x, p.y, p.z);

    const topMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.gripAlbedo,
        bumpMap: textures.gripBump,
        bumpScale: 0.035,
        color: new THREE.Color(p.color),
        roughness: 0.78,
        metalness: 0.05,
      })
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(p.accentColor ?? '#f8fafc'),
        roughness: 0.42,
        metalness: 0.16,
      })
    );

    if (p.shape === 'cyl') {
      const r = Math.min(p.width, p.depth) * 0.5;
      const body = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(r, r * 0.96, p.height, 24)),
        topMat
      );
      body.position.y = -p.height * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      pGroup.add(body);

      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(r + 0.04, 0.11, 8, 28)),
        trimMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.14;
      pGroup.add(ring);
    } else if (p.shape === 'hex') {
      const r = Math.min(p.width, p.depth) * 0.56;
      const body = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(r, r * 0.92, p.height, 6)),
        topMat
      );
      body.rotation.y = Math.PI / 6;
      body.position.y = -p.height * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      pGroup.add(body);

      const cap = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.14, 6)),
        trimMat
      );
      cap.rotation.y = Math.PI / 6;
      cap.position.y = -0.18;
      pGroup.add(cap);
    } else {
      // Solid painted side base + thin crisp non-stretched grip top slab
      const sideMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(p.color).multiplyScalar(0.84),
          roughness: 0.6,
          metalness: 0.08,
        })
      );
      const body = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(p.width, p.height, p.depth)),
        sideMat
      );
      body.position.y = -p.height * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      pGroup.add(body);

      const topPlate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(p.width - 0.04, 0.06, p.depth - 0.04)),
        topMat
      );
      topPlate.position.y = -0.02;
      topPlate.receiveShadow = true;
      pGroup.add(topPlate);

      // Colored perimeter bumper trim
      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(p.width + 0.16, 0.18, p.depth + 0.16)),
        trimMat
      );
      trim.position.y = -0.18;
      pGroup.add(trim);
    }

    // Steel support pillars anchored into pool floor (skip for moving platforms!)
    if (p.kind !== 'moving_platform') {
      const pillarH = p.y + 2.6;
      const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.24, pillarH, 8));
      const offsets =
        p.width >= 5 || p.depth >= 5
          ? [
              [-p.width * 0.34, -p.depth * 0.34],
              [p.width * 0.34, -p.depth * 0.34],
              [-p.width * 0.34, p.depth * 0.34],
              [p.width * 0.34, p.depth * 0.34],
            ]
          : [[0, 0]];
      for (const [ox, oz] of offsets) {
        const pil = new THREE.Mesh(pillarGeo, darkSteelMat);
        pil.position.set(ox, -p.height * 0.5 - pillarH * 0.5 + 0.3, oz);
        pGroup.add(pil);
      }
    } else {
      // Guide rails in world space under moving platforms
      const railLen = (p.moveAmp ?? 3) * 2 + (p.moveAxis === 'z' ? p.depth : p.width);
      const railGeo =
        p.moveAxis === 'z'
          ? trackGeo(new THREE.BoxGeometry(0.22, 0.18, railLen))
          : trackGeo(new THREE.BoxGeometry(railLen, 0.18, 0.22));
      for (const off of [-1.0, 1.0]) {
        const rail = new THREE.Mesh(railGeo, steelMat);
        if (p.moveAxis === 'z') {
          rail.position.set(p.x + off, p.y - p.height - 0.12, p.z);
        } else {
          rail.position.set(p.x, p.y - p.height - 0.12, p.z + off);
        }
        group.add(rail);
      }
    }

    // Balance Bridge warning center stripe
    if (p.kind === 'balance_bridge') {
      const strip = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.28, 0.03, p.depth - 0.2)),
        hazardMat
      );
      strip.position.y = 0.015;
      pGroup.add(strip);
    }

    // Final Jump launch arrow stripes
    if (p.kind === 'final_jump') {
      const arrowMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        })
      );
      const chev = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.8, 1.5, 3)), arrowMat);
      chev.rotation.x = -Math.PI / 2;
      chev.scale.set(1, 1, 0.08);
      chev.position.set(0, 0.04, -0.5);
      pGroup.add(chev);
    }

    // START Arch & Banner (tall enough to keep course sightline open on desktop & mobile!)
    if (p.kind === 'start') {
      const pillarH = 6.5;
      const pGeo = trackGeo(new THREE.BoxGeometry(0.42, pillarH, 0.42));
      const pL = new THREE.Mesh(pGeo, steelMat);
      const pR = new THREE.Mesh(pGeo, steelMat);
      pL.position.set(-p.width * 0.44, pillarH * 0.5, -p.depth * 0.35);
      pR.position.set(p.width * 0.44, pillarH * 0.5, -p.depth * 0.35);
      pGroup.add(pL, pR);

      const banner = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(p.width * 0.96, 1.5, 0.28)),
        trackMat(new THREE.MeshStandardMaterial({ map: textures.bannerStart, color: 0xffffff, roughness: 0.5 }))
      );
      banner.position.set(0, pillarH - 0.1, -p.depth * 0.35);
      pGroup.add(banner);
    }

    // Checkpoint Arch
    if (p.kind === 'checkpoint' && typeof p.checkpointIndex === 'number') {
      const gateMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xca8a04,
          emissiveIntensity: 0.4,
          roughness: 0.35,
          metalness: 0.2,
        })
      );
      checkpointGateMats.set(p.checkpointIndex, gateMat);
      const cpPillar = trackGeo(new THREE.BoxGeometry(0.32, 4.0, 0.32));
      const left = new THREE.Mesh(cpPillar, steelMat);
      const right = new THREE.Mesh(cpPillar, steelMat);
      left.position.set(-p.width * 0.42, 2.0, 0);
      right.position.set(p.width * 0.42, 2.0, 0);
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(p.width * 0.9, 0.42, 0.38)), gateMat);
      bar.position.set(0, 4.0, 0);
      const padLine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(p.width - 0.4, 0.03, 0.9)), checkerMat);
      padLine.position.set(0, 0.02, 0);
      pGroup.add(left, right, bar, padLine);
    }

    // FINISH Arch, Checkered Line & Glowing Buzzer Podium!
    if (p.kind === 'finish') {
      const finLine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(p.width - 0.3, 0.03, 1.5)), checkerMat);
      finLine.position.set(0, 0.02, 1.4);
      pGroup.add(finLine);

      const archH = 6.2;
      const postGeo = trackGeo(new THREE.BoxGeometry(0.5, archH, 0.5));
      const pL = new THREE.Mesh(postGeo, steelMat);
      const pR = new THREE.Mesh(postGeo, steelMat);
      pL.position.set(-p.width * 0.44, archH * 0.5, -0.8);
      pR.position.set(p.width * 0.44, archH * 0.5, -0.8);
      pGroup.add(pL, pR);

      const banner = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(p.width * 1.0, 1.9, 0.35)),
        trackMat(new THREE.MeshStandardMaterial({ map: textures.bannerFinish, color: 0xffffff, roughness: 0.45 }))
      );
      banner.position.set(0, archH - 0.1, -0.8);
      pGroup.add(banner);

      // Iconic Ninja Warrior red buzzer pedestal
      const ped = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.42, 0.56, 1.25, 12)),
        steelMat
      );
      ped.position.set(0, 0.62, -1.6);
      pGroup.add(ped);

      const btnMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xdc2626,
          emissiveIntensity: 0.9,
          roughness: 0.25,
        })
      );
      buzzerButton = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 16)),
        btnMat
      );
      buzzerButton.position.set(0, 1.32, -1.6);
      pGroup.add(buzzerButton);
    }

    group.add(pGroup);
    platformMeshes.set(p.id, pGroup);
  }

  // ===== 4. ROTATING BEAMS =====
  for (const rb of level.rotatingBeams) {
    const rbGroup = new THREE.Group();
    rbGroup.position.set(rb.x, rb.y, rb.z);

    // Central steel hub
    const hub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.55, 0.65, 1.2, 16)),
      darkSteelMat
    );
    hub.castShadow = true;
    rbGroup.add(hub);

    const cap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }))
    );
    cap.position.y = 0.68;
    rbGroup.add(cap);

    // Arms group (rotates around Y)
    const armsGroup = new THREE.Group();
    const beamMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.hazardStripes,
        color: new THREE.Color(rb.color),
        roughness: 0.5,
        metalness: 0.1,
      })
    );
    const armGeo = trackGeo(new THREE.CylinderGeometry(rb.radius, rb.radius, rb.armLength, 12));
    armGeo.rotateZ(Math.PI / 2);
    const tipGeo = trackGeo(new THREE.SphereGeometry(rb.radius * 1.15, 10, 10));
    const tipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));

    for (let i = 0; i < rb.arms; i++) {
      const a = (i * Math.PI * 2) / rb.arms;
      const armWrap = new THREE.Group();
      armWrap.rotation.y = -a;
      const armMesh = new THREE.Mesh(armGeo, beamMat);
      armMesh.position.x = rb.armLength * 0.5;
      armMesh.castShadow = true;
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.x = rb.armLength;
      armWrap.add(armMesh, tip);
      armsGroup.add(armWrap);
    }
    rbGroup.add(armsGroup);
    group.add(rbGroup);
    rotatingBeamMeshes.set(rb.id, armsGroup);
  }

  // ===== 5. SWINGING BARS =====
  for (const sb of level.swingingBars) {
    // Overhead steel gantry frame
    const frameW = sb.barWidth + 4.4;
    const postH = sb.pivotY + 2.6;
    const postGeo = trackGeo(new THREE.BoxGeometry(0.38, postH, 0.38));
    const pL = new THREE.Mesh(postGeo, steelMat);
    const pR = new THREE.Mesh(postGeo, steelMat);
    pL.position.set(sb.x - frameW * 0.5, sb.pivotY - postH * 0.5, sb.z);
    pR.position.set(sb.x + frameW * 0.5, sb.pivotY - postH * 0.5, sb.z);
    const cross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(frameW + 0.6, 0.42, 0.42)), darkSteelMat);
    cross.position.set(sb.x, sb.pivotY, sb.z);
    group.add(pL, pR, cross);

    // Swinging pendulum bar group pivoted at (x, pivotY, z)
    const swingGroup = new THREE.Group();
    swingGroup.position.set(sb.x, sb.pivotY, sb.z);

    const ropeGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, sb.ropeLength, 6));
    const ropeL = new THREE.Mesh(ropeGeo, darkSteelMat);
    const ropeR = new THREE.Mesh(ropeGeo, darkSteelMat);
    ropeL.position.set(-sb.barWidth * 0.45, -sb.ropeLength * 0.5, 0);
    ropeR.position.set(sb.barWidth * 0.45, -sb.ropeLength * 0.5, 0);

    const barMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(sb.color),
        emissive: new THREE.Color(sb.color),
        emissiveIntensity: 0.25,
        metalness: 0.35,
        roughness: 0.3,
      })
    );
    const barGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, sb.barWidth + 0.4, 12));
    barGeo.rotateZ(Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(0, -sb.ropeLength, 0);
    bar.castShadow = true;

    swingGroup.add(ropeL, ropeR, bar);
    group.add(swingGroup);
    swingingBarMeshes.set(sb.id, swingGroup);
  }

  // ===== 6. GIANT HAMMERS =====
  for (const gh of level.giantHammers) {
    // Support gantry arch over deck
    const archW = 7.4;
    const postH = gh.pivotY + 2.6;
    const postGeo = trackGeo(new THREE.BoxGeometry(0.45, postH, 0.45));
    const pL = new THREE.Mesh(postGeo, darkSteelMat);
    const pR = new THREE.Mesh(postGeo, darkSteelMat);
    pL.position.set(gh.x - archW * 0.5, gh.pivotY - postH * 0.5, gh.z);
    pR.position.set(gh.x + archW * 0.5, gh.pivotY - postH * 0.5, gh.z);
    const cross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(archW + 0.8, 0.5, 0.5)), steelMat);
    cross.position.set(gh.x, gh.pivotY, gh.z);
    group.add(pL, pR, cross);

    // Warning stripe directly on floor under sweep zone
    const warnStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.0, 0.04, gh.headDepth + 0.6)),
      hazardMat
    );
    warnStrip.position.set(gh.x, gh.pivotY - gh.armLength - gh.headHeight * 0.5 - 0.18, gh.z);
    group.add(warnStrip);

    // Swinging hammer pivot
    const hamGroup = new THREE.Group();
    hamGroup.position.set(gh.x, gh.pivotY, gh.z);

    const arm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.16, gh.armLength, 10)),
      steelMat
    );
    arm.position.y = -gh.armLength * 0.5;
    hamGroup.add(arm);

    const headMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(gh.color),
        roughness: 0.45,
        metalness: 0.12,
      })
    );
    const head = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(gh.headWidth, gh.headHeight, gh.headDepth)),
      headMat
    );
    head.position.y = -gh.armLength;
    head.castShadow = true;
    hamGroup.add(head);

    // Padded yellow hammer end caps
    const capGeo = trackGeo(new THREE.BoxGeometry(0.16, gh.headHeight + 0.08, gh.headDepth + 0.08));
    const capL = new THREE.Mesh(capGeo, hazardMat);
    const capR = new THREE.Mesh(capGeo, hazardMat);
    capL.position.set(-gh.headWidth * 0.5, -gh.armLength, 0);
    capR.position.set(gh.headWidth * 0.5, -gh.armLength, 0);
    hamGroup.add(capL, capR);

    group.add(hamGroup);
    hammerMeshes.set(gh.id, hamGroup);
  }

  // ===== 7. CLIMBING WALLS =====
  for (const cw of level.climbingWalls) {
    const h = cw.topY - cw.baseY;
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.climbPanel,
        color: 0xffffff,
        roughness: 0.8,
        metalness: 0.04,
      })
    );
    const wallMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cw.width, h, cw.thickness)),
      wallMat
    );
    wallMesh.position.set(cw.x, cw.baseY + h * 0.5, cw.z - cw.thickness * 0.5);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);

    // Steel side frame & bright yellow top ledge bar
    const frameGeo = trackGeo(new THREE.BoxGeometry(0.28, h + 0.6, cw.thickness + 0.2));
    const fL = new THREE.Mesh(frameGeo, steelMat);
    const fR = new THREE.Mesh(frameGeo, steelMat);
    fL.position.set(cw.x - cw.width * 0.5 - 0.14, cw.baseY + h * 0.5, cw.z - cw.thickness * 0.5);
    fR.position.set(cw.x + cw.width * 0.5 + 0.14, cw.baseY + h * 0.5, cw.z - cw.thickness * 0.5);
    const topBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cw.width + 0.5, 0.22, cw.thickness + 0.3)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }))
    );
    topBar.position.set(cw.x, cw.topY + 0.05, cw.z - cw.thickness * 0.5);
    group.add(fL, fR, topBar);
  }

  return {
    group,
    waterMesh,
    waterBaseY,
    platformMeshes,
    rotatingBeamMeshes,
    swingingBarMeshes,
    hammerMeshes,
    checkpointGateMats,
    spectatorMesh,
    spectatorHeadMesh,
    spectatorBaseMatrices,
    spectatorPhases,
    buzzerButton,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export function animateArenaVisuals(
  arena: BuiltArena,
  level: LevelDef,
  runtimePlatforms: RuntimePlatformState[],
  swingingStates: RuntimeHazardState[],
  hammerStates: RuntimeHazardState[],
  textures: GameTextureSet,
  elapsed: number,
  isSoftwareGl: boolean
): void {
  // Moving platforms sync
  for (const p of runtimePlatforms) {
    const mesh = arena.platformMeshes.get(p.def.id);
    if (mesh) {
      mesh.position.set(p.x, p.y, p.z);
    }
  }

  // Rotating beams
  for (const rb of level.rotatingBeams) {
    const mesh = arena.rotatingBeamMeshes.get(rb.id);
    if (mesh) {
      mesh.rotation.y = -(elapsed * rb.speed + rb.phase);
    }
  }

  // Swinging bars
  for (let i = 0; i < level.swingingBars.length; i++) {
    const def = level.swingingBars[i];
    const st = swingingStates[i];
    const mesh = arena.swingingBarMeshes.get(def.id);
    if (mesh && st) {
      if (def.axis === 'z') {
        mesh.rotation.x = -st.angle;
        mesh.rotation.z = 0;
      } else {
        mesh.rotation.z = st.angle;
        mesh.rotation.x = 0;
      }
    }
  }

  // Giant hammers
  for (let i = 0; i < level.giantHammers.length; i++) {
    const def = level.giantHammers[i];
    const st = hammerStates[i];
    const mesh = arena.hammerMeshes.get(def.id);
    if (mesh && st) {
      mesh.rotation.z = st.angle;
    }
  }

  // Water caustic scroll & gentle vertex wave displacement
  textures.waterCaustics.offset.set(elapsed * 0.035, elapsed * 0.06);
  if (!isSoftwareGl) {
    const pos = arena.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const wave =
        Math.sin(vx * 0.16 + elapsed * 1.9) * 0.13 +
        Math.cos(vz * 0.14 + elapsed * 1.6) * 0.11;
      pos.setY(i, arena.waterBaseY[i] + wave);
    }
    pos.needsUpdate = true;
  }

  // Animated cheering crowd wave (bodies + heads stay locked together)
  for (let i = 0; i < arena.spectatorBaseMatrices.length; i++) {
    const base = arena.spectatorBaseMatrices[i];
    base.decompose(_tempPos, _tempQuat, _tempScale);
    const bounce = Math.max(0, Math.sin(elapsed * 4.5 + arena.spectatorPhases[i])) * 0.18;
    _tempPos.y += bounce;
    _tempMat.compose(_tempPos, _tempQuat, _tempScale);
    arena.spectatorMesh.setMatrixAt(i, _tempMat);
    arena.spectatorHeadMesh.setMatrixAt(i, _tempMat);
  }
  arena.spectatorMesh.instanceMatrix.needsUpdate = true;
  arena.spectatorHeadMesh.instanceMatrix.needsUpdate = true;
}
