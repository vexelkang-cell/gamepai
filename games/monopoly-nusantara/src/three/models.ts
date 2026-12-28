import * as THREE from 'three';
import type { AvatarId } from '../game/types';

// Shared simple geometries for performance
const housePlinthGeo = new THREE.BoxGeometry(0.28, 0.06, 0.24);
const houseWallGeo = new THREE.BoxGeometry(0.23, 0.14, 0.19);
const houseRoofLowerGeo = new THREE.ConeGeometry(0.22, 0.1, 4);
const houseRoofUpperGeo = new THREE.ConeGeometry(0.11, 0.11, 4);
const houseDoorGeo = new THREE.BoxGeometry(0.06, 0.08, 0.02);

const hotelBaseGeo = new THREE.BoxGeometry(0.56, 0.12, 0.34);
const hotelBodyGeo = new THREE.BoxGeometry(0.42, 0.46, 0.26);
const hotelRoofGeo = new THREE.ConeGeometry(0.32, 0.18, 4);
const hotelCrownGeo = new THREE.ConeGeometry(0.16, 0.18, 4);
const hotelFinialGeo = new THREE.CylinderGeometry(0.015, 0.028, 0.12, 8);

const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.78, metalness: 0.05 });
const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.85, metalness: 0.0 });
const roofTileMat = new THREE.MeshStandardMaterial({ color: 0xb84a32, roughness: 0.52, metalness: 0.05 });
const emeraldRoofMat = new THREE.MeshStandardMaterial({ color: 0x157a55, roughness: 0.45, metalness: 0.08 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a12b, roughness: 0.24, metalness: 0.88 });
const windowMat = new THREE.MeshStandardMaterial({ color: 0x264653, roughness: 0.2, metalness: 0.4 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0xdcd4c4, roughness: 0.88, metalness: 0.02 });
const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x6c6e6a, roughness: 0.9, metalness: 0.04 });

/**
 * Composite Rumah Joglo (traditional Indonesian house) pivoted at bottom center.
 */
export function createJogloHouse(ownerColorHex: string): THREE.Group {
  const group = new THREE.Group();
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ownerColorHex),
    roughness: 0.48,
    metalness: 0.1,
  });

  const plinth = new THREE.Mesh(housePlinthGeo, woodMat);
  plinth.position.y = 0.03;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const walls = new THREE.Mesh(houseWallGeo, plasterMat);
  walls.position.y = 0.13;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  const door = new THREE.Mesh(houseDoorGeo, woodMat);
  door.position.set(0, 0.1, 0.1);
  group.add(door);

  const roofLower = new THREE.Mesh(houseRoofLowerGeo, emeraldRoofMat);
  roofLower.position.y = 0.24;
  roofLower.rotation.y = Math.PI / 4;
  roofLower.castShadow = true;
  group.add(roofLower);

  const roofUpper = new THREE.Mesh(houseRoofUpperGeo, accentMat);
  roofUpper.position.y = 0.32;
  roofUpper.rotation.y = Math.PI / 4;
  roofUpper.castShadow = true;
  group.add(roofUpper);

  return group;
}

/**
 * Composite Nusantara Grand Hotel pivoted at bottom center.
 */
export function createNusantaraHotel(ownerColorHex: string): THREE.Group {
  const group = new THREE.Group();
  const brandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ownerColorHex),
    roughness: 0.38,
    metalness: 0.18,
  });

  const base = new THREE.Mesh(hotelBaseGeo, stoneMat);
  base.position.y = 0.06;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const body = new THREE.Mesh(hotelBodyGeo, brandMat);
  body.position.y = 0.35;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Subtle recessed window strips
  const stripGeo = new THREE.BoxGeometry(0.44, 0.05, 0.27);
  for (let i = 0; i < 3; i++) {
    const strip = new THREE.Mesh(stripGeo, windowMat);
    strip.position.y = 0.22 + i * 0.13;
    group.add(strip);
  }

  const roof = new THREE.Mesh(hotelRoofGeo, roofTileMat);
  roof.position.y = 0.65;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  group.add(roof);

  const crown = new THREE.Mesh(hotelCrownGeo, goldMat);
  crown.position.y = 0.78;
  crown.rotation.y = Math.PI / 4;
  crown.castShadow = true;
  group.add(crown);

  const finial = new THREE.Mesh(hotelFinialGeo, goldMat);
  finial.position.y = 0.91;
  group.add(finial);

  return group;
}

/**
 * Composite cute 3D player pawn pivoted at bottom center.
 */
export function createPawnMesh(
  avatar: AvatarId,
  colorHex: string,
  shadowTex: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.32,
    metalness: 0.12,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfbf4e4,
    roughness: 0.45,
    metalness: 0.04,
  });

  // Contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  // Pedestal base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.09, 18), bodyMat);
  base.position.y = 0.045;
  base.castShadow = true;
  group.add(base);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 20), goldMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.095;
  group.add(trim);

  // Unique top silhouette per avatar
  if (avatar === 'garuda') {
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 12), bodyMat);
    torso.position.y = 0.26;
    torso.castShadow = true;
    group.add(torso);
    const wingGeo = new THREE.BoxGeometry(0.32, 0.12, 0.05);
    const wings = new THREE.Mesh(wingGeo, goldMat);
    wings.position.set(0, 0.29, -0.02);
    wings.castShadow = true;
    group.add(wings);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), creamMat);
    head.position.y = 0.46;
    head.castShadow = true;
    group.add(head);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 6), goldMat);
    crest.position.set(0, 0.56, 0);
    group.add(crest);
  } else if (avatar === 'komodo') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.16, 6, 12), bodyMat);
    body.position.y = 0.25;
    body.castShadow = true;
    group.add(body);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.17), bodyMat);
    snout.position.set(0, 0.39, 0.1);
    group.add(snout);
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 5), goldMat);
    spine.position.set(0, 0.42, -0.07);
    group.add(spine);
  } else if (avatar === 'orangutan') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), bodyMat);
    torso.scale.set(1, 1.15, 0.9);
    torso.position.y = 0.25;
    torso.castShadow = true;
    group.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), bodyMat);
    head.position.y = 0.44;
    head.castShadow = true;
    group.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), creamMat);
    face.position.set(0, 0.43, 0.07);
    group.add(face);
  } else if (avatar === 'wayang') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.46);
    shape.quadraticCurveTo(0.2, 0.2, 0.14, 0);
    shape.lineTo(-0.14, 0);
    shape.quadraticCurveTo(-0.2, 0.2, 0, 0.46);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
    geo.center();
    const blade = new THREE.Mesh(geo, goldMat);
    blade.position.y = 0.34;
    blade.castShadow = true;
    group.add(blade);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), bodyMat);
    gem.position.set(0, 0.28, 0.05);
    group.add(gem);
  } else if (avatar === 'becak') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.28), bodyMat);
    hull.position.y = 0.18;
    hull.castShadow = true;
    group.add(hull);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10, 1, false, 0, Math.PI), creamMat);
    hood.rotation.z = Math.PI / 2;
    hood.position.set(0, 0.28, 0);
    hood.castShadow = true;
    group.add(hood);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), goldMat);
    finial.position.set(0, 0.42, 0);
    group.add(finial);
  } else {
    // Pinisi sailboat
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.34), woodMat);
    hull.position.y = 0.15;
    hull.castShadow = true;
    group.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.36, 6), goldMat);
    mast.position.y = 0.34;
    group.add(mast);
    const sail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 3), bodyMat);
    sail.position.set(0, 0.35, 0.02);
    sail.scale.set(0.55, 1, 1);
    sail.castShadow = true;
    group.add(sail);
  }

  group.scale.setScalar(1.22);
  return group;
}

/**
 * Low-poly coconut palm tree pivoted at bottom center.
 */
export function createPalmTree(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b623c, roughness: 0.9, metalness: 0.0 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8e48, roughness: 0.72, metalness: 0.02 });

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 0.45, 0.04),
    new THREE.Vector3(0.02, 0.95, -0.05),
    new THREE.Vector3(-0.08, 1.35, 0.0),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.075, 6, false), trunkMat);
  trunk.castShadow = true;
  group.add(trunk);

  const leafGeo = new THREE.ConeGeometry(0.22, 0.92, 4);
  leafGeo.scale(1.0, 1.0, 0.28);
  leafGeo.translate(0, 0.44, 0);
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(-0.08, 1.32, 0);
    pivot.rotation.y = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(leafGeo, leafMat);
    frond.rotation.x = 1.24 + (i % 2) * 0.14;
    frond.castShadow = true;
    pivot.add(frond);
    group.add(pivot);
  }
  const coconutGeo = new THREE.SphereGeometry(0.07, 6, 6);
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });
  for (let i = 0; i < 3; i++) {
    const coco = new THREE.Mesh(coconutGeo, cocoMat);
    const a = (i / 3) * Math.PI * 2;
    coco.position.set(-0.08 + Math.cos(a) * 0.085, 1.24, Math.sin(a) * 0.085);
    group.add(coco);
  }

  group.scale.setScalar(scale);
  return group;
}

/**
 * Low-poly Indonesian volcano (Gunung Bromo/Merapi inspiration).
 */
export function createVolcano(radius = 1.35, height = 1.75): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x4e8c4c, roughness: 0.88 });
  const slopeMat = new THREE.MeshStandardMaterial({ color: 0x6b675e, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.95 });

  const base = new THREE.Mesh(new THREE.ConeGeometry(radius, height * 0.55, 8), baseMat);
  base.position.y = height * 0.275;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.62, height * 0.62, 8), slopeMat);
  upper.position.y = height * 0.62;
  upper.castShadow = true;
  group.add(upper);

  const crater = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.22, 0.14, 8), rimMat);
  crater.position.y = height * 0.93;
  group.add(crater);

  return group;
}

/**
 * Miniature iconic Monas monument standing on the center island plaza.
 */
export function createMonasLandmark(): THREE.Group {
  const group = new THREE.Group();

  const podium = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.24, 8), stoneMat);
  podium.position.y = 0.12;
  podium.receiveShadow = true;
  group.add(podium);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.36, 0.32, 8), stoneMat);
  cup.position.y = 0.38;
  cup.castShadow = true;
  group.add(cup);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.86), darkStoneMat);
  deck.position.y = 0.56;
  group.add(deck);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 1.55, 8), plasterMat);
  shaft.position.y = 1.36;
  shaft.castShadow = true;
  group.add(shaft);

  const topDeck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.36), darkStoneMat);
  topDeck.position.y = 2.15;
  group.add(topDeck);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), goldMat);
  flame.position.y = 2.4;
  flame.castShadow = true;
  group.add(flame);

  return group;
}

/**
 * Low-poly tropical archipelago cloud cluster.
 */
export function createCloudCluster(): THREE.Group {
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88,
  });
  const puffs = [
    [0, 0, 0, 0.85],
    [0.75, -0.1, 0.1, 0.62],
    [-0.72, -0.12, -0.05, 0.58],
    [0.2, 0.25, -0.2, 0.52],
  ];
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
    m.position.set(x, y, z);
    m.scale.set(1.25, 0.65, 1.0);
    group.add(m);
  }
  return group;
}

/**
 * Tiny bobbing Pinisi sailboat in the surrounding ocean.
 */
export function createPinisiBoat(): THREE.Group {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 1.3), woodMat);
  hull.position.y = 0.11;
  hull.castShadow = true;
  group.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.72), plasterMat);
  deck.position.set(0, 0.24, 0.1);
  group.add(deck);
  const mast1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.25, 6), woodMat);
  mast1.position.set(0, 0.8, 0.15);
  group.add(mast1);
  const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.9, 6), woodMat);
  mast2.position.set(0, 0.62, -0.35);
  group.add(mast2);
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xfbf4e4, roughness: 0.7 });
  const sail1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 3), sailMat);
  sail1.position.set(0, 0.86, 0.18);
  sail1.scale.set(0.22, 1, 0.9);
  sail1.castShadow = true;
  group.add(sail1);
  const sail2 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 3), roofTileMat);
  sail2.position.set(0, 0.68, -0.34);
  sail2.scale.set(0.2, 1, 0.85);
  group.add(sail2);
  return group;
}
