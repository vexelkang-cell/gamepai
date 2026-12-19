import * as THREE from 'three';
import type { GearMode, TrafficSignDef, TrafficVehicleKind } from './types';
import type { TextureLibrary } from './textures';

export interface PlayerCarRig {
  root: THREE.Group;
  bodyTilt: THREE.Group; // suspension pitch/roll
  exteriorGroup: THREE.Group;
  cockpitGroup: THREE.Group;
  steeringWheel: THREE.Group;
  gearLever: THREE.Group;
  gasPedal: THREE.Mesh;
  brakePedal: THREE.Mesh;
  signalStalk: THREE.Group;
  mirrorCenterScreen: THREE.Mesh;
  mirrorLeftScreen: THREE.Mesh;
  mirrorRightScreen: THREE.Mesh;
  wheelMeshes: THREE.Group[]; // [FL, FR, RL, RR]
  frontWheelPivots: THREE.Group[]; // [FL, FR]
  brakeLights: THREE.Mesh[];
  reverseLights: THREE.Mesh[];
  leftSignals: THREE.Mesh[];
  rightSignals: THREE.Mesh[];
  headlightMeshes: THREE.Mesh[];
  headlightBeams: THREE.SpotLight[];
  updateGearLever: (gear: GearMode) => void;
}

export function buildPlayerCar(textures: TextureLibrary, isSoftwareGl: boolean): PlayerCarRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  // Soft contact shadow disc flush with ground
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.8), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  // Materials (varied roughness & metalness for crisp PBR contrast)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6edf5,
    metalness: 0.45,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e242e,
    roughness: 0.78,
    metalness: 0.1,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x19202b,
    roughness: 0.84,
    metalness: 0.08,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x131720,
    roughness: 0.62,
    metalness: 0.12,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    metalness: 0.9,
    roughness: 0.18,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7aa2c4,
    metalness: 0.05,
    roughness: 0.08,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181a1e,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.85,
  });

  // ---- EXTERIOR BODY (visible in exterior/rear views + hood seen from cockpit!) ----
  const exteriorGroup = new THREE.Group();
  bodyTilt.add(exteriorGroup);

  // Lower chassis hull
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.56, 4.3), paintMat);
  lowerHull.position.set(0, 0.58, 0);
  lowerHull.castShadow = !isSoftwareGl;
  lowerHull.receiveShadow = true;
  exteriorGroup.add(lowerHull);

  // Sculpted front hood (distinct sloped wedge visible from cockpit!)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 1.38), paintMat);
  hood.position.set(0, 0.91, -1.46);
  hood.rotation.x = 0.095;
  hood.castShadow = !isSoftwareGl;
  exteriorGroup.add(hood);

  // Center hood crease accent
  const hoodAccent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 1.1), chromeMat);
  hoodAccent.position.set(0, 0.985, -1.45);
  hoodAccent.rotation.x = 0.095;
  exteriorGroup.add(hoodAccent);

  // Front grille & bumper
  const bumperFront = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.26, 0.24), darkTrimMat);
  bumperFront.position.set(0, 0.42, -2.12);
  exteriorGroup.add(bumperFront);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.06), darkTrimMat);
  grille.position.set(0, 0.64, -2.15);
  exteriorGroup.add(grille);

  // Rear bumper & trunk deck
  const bumperRear = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.28, 0.24), darkTrimMat);
  bumperRear.position.set(0, 0.44, 2.12);
  exteriorGroup.add(bumperRear);

  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 0.72), paintMat);
  trunk.position.set(0, 0.91, 1.72);
  trunk.rotation.x = -0.06;
  exteriorGroup.add(trunk);

  // Roof & cabin shell (sleek higher roof + dark interior headliner facing driver)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.92), paintMat);
  roof.position.set(0, 1.56, 0.18);
  roof.castShadow = !isSoftwareGl;
  exteriorGroup.add(roof);

  const headliner = new THREE.Mesh(
    new THREE.PlaneGeometry(1.56, 1.88),
    new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.92, side: THREE.FrontSide })
  );
  headliner.rotation.x = Math.PI / 2;
  headliner.position.set(0, 1.515, 0.18);
  exteriorGroup.add(headliner);

  // Windshield glass (subtle, transparent)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.84), glassMat);
  windshield.position.set(0, 1.24, -0.78);
  windshield.rotation.x = -0.68;
  exteriorGroup.add(windshield);

  // Rear window glass
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.7), glassMat);
  rearGlass.position.set(0, 1.24, 1.24);
  rearGlass.rotation.y = Math.PI;
  rearGlass.rotation.x = -0.65;
  exteriorGroup.add(rearGlass);

  // Rear C-pillars
  [-0.75, 0.75].forEach((px) => {
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.16), paintMat);
    cPillar.position.set(px, 1.22, 1.22);
    cPillar.rotation.x = 0.55;
    exteriorGroup.add(cPillar);
  });

  // Headlights, taillights, brake lights, turn signals, reverse lights
  const headlightMeshes: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const reverseLights: THREE.Mesh[] = [];
  const leftSignals: THREE.Mesh[] = [];
  const rightSignals: THREE.Mesh[] = [];
  const headlightBeams: THREE.SpotLight[] = [];

  [-0.66, 0.66].forEach((lx) => {
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff4d4,
      emissiveIntensity: 0.25,
      roughness: 0.1,
    });
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), hlMat);
    hl.position.set(lx, 0.68, -2.14);
    exteriorGroup.add(hl);
    headlightMeshes.push(hl);

    // Brake/tail light
    const blMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 0.25,
      roughness: 0.18,
    });
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), blMat);
    bl.position.set(lx, 0.72, 2.14);
    exteriorGroup.add(bl);
    brakeLights.push(bl);

    // Reverse light
    const revMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.15,
    });
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.08), revMat);
    rev.position.set(lx * 0.65, 0.62, 2.145);
    exteriorGroup.add(rev);
    reverseLights.push(rev);

    // Front & rear turn signals
    const sigFrontMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      emissive: 0xf59e0b,
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    const sigFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.09), sigFrontMat);
    sigFront.position.set(lx * 1.22, 0.68, -2.13);
    exteriorGroup.add(sigFront);

    const sigRearMat = sigFrontMat.clone();
    const sigRear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.09), sigRearMat);
    sigRear.position.set(lx * 1.24, 0.72, 2.135);
    exteriorGroup.add(sigRear);

    if (lx < 0) {
      leftSignals.push(sigFront, sigRear);
    } else {
      rightSignals.push(sigFront, sigRear);
    }
  });

  // Subtle headlight spot beams (skip heavy dynamic shadow)
  if (!isSoftwareGl) {
    const beam = new THREE.SpotLight(0xfff4d6, 0, 28, Math.PI / 5, 0.55, 1.4);
    beam.position.set(0, 0.72, -2.0);
    beam.target.position.set(0, 0, -16);
    bodyTilt.add(beam);
    bodyTilt.add(beam.target);
    headlightBeams.push(beam);
  }

  // 4 Composite Wheels (tire + metallic rim + hub)
  const wheelMeshes: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelPositions: Array<[number, number, number, boolean]> = [
    [-0.92, 0.34, -1.34, true],
    [0.92, 0.34, -1.34, true],
    [-0.92, 0.34, 1.34, false],
    [0.92, 0.34, 1.34, false],
  ];
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 12);
  rimGeo.rotateZ(Math.PI / 2);

  wheelPositions.forEach(([wx, wy, wz, isFront]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.36, 0.055), darkTrimMat);
    spinGroup.add(tire, rim, spoke);
    pivot.add(spinGroup);
    root.add(pivot);
    wheelMeshes.push(spinGroup);
    if (isFront) frontWheelPivots.push(pivot);
  });

  // ---- FIRST-PERSON COCKPIT INTERIOR ----
  const cockpitGroup = new THREE.Group();
  bodyTilt.add(cockpitGroup);

  // Driver A-Pillars framing the windshield nicely
  [-0.90, 0.90].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.84, 0.09), dashMat);
    pillar.position.set(px, 1.28, -0.76);
    pillar.rotation.x = 0.65;
    pillar.rotation.z = px < 0 ? -0.14 : 0.14;
    cockpitGroup.add(pillar);
  });

  // Top windshield header bar (slim dark trim above mirror)
  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.065, 0.12), dashMat);
  headerBar.position.set(0, 1.54, -0.52);
  cockpitGroup.add(headerBar);

  // Main sculpted dashboard shelf
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.2, 0.64), dashMat);
  dashUpper.position.set(0, 0.88, -0.82);
  dashUpper.rotation.x = 0.08;
  cockpitGroup.add(dashUpper);

  // Soft-touch lower dashboard knee panel
  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.32, 0.34), leatherMat);
  dashLower.position.set(0, 0.66, -0.68);
  cockpitGroup.add(dashLower);

  // Silver dashboard accent strip across width
  const dashStrip = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.022, 0.04), chromeMat);
  dashStrip.position.set(0, 0.90, -0.50);
  cockpitGroup.add(dashStrip);

  // Instrument cluster hood + live CanvasTexture screen (driver side x = -0.32)
  const clusterHood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.18), leatherMat);
  clusterHood.position.set(-0.32, 1.03, -0.64);
  cockpitGroup.add(clusterHood);

  const gaugeScreenMat = new THREE.MeshBasicMaterial({
    map: textures.gaugeTexture,
  });
  const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.128), gaugeScreenMat);
  gaugeScreen.position.set(-0.32, 1.02, -0.545);
  gaugeScreen.rotation.x = -0.14;
  cockpitGroup.add(gaugeScreen);

  // Center console & infotainment bezel
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.85), dashMat);
  centerConsole.position.set(0.06, 0.61, -0.22);
  cockpitGroup.add(centerConsole);

  // Steering column + interactive rotating steering wheel
  const steeringCol = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.3, 12), leatherMat);
  steeringCol.rotation.x = Math.PI / 2 - 0.32;
  steeringCol.position.set(-0.32, 0.89, -0.45);
  cockpitGroup.add(steeringCol);

  // Turn signal stalk
  const signalStalk = new THREE.Group();
  signalStalk.position.set(-0.4, 0.9, -0.41);
  const stalkBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8), darkTrimMat);
  stalkBar.rotation.z = Math.PI / 2;
  stalkBar.position.x = -0.07;
  signalStalk.add(stalkBar);
  cockpitGroup.add(signalStalk);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.32, 0.885, -0.32);
  steeringWheel.rotation.x = -0.30; // tilts toward driver

  // Wheel rim
  const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.021, 12, 28), leatherMat);
  steeringWheel.add(rimTorus);

  // Top amber centering marker on steering wheel (huge driving school visual aid!)
  const topMarker = new THREE.Mesh(
    new THREE.TorusGeometry(0.165, 0.023, 10, 8, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
  );
  topMarker.rotation.z = Math.PI / 2 - 0.11;
  steeringWheel.add(topMarker);

  // 3 spokes
  const spokeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.034, 0.022), chromeMat);
  spokeLeft.position.set(-0.088, -0.01, -0.004);
  const spokeRight = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.034, 0.022), chromeMat);
  spokeRight.position.set(0.088, -0.01, -0.004);
  const spokeBottom = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.125, 0.022), chromeMat);
  spokeBottom.position.set(0, -0.088, -0.004);
  steeringWheel.add(spokeLeft, spokeRight, spokeBottom);

  // Center horn hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.058, 0.036, 16), leatherMat);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  const badge = new THREE.Mesh(
    new THREE.CircleGeometry(0.022, 12),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.25 })
  );
  badge.position.z = 0.02;
  steeringWheel.add(badge);
  cockpitGroup.add(steeringWheel);

  // Gear shifter lever (P / R / N / D) on center console
  const shiftGate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.28), darkTrimMat);
  shiftGate.position.set(0.06, 0.83, -0.25);
  cockpitGroup.add(shiftGate);

  const gearLever = new THREE.Group();
  gearLever.position.set(0.06, 0.84, -0.31);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.16, 8), chromeMat);
  shaft.position.y = 0.08;
  const knob = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.075), leatherMat);
  knob.position.y = 0.16;
  const knobCap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.055), chromeMat);
  knobCap.position.y = 0.184;
  gearLever.add(shaft, knob, knobCap);
  cockpitGroup.add(gearLever);

  // Animated pedals (visible lower dash area in dashboard view)
  const pedalMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
  const gasPedal = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.02), pedalMat);
  gasPedal.position.set(-0.2, 0.42, -0.62);
  gasPedal.rotation.x = -0.35;
  const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.02), pedalMat);
  brakePedal.position.set(-0.33, 0.43, -0.61);
  brakePedal.rotation.x = -0.35;
  cockpitGroup.add(gasPedal, brakePedal);

  // ---- REAL REAR-VIEW MIRRORS (Center + Left + Right) ----
  const mirrorFrameMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.2 });

  // Center rear-view mirror mounted neatly at upper windshield center-left so visible on mobile & desktop
  const mirrorCenterHousing = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.082, 0.032), mirrorFrameMat);
  mirrorCenterHousing.position.set(-0.10, 1.44, -0.52);
  mirrorCenterHousing.rotation.x = -0.04;
  const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), mirrorFrameMat);
  mirrorStem.position.set(-0.10, 1.50, -0.53);
  cockpitGroup.add(mirrorCenterHousing, mirrorStem);

  const mirrorScreenMatDefault = new THREE.MeshBasicMaterial({ color: 0x3b4d63 });
  const mirrorCenterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.278, 0.068), mirrorScreenMatDefault.clone());
  mirrorCenterScreen.position.set(-0.10, 1.44, -0.503);
  mirrorCenterScreen.rotation.x = -0.04;
  cockpitGroup.add(mirrorCenterScreen);

  // Left side mirror (housing + screen)
  const leftMirrorGroup = new THREE.Group();
  leftMirrorGroup.position.set(-0.98, 1.07, -0.66);
  leftMirrorGroup.rotation.y = 0.22;
  const lmHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), paintMat);
  const mirrorLeftScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.115), mirrorScreenMatDefault.clone());
  mirrorLeftScreen.position.z = 0.032;
  leftMirrorGroup.add(lmHousing, mirrorLeftScreen);
  bodyTilt.add(leftMirrorGroup);

  // Right side mirror (housing + screen)
  const rightMirrorGroup = new THREE.Group();
  rightMirrorGroup.position.set(0.98, 1.07, -0.66);
  rightMirrorGroup.rotation.y = -0.22;
  const rmHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), paintMat);
  const mirrorRightScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.115), mirrorScreenMatDefault.clone());
  mirrorRightScreen.position.z = 0.032;
  rightMirrorGroup.add(rmHousing, mirrorRightScreen);
  bodyTilt.add(rightMirrorGroup);

  const updateGearLever = (gear: GearMode) => {
    const zMap: Record<GearMode, number> = { P: -0.34, R: -0.28, N: -0.22, D: -0.16 };
    gearLever.position.z = zMap[gear];
  };

  return {
    root,
    bodyTilt,
    exteriorGroup,
    cockpitGroup,
    steeringWheel,
    gearLever,
    gasPedal,
    brakePedal,
    signalStalk,
    mirrorCenterScreen,
    mirrorLeftScreen,
    mirrorRightScreen,
    wheelMeshes,
    frontWheelPivots,
    brakeLights,
    reverseLights,
    leftSignals,
    rightSignals,
    headlightMeshes,
    headlightBeams,
    updateGearLever,
  };
}

/**
 * Composite multi-part AI traffic vehicle (car, motorcycle, truck, or bus).
 */
export function buildTrafficVehicle(
  kind: TrafficVehicleKind,
  colorHex: string,
  shadowTex: THREE.CanvasTexture
): { group: THREE.Group; brakeMat: THREE.MeshStandardMaterial; radius: number } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.35,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.12,
    metalness: 0.6,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9 });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff5d6,
    emissiveIntensity: 0.55,
    roughness: 0.15,
  });

  const addWheel = (x: number, y: number, z: number, r: number, w: number) => {
    const g = new THREE.CylinderGeometry(r, r, w, 12);
    g.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(g, tireMat);
    m.position.set(x, y, z);
    group.add(m);
  };

  let radius = 1.25;
  let sW = 2.6;
  let sL = 5.0;

  if (kind === 'car') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.56, 4.1), bodyMat);
    hull.position.y = 0.56;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.1), bodyMat);
    cabin.position.set(0, 1.06, 0.15);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.36, 1.7), glassMat);
    wind.position.set(0, 1.06, 0.15);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.08), brakeMat);
    bl.position.set(0, 0.66, 2.04);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.14, 0.08), hlMat);
    hl.position.set(0, 0.62, -2.04);
    group.add(hull, cabin, wind, bl, hl);
    addWheel(-0.88, 0.32, -1.25, 0.32, 0.22);
    addWheel(0.88, 0.32, -1.25, 0.32, 0.22);
    addWheel(-0.88, 0.32, 1.25, 0.32, 0.22);
    addWheel(0.88, 0.32, 1.25, 0.32, 0.22);
    radius = 1.25;
  } else if (kind === 'motorcycle') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 1.7), bodyMat);
    frame.position.y = 0.65;
    const rider = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.72, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
    );
    rider.position.set(0, 1.18, 0.12);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25 })
    );
    helmet.position.set(0, 1.66, 0.08);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.08), tireMat);
    handle.position.set(0, 1.05, -0.58);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.08), hlMat);
    hl.position.set(0, 0.88, -0.84);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), brakeMat);
    bl.position.set(0, 0.78, 0.85);
    group.add(frame, rider, helmet, handle, hl, bl);
    addWheel(0, 0.28, -0.68, 0.28, 0.12);
    addWheel(0, 0.28, 0.68, 0.28, 0.12);
    radius = 0.85;
    sW = 1.2;
    sL = 2.4;
  } else if (kind === 'truck') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 2.0), bodyMat);
    cab.position.set(0, 1.45, -2.0);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.7, 0.12), glassMat);
    wind.position.set(0, 1.82, -2.97);
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 2.25, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 })
    );
    cargo.position.set(0, 1.72, 1.25);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.08), brakeMat);
    bl.position.set(0, 0.78, 3.46);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, 0.08), hlMat);
    hl.position.set(0, 0.82, -3.02);
    group.add(cab, wind, cargo, bl, hl);
    addWheel(-1.08, 0.44, -2.0, 0.44, 0.28);
    addWheel(1.08, 0.44, -2.0, 0.44, 0.28);
    addWheel(-1.08, 0.44, 1.8, 0.44, 0.3);
    addWheel(1.08, 0.44, 1.8, 0.44, 0.3);
    radius = 1.75;
    sW = 3.2;
    sL = 7.4;
  } else {
    // bus
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.45, 8.0), bodyMat);
    hull.position.set(0, 1.65, 0);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.26, 8.04),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 })
    );
    stripe.position.set(0, 1.25, 0);
    const winSide = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.86, 7.1), glassMat);
    winSide.position.set(0, 2.02, -0.1);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.08), hlMat);
    hl.position.set(0, 0.78, -4.02);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.08), brakeMat);
    bl.position.set(0, 0.82, 4.02);
    group.add(hull, stripe, winSide, hl, bl);
    addWheel(-1.16, 0.45, -2.4, 0.45, 0.3);
    addWheel(1.16, 0.45, -2.4, 0.45, 0.3);
    addWheel(-1.16, 0.45, 2.3, 0.45, 0.3);
    addWheel(1.16, 0.45, 2.3, 0.45, 0.3);
    radius = 2.0;
    sW = 3.4;
    sL = 9.2;
  }

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(sW, sL),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.45 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.04;
  group.add(sh);

  return { group, brakeMat, radius };
}

export interface TrafficLightRig {
  group: THREE.Group;
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

export function buildTrafficLightPole(armRotY: number): TrafficLightRig {
  const group = new THREE.Group();
  group.rotation.y = armRotY;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8), poleMat);
  pole.position.y = 2.7;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), poleMat);
  arm.position.set(1.6, 5.2, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.35), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }));
  head.position.set(2.9, 4.95, 0);

  const redMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.1, roughness: 0.2 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0.1, roughness: 0.2 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0.1, roughness: 0.2 });

  const addBulb = (y: number, mat: THREE.MeshStandardMaterial) => {
    const b1 = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), mat);
    b1.position.set(2.9, y, 0.185);
    const b2 = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), mat);
    b2.position.set(2.9, y, -0.185);
    b2.rotation.y = Math.PI;
    group.add(b1, b2);
  };
  addBulb(5.36, redMat);
  addBulb(4.95, yellowMat);
  addBulb(4.54, greenMat);

  group.add(pole, arm, head);
  return { group, redMat, yellowMat, greenMat };
}

export function buildTrafficSign(def: TrafficSignDef, textures: TextureLibrary): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.7, 6), poleMat);
  pole.position.y = 1.35;
  const plateMat = new THREE.MeshBasicMaterial({
    map: textures.signs[def.kind],
    transparent: true,
    side: THREE.DoubleSide,
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), plateMat);
  plate.position.set(0, 2.65, 0.04);
  group.add(pole, plate);
  group.position.set(def.x, 0, def.z);
  group.rotation.y = def.rotY;
  return group;
}

export function buildRoundaboutMonument(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.82 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.35, metalness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 0.9, 16), stoneMat);
  base.position.y = 0.45;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.2, 2.2), stoneMat);
  plinth.position.y = 3.9;
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.55, 2.45), accentMat);
  band.position.y = 6.9;
  const topCap = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.6, 4), accentMat);
  topCap.position.y = 8.45;
  topCap.rotation.y = Math.PI / 4;
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), goldMat);
  finial.position.y = 10.1;

  // Clock faces
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfff8e1, emissiveIntensity: 0.15 });
  for (let i = 0; i < 4; i++) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.65, 16), faceMat);
    const ang = (i * Math.PI) / 2;
    face.position.set(Math.sin(ang) * 1.12, 5.7, Math.cos(ang) * 1.12);
    face.rotation.y = ang;
    g.add(face);
  }
  g.add(base, plinth, band, topCap, finial);
  return g;
}
