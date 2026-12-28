import * as THREE from 'three';
import { DIAMETER_METERS, PART_MAP } from './catalog';
import { ProceduralTextures } from './materials';
import { PartDefinition, RocketDesign } from './types';

export interface BuiltRocket {
  group: THREE.Group;
  totalHeight: number;
  stageGroups: THREE.Group[]; // index 0 = stage 1 (bottom)
  flameMeshes: Array<{ mesh: THREE.Mesh; inner: THREE.Mesh; stageIdx: number; baseLen: number }>;
  gimbalPivots: Array<{ pivot: THREE.Group; stageIdx: number }>;
  parachuteGroup: THREE.Group | null;
  dispose: () => void;
}

function makeFinShape(span: number, rootH: number, tipH: number, sweep: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(span, -sweep);
  s.lineTo(span, -sweep + tipH);
  s.lineTo(0, rootH);
  s.closePath();
  return s;
}

function buildNoseCone(
  def: PartDefinition,
  rBottom: number,
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  metalMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const h = def.height;
  const pts: THREE.Vector2[] = [];

  if (def.id === 'nose_round') {
    for (let i = 0; i <= 14; i += 1) {
      const t = i / 14;
      const rad = Math.max(0.01, Math.cos(t * Math.PI * 0.5) * rBottom);
      pts.push(new THREE.Vector2(rad, Math.sin(t * Math.PI * 0.5) * h));
    }
  } else if (def.id === 'nose_long') {
    for (let i = 0; i <= 14; i += 1) {
      const t = i / 14;
      const rad = Math.max(0.01, rBottom * Math.pow(1 - t, 0.85));
      pts.push(new THREE.Vector2(rad, t * h));
    }
  } else {
    // Classic ogive sharp cone
    for (let i = 0; i <= 14; i += 1) {
      const t = i / 14;
      const rad = Math.max(0.01, rBottom * (1 - Math.pow(t, 1.35)));
      pts.push(new THREE.Vector2(rad, t * h));
    }
  }

  const cone = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), bodyMat);
  cone.castShadow = true;
  cone.receiveShadow = true;
  g.add(cone);

  // Accent stripe band near base
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(rBottom * 0.96, rBottom * 1.005, h * 0.14, 24),
    accentMat,
  );
  band.position.y = h * 0.08;
  g.add(band);

  // Metallic probe tip for sharp/long cones
  if (def.id !== 'nose_round') {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.055, 0.42, 10), metalMat);
    tip.position.y = h + 0.16;
    g.add(tip);
  }

  return g;
}

function buildEngine(
  def: PartDefinition,
  rBody: number,
  metalMat: THREE.Material,
  darkMetalMat: THREE.Material,
  accentMat: THREE.Material,
  bodyMat: THREE.Material,
  isUpperStage: boolean,
): { group: THREE.Group; pivot: THREE.Group; flame: THREE.Mesh; innerFlame: THREE.Mesh } {
  const g = new THREE.Group();
  const h = def.height;

  // For upper-stage engines, add a sleek interstage shroud skirt so the rocket body stays solid & continuous above decouplers
  if (isUpperStage) {
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 0.985, rBody * 0.985, h * 0.96, 28, 1, true),
      darkMetalMat,
    );
    skirt.position.y = h * 0.48;
    skirt.material = (darkMetalMat as THREE.MeshStandardMaterial).clone();
    skirt.material.side = THREE.DoubleSide;
    g.add(skirt);

    const upperTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 1.005, rBody * 1.005, h * 0.14, 28),
      bodyMat,
    );
    upperTrim.position.y = h * 0.93;
    g.add(upperTrim);

    const lowerTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 1.008, rBody * 1.008, h * 0.12, 28),
      accentMat,
    );
    lowerTrim.position.y = h * 0.06;
    g.add(lowerTrim);
  }

  // Thrust dome / bulkhead housing
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(rBody * 0.92, rBody * 0.72, h * 0.28, 24),
    darkMetalMat,
  );
  collar.position.y = h * 0.86;
  collar.castShadow = true;
  g.add(collar);

  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(rBody * 0.98, rBody * 0.98, h * 0.08, 24),
    accentMat,
  );
  ring.position.y = h * 0.96;
  g.add(ring);

  // Pivoting bell nozzle (reacts visually to gimbal steering!)
  const pivot = new THREE.Group();
  pivot.position.y = h * 0.75;
  g.add(pivot);

  const bellScale = def.id === 'engine_vac' ? 1.12 : def.id === 'engine_large' ? 1.04 : 0.86;
  const bellH = h * 0.76;
  const nozzlePts: THREE.Vector2[] = [
    new THREE.Vector2(rBody * 0.22 * bellScale, 0),
    new THREE.Vector2(rBody * 0.18 * bellScale, -bellH * 0.18),
    new THREE.Vector2(rBody * 0.42 * bellScale, -bellH * 0.55),
    new THREE.Vector2(rBody * 0.58 * bellScale, -bellH),
    new THREE.Vector2(rBody * 0.54 * bellScale, -bellH),
    new THREE.Vector2(rBody * 0.36 * bellScale, -bellH * 0.55),
    new THREE.Vector2(rBody * 0.14 * bellScale, -bellH * 0.18),
  ];
  const bell = new THREE.Mesh(new THREE.LatheGeometry(nozzlePts, 24), metalMat);
  bell.castShadow = true;
  pivot.add(bell);

  // Cooling ribs around the nozzle
  for (let i = 0; i < 3; i += 1) {
    const t = 0.42 + i * 0.24;
    const ribR = rBody * (0.31 + i * 0.11) * bellScale;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(ribR, 0.032, 8, 24), darkMetalMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = -bellH * t;
    pivot.add(rib);
  }

  // Side turbopump pipes
  const pipeOffsets = def.id === 'engine_large' ? [-1, 1] : [1];
  for (const dir of pipeOffsets) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, bellH * 0.55, 8),
      darkMetalMat,
    );
    pipe.position.set(dir * rBody * 0.42 * bellScale, -bellH * 0.3, 0);
    pipe.rotation.z = dir * 0.22;
    pivot.add(pipe);
  }

  // Glowing inner combustion throat
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd18a });
  const throat = new THREE.Mesh(
    new THREE.CircleGeometry(rBody * 0.26 * bellScale, 16),
    glowMat,
  );
  throat.rotation.x = Math.PI / 2;
  throat.position.y = -bellH * 0.25;
  pivot.add(throat);

  // Exhaust flame outer cone + bright inner core pointing DOWN below nozzle (tip down, wide base at nozzle)
  const flameLen = def.id === 'engine_large' ? 6.2 : def.id === 'engine_vac' ? 5.0 : 4.2;
  const flameGeo = new THREE.ConeGeometry(rBody * 0.48 * bellScale, flameLen, 16, 1, true);
  flameGeo.rotateX(Math.PI); // flip so wide base is at +Y and sharp tip points to -Y
  flameGeo.translate(0, -flameLen * 0.5, 0); // anchor wide base at y=0 (nozzle exit)
  const flameMat = new THREE.MeshBasicMaterial({
    color: def.id === 'engine_vac' ? 0x60a5fa : 0xff7b29,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.y = -bellH * 0.94;
  flame.scale.set(1, 0.001, 1);
  flame.visible = false;
  pivot.add(flame);

  const innerGeo = new THREE.ConeGeometry(rBody * 0.26 * bellScale, flameLen * 0.62, 12, 1, true);
  innerGeo.rotateX(Math.PI);
  innerGeo.translate(0, -flameLen * 0.31, 0);
  const innerMat = new THREE.MeshBasicMaterial({
    color: def.id === 'engine_vac' ? 0xe0f2fe : 0xfff5c0,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerFlame = new THREE.Mesh(innerGeo, innerMat);
  innerFlame.position.y = -bellH * 0.94;
  innerFlame.scale.set(1, 0.001, 1);
  innerFlame.visible = false;
  pivot.add(innerFlame);

  return { group: g, pivot, flame, innerFlame };
}

function buildPayload(
  def: PartDefinition,
  rBody: number,
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  goldMat: THREE.Material,
  solarMat: THREE.Material,
  glassMat: THREE.Material,
  darkMetalMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const h = def.height;

  if (def.kind === 'payload' && def.isCapsule) {
    // Crew capsule with heat shield, conical hull, and cockpit windows
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 0.98, rBody * 0.92, h * 0.16, 24),
      darkMetalMat,
    );
    shield.position.y = h * 0.08;
    g.add(shield);

    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 0.62, rBody * 0.98, h * 0.72, 24),
      bodyMat,
    );
    hull.position.y = h * 0.52;
    hull.castShadow = true;
    g.add(hull);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 0.55, rBody * 0.62, h * 0.14, 24),
      accentMat,
    );
    cap.position.y = h * 0.94;
    g.add(cap);

    // 4 porthole windows around capsule
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const frame = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12),
        darkMetalMat,
      );
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.125, 12), glassMat);
      frame.rotation.z = Math.PI / 2;
      glass.rotation.y = Math.PI / 2;
      const win = new THREE.Group();
      win.add(frame);
      glass.position.x = 0.065;
      win.add(glass);
      win.position.set(Math.cos(a) * rBody * 0.77, h * 0.56, Math.sin(a) * rBody * 0.77);
      win.rotation.y = -a;
      win.rotation.z = 0.25;
      g.add(win);
    }
    return g;
  }

  // Fairing adapter base + payload structure
  const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(rBody * 0.96, rBody * 1.0, 0.18, 24),
    darkMetalMat,
  );
  baseRing.position.y = 0.09;
  g.add(baseRing);

  const fairingFrame = new THREE.Mesh(
    new THREE.CylinderGeometry(rBody * 0.88, rBody * 0.96, h - 0.18, 24),
    def.isSatellite ? goldMat : def.isDecorative ? goldMat : bodyMat,
  );
  fairingFrame.position.y = 0.18 + (h - 0.18) * 0.5;
  fairingFrame.castShadow = true;
  g.add(fairingFrame);

  if (def.isSatellite) {
    // Solar wing stubs wrapped along sides + dish
    const count = def.id === 'payload_sat_large' ? 2 : 2;
    for (let i = 0; i < count; i += 1) {
      const side = i === 0 ? -1 : 1;
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(def.id === 'payload_sat_large' ? 0.95 : 0.65, h * 0.52, 0.05),
        solarMat,
      );
      wing.position.set(side * (rBody * 0.96 + (def.id === 'payload_sat_large' ? 0.45 : 0.3)), h * 0.52, 0);
      g.add(wing);
    }
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 0.92, rBody * 0.92, 0.18, 20),
      accentMat,
    );
    band.position.y = h * 0.88;
    g.add(band);
  } else if (def.id === 'payload_lab') {
    // Cylindrical science module with recessed windows & docking ring
    const trim = new THREE.Mesh(
      new THREE.CylinderGeometry(rBody * 0.93, rBody * 0.93, 0.24, 24),
      accentMat,
    );
    trim.position.y = h * 0.5;
    g.add(trim);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const port = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.36), glassMat);
      port.position.set(Math.cos(a) * rBody * 0.89, h * 0.5, Math.sin(a) * rBody * 0.89);
      port.rotation.y = -a;
      g.add(port);
    }
  } else {
    // Decorative crystalline beacon
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rBody * 0.68, 0.06, 8, 20), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h * 0.55;
    g.add(ring);
  }

  return g;
}

export function buildRocketMesh(
  design: RocketDesign,
  textures: ProceduralTextures,
  stagePartUids: string[][],
): BuiltRocket {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Shared calibrated PBR materials (varied roughness >= 0.25 between matte hull, glossy glass, brushed steel)
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(design.primaryColor || '#eef2f6'),
      roughness: 0.42,
      metalness: 0.22,
      bumpMap: textures.hullBump,
      bumpScale: 0.035,
      roughnessMap: textures.hullRoughness,
    }),
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(design.accentColor || '#0ea5e9'),
      roughness: 0.36,
      metalness: 0.25,
    }),
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbac2cc,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a313c,
      roughness: 0.62,
      metalness: 0.65,
    }),
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a438,
      roughness: 0.3,
      metalness: 0.88,
    }),
  );
  const solarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0e3b73,
      roughness: 0.18,
      metalness: 0.6,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    }),
  );

  // Determine stage assignment for every part UID
  const uidToStage = new Map<string, number>();
  const stageGroups: THREE.Group[] = [];
  for (let i = 0; i < Math.max(1, stagePartUids.length); i += 1) {
    const sg = new THREE.Group();
    sg.name = `stage_${i + 1}`;
    stageGroups.push(sg);
    root.add(sg);
    for (const uid of stagePartUids[i] ?? []) {
      uidToStage.set(uid, i);
    }
  }

  const flameMeshes: BuiltRocket['flameMeshes'] = [];
  const gimbalPivots: BuiltRocket['gimbalPivots'] = [];
  let parachuteGroup: THREE.Group | null = null;

  let cursorY = 0;
  let bottomTankY = 0;
  let bottomTankR = DIAMETER_METERS.medium * 0.5;
  let foundBottomTank = false;

  const stackParts = design.parts.filter((p) => !PART_MAP[p.partId]?.isRadial);
  const radialParts = design.parts.filter((p) => PART_MAP[p.partId]?.isRadial);

  // Build bottom-to-top structural stack
  for (let idx = 0; idx < stackParts.length; idx += 1) {
    const inst = stackParts[idx];
    const def = PART_MAP[inst.partId];
    if (!def) continue;

    const stageIdx = uidToStage.get(inst.uid) ?? 0;
    const stageGroup = stageGroups[stageIdx] ?? stageGroups[0];
    const r = DIAMETER_METERS[def.diameter] * 0.5;
    let partObj: THREE.Group;

    if (def.kind === 'nosecone') {
      partObj = buildNoseCone(def, r, bodyMat, accentMat, metalMat);
    } else if (def.kind === 'engine') {
      const built = buildEngine(
        def,
        r,
        metalMat,
        darkMetalMat,
        accentMat,
        bodyMat,
        stageIdx > 0,
      );
      partObj = built.group;
      gimbalPivots.push({ pivot: built.pivot, stageIdx });
      flameMeshes.push({
        mesh: built.flame,
        inner: built.innerFlame,
        stageIdx,
        baseLen: def.height,
      });
    } else if (def.kind === 'payload') {
      partObj = buildPayload(def, r, bodyMat, accentMat, goldMat, solarMat, glassMat, darkMetalMat);
    } else if (def.kind === 'adapter') {
      partObj = new THREE.Group();
      const rTop = DIAMETER_METERS[def.topDiameter ?? 'small'] * 0.5;
      const rBot = DIAMETER_METERS[def.bottomDiameter ?? 'large'] * 0.5;
      const frustum = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, def.height, 28),
        bodyMat,
      );
      frustum.position.y = def.height * 0.5;
      frustum.castShadow = true;
      frustum.receiveShadow = true;
      partObj.add(frustum);
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop * 1.01, rTop * 1.01, 0.14, 24),
        accentMat,
      );
      collar.position.y = def.height - 0.07;
      partObj.add(collar);
    } else if (def.kind === 'decoupler') {
      partObj = new THREE.Group();
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.99, r * 0.99, def.height, 28),
        darkMetalMat,
      );
      shell.position.y = def.height * 0.5;
      partObj.add(shell);
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.015, r * 1.015, def.height * 0.24, 28),
        accentMat,
      );
      stripe.position.y = def.height * 0.5;
      partObj.add(stripe);
      // Explosive bolt details
      for (let b = 0; b < 8; b += 1) {
        const a = (b / 8) * Math.PI * 2;
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.11, def.height * 0.85, 0.09), metalMat);
        bolt.position.set(Math.cos(a) * r, def.height * 0.5, Math.sin(a) * r);
        bolt.rotation.y = -a;
        partObj.add(bolt);
      }
    } else if (def.kind === 'interstage') {
      partObj = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.98, r * 0.98, def.height, 24),
        darkMetalMat,
      );
      ring.position.y = def.height * 0.5;
      partObj.add(ring);
      const bandTop = new THREE.Mesh(new THREE.TorusGeometry(r * 1.0, 0.045, 8, 24), metalMat);
      bandTop.rotation.x = Math.PI / 2;
      bandTop.position.y = def.height * 0.85;
      partObj.add(bandTop);
      const bandBot = bandTop.clone();
      bandBot.position.y = def.height * 0.15;
      partObj.add(bandBot);
    } else {
      // Fuel tank with chamfered seam rings, accent stripe, and subtle raceway pipe
      partObj = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, def.height, 28),
        bodyMat,
      );
      hull.position.y = def.height * 0.5;
      hull.castShadow = true;
      hull.receiveShadow = true;
      partObj.add(hull);

      // Top & bottom weld collars
      const collarTop = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.015, r * 1.015, 0.16, 28),
        darkMetalMat,
      );
      collarTop.position.y = def.height - 0.08;
      partObj.add(collarTop);
      const collarBot = collarTop.clone();
      collarBot.position.y = 0.08;
      partObj.add(collarBot);

      // Color accent stripe band
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.008, r * 1.008, Math.min(0.65, def.height * 0.2), 28),
        accentMat,
      );
      band.position.y = def.height * 0.72;
      partObj.add(band);

      // External LOX/fuel feed raceway line
      const pipe = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, def.height * 0.88, 0.13),
        metalMat,
      );
      pipe.position.set(0, def.height * 0.5, r * 0.99);
      partObj.add(pipe);

      if (!foundBottomTank) {
        foundBottomTank = true;
        bottomTankY = cursorY;
        bottomTankR = r;
      }
    }

    partObj.position.y = cursorY;
    partObj.userData = { partUid: inst.uid, partId: inst.partId };
    stageGroup.add(partObj);
    cursorY += def.height;
  }

  const totalHeight = Math.max(cursorY, 2);

  // Build radial attachments cleanly snapped to valid hull zones
  for (const inst of radialParts) {
    const def = PART_MAP[inst.partId];
    if (!def) continue;
    const stageIdx = uidToStage.get(inst.uid) ?? 0;
    const stageGroup = stageGroups[stageIdx] ?? stageGroups[0];

    if (def.kind === 'fin') {
      const span = def.id === 'fin_large' ? 1.55 : def.id === 'fin_med' ? 1.05 : 0.65;
      const rootH = def.id === 'fin_large' ? 2.6 : def.id === 'fin_med' ? 1.85 : 1.25;
      const tipH = rootH * 0.42;
      const sweep = def.id === 'fin_large' ? 0.65 : 0.35;
      const shape = makeFinShape(span, rootH, tipH, sweep);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.1,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      geo.translate(0, 0, -0.05);

      const finCluster = new THREE.Group();
      for (let i = 0; i < 4; i += 1) {
        const fin = new THREE.Mesh(geo, i % 2 === 0 ? accentMat : darkMetalMat);
        fin.castShadow = true;
        const holder = new THREE.Group();
        fin.position.x = bottomTankR * 0.94;
        holder.add(fin);
        holder.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
        finCluster.add(holder);
      }
      finCluster.position.y = Math.max(0.8, bottomTankY + 0.15);
      stageGroup.add(finCluster);
    } else if (def.kind === 'booster') {
      // Twin side boosters on ±X sides of Stage 1
      const br = 0.48;
      const bh = Math.min(def.height, Math.max(3.6, totalHeight * 0.42));
      for (const side of [-1, 1]) {
        const bGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(br, br, bh, 20), bodyMat);
        body.position.y = bh * 0.5;
        body.castShadow = true;
        bGroup.add(body);

        const nose = new THREE.Mesh(new THREE.ConeGeometry(br, 1.35, 20), accentMat);
        nose.position.y = bh + 0.675;
        nose.castShadow = true;
        bGroup.add(nose);

        const bell = new THREE.Mesh(
          new THREE.CylinderGeometry(br * 0.35, br * 0.72, 0.7, 16),
          darkMetalMat,
        );
        bell.position.y = -0.35;
        bGroup.add(bell);

        // Strut brackets connecting booster to core tank
        for (const frac of [0.22, 0.8]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.18), metalMat);
          strut.position.set(-side * (br + 0.12), bh * frac, 0);
          bGroup.add(strut);
        }

        // Booster flame cone pointing straight downward below booster nozzle
        const bFlameGeo = new THREE.ConeGeometry(br * 0.58, 4.4, 12, 1, true);
        bFlameGeo.rotateX(Math.PI);
        bFlameGeo.translate(0, -2.2, 0);
        const bFlame = new THREE.Mesh(
          bFlameGeo,
          new THREE.MeshBasicMaterial({
            color: 0xff8c2b,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        bFlame.position.y = -0.68;
        bFlame.visible = false;
        bGroup.add(bFlame);

        const bInnerGeo = new THREE.ConeGeometry(br * 0.3, 2.5, 10, 1, true);
        bInnerGeo.rotateX(Math.PI);
        bInnerGeo.translate(0, -1.25, 0);
        const bInner = new THREE.Mesh(
          bInnerGeo,
          new THREE.MeshBasicMaterial({
            color: 0xfff5cc,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        bInner.position.y = -0.68;
        bInner.visible = false;
        bGroup.add(bInner);

        flameMeshes.push({ mesh: bFlame, inner: bInner, stageIdx: 0, baseLen: 3.8 });

        bGroup.position.set(side * (bottomTankR + br + 0.18), Math.max(0.75, bottomTankY), 0);
        stageGroup.add(bGroup);
      }
    } else if (def.kind === 'gear') {
      // 4 sturdy landing legs with footpads seated precisely at the bottom endpoints of each angled strut
      const gearGroup = new THREE.Group();
      const legLen = 2.4;
      const legTilt = 0.36;
      const pivotX = bottomTankR * 0.92;
      const pivotY = bottomTankY + 0.55;
      const footX = pivotX + Math.sin(legTilt) * legLen;
      const footY = Math.max(0.06, pivotY - Math.cos(legTilt) * legLen + 1.85);
      for (let i = 0; i < 4; i += 1) {
        const legHolder = new THREE.Group();
        const midX = (pivotX + footX) * 0.5;
        const midY = (pivotY + 1.85 + footY) * 0.5;
        const dx = footX - pivotX;
        const dy = footY - (pivotY + 1.85);
        const actualLen = Math.hypot(dx, dy);
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, actualLen, 0.2), darkMetalMat);
        strut.position.set(midX, midY, 0);
        strut.rotation.z = Math.atan2(dx, -dy);
        strut.castShadow = true;
        legHolder.add(strut);

        // Upper brace connecting strut to hull tank
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.14), metalMat);
        brace.position.set(bottomTankR + 0.16, pivotY + 1.6, 0);
        legHolder.add(brace);

        // Footpad directly anchored at strut end
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.12, 12), metalMat);
        foot.position.set(footX, footY, 0);
        legHolder.add(foot);

        legHolder.rotation.y = (i * Math.PI) / 2;
        gearGroup.add(legHolder);
      }
      stageGroup.add(gearGroup);
    } else if (def.kind === 'control' && def.rcsTorque) {
      // 4 tiny white RCS thruster pods near upper stage
      const rcsGroup = new THREE.Group();
      const yPos = Math.max(totalHeight * 0.72, bottomTankY + 2);
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2;
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.24), darkMetalMat);
        pod.position.set(Math.cos(a) * (bottomTankR * 0.72 + 0.14), yPos, Math.sin(a) * (bottomTankR * 0.72 + 0.14));
        pod.rotation.y = -a;
        rcsGroup.add(pod);
      }
      stageGroup.add(rcsGroup);
    } else if (def.kind === 'parachute') {
      // Compact folded pack + deployable dome canopy!
      const pGroup = new THREE.Group();
      pGroup.position.y = totalHeight * 0.92;
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(3.4, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({
          color: 0xf97316,
          roughness: 0.78,
          side: THREE.DoubleSide,
        }),
      );
      canopy.position.y = 4.6;
      pGroup.add(canopy);
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2;
        const line = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 5.2, 6),
          metalMat,
        );
        line.position.set(Math.cos(a) * 1.4, 2.3, Math.sin(a) * 1.4);
        line.rotation.z = Math.cos(a) * 0.45;
        line.rotation.x = -Math.sin(a) * 0.45;
        pGroup.add(line);
      }
      pGroup.visible = false;
      parachuteGroup = pGroup;
      stageGroup.add(pGroup);
    }
  }

  // Ensure bottom of rocket rests flush at y = 0
  const box = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(box.min.y) && box.min.y < -0.05) {
    root.position.y = -box.min.y;
  }

  return {
    group: root,
    totalHeight,
    stageGroups,
    flameMeshes,
    gimbalPivots,
    parachuteGroup,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.material instanceof THREE.Material && !disposables.includes(obj.material)) {
            obj.material.dispose();
          }
        }
      });
      for (const d of disposables) d.dispose();
    },
  };
}
