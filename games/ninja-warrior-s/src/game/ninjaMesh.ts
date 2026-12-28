import * as THREE from 'three';
import type { PlayerSimState } from './types';

export interface NinjaRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarfA: THREE.Mesh;
  scarfB: THREE.Mesh;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

export function createNinjaRig(shadowTexture: THREE.CanvasTexture): NinjaRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.72,
    metalness: 0.08,
  });
  const suitAccentMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.42,
    metalness: 0.1,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.35,
    metalness: 0.35,
  });
  const trimWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.55,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6b17a,
    roughness: 0.65,
    metalness: 0.0,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    roughness: 0.32,
    metalness: 0.25,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // Torso (primary silhouette)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.36), suitMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  bodyTilt.add(torso);

  // Front athletic V-chest stripe (-Z only)
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.05), suitAccentMat);
  chestStripe.position.set(0, 1.1, -0.175);
  bodyTilt.add(chestStripe);

  // Back athletic chevron badge (+Z, facing camera cleanly!)
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.05), goldTrimMat);
  backPanel.position.set(0, 1.14, 0.175);
  backPanel.rotation.z = Math.PI / 4;
  backPanel.scale.set(0.66, 0.66, 1);
  bodyTilt.add(backPanel);

  const backCore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.06), suitAccentMat);
  backCore.position.set(0, 1.14, 0.18);
  backCore.rotation.z = Math.PI / 4;
  backCore.scale.set(0.66, 0.66, 1);
  bodyTilt.add(backCore);

  // Shoulder pads for crisp athletic Ninja Warrior silhouette
  const padGeo = new THREE.BoxGeometry(0.24, 0.14, 0.38);
  const padL = new THREE.Mesh(padGeo, suitAccentMat);
  padL.position.set(-0.37, 1.4, 0);
  const padR = new THREE.Mesh(padGeo, suitAccentMat);
  padR.position.set(0.37, 1.4, 0);
  bodyTilt.add(padL, padR);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.4), suitAccentMat);
  belt.position.y = 0.78;
  bodyTilt.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.42), goldTrimMat);
  buckle.position.set(0, 0.78, 0);
  bodyTilt.add(buckle);

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 1.54, 0);
  bodyTilt.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.46), suitMat);
  skull.position.y = 0.22;
  skull.castShadow = true;
  head.add(skull);

  // Face cutout & determined eyes (facing -Z)
  const faceBand = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.06), skinMat);
  faceBand.position.set(0, 0.24, -0.22);
  head.add(faceBand);

  const eyeGeo = new THREE.BoxGeometry(0.08, 0.055, 0.03);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.09, 0.24, -0.25);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.09, 0.24, -0.25);
  head.add(eyeL, eyeR);

  // Red ninja headband + prominent twin trailing scarf ribbons behind head (+Z)
  const headband = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.1, 0.49), suitAccentMat);
  headband.position.y = 0.34;
  head.add(headband);

  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.12), goldTrimMat);
  knot.position.set(0, 0.34, 0.27);
  head.add(knot);

  const scarfGeoA = new THREE.BoxGeometry(0.11, 0.04, 0.54);
  scarfGeoA.translate(0, 0, 0.27);
  const scarfA = new THREE.Mesh(scarfGeoA, suitAccentMat);
  scarfA.position.set(-0.07, 0.33, 0.31);
  head.add(scarfA);

  const scarfGeoB = new THREE.BoxGeometry(0.095, 0.04, 0.66);
  scarfGeoB.translate(0, 0, 0.33);
  const scarfB = new THREE.Mesh(scarfGeoB, suitAccentMat);
  scarfB.position.set(0.07, 0.32, 0.31);
  head.add(scarfB);

  // Arms (pivoted at shoulder)
  const buildArm = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.43, 1.38, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.58, 0.2), suitMat);
    upper.position.y = -0.26;
    upper.castShadow = true;
    g.add(upper);

    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), suitAccentMat);
    wrap.position.y = -0.46;
    g.add(wrap);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.17), skinMat);
    hand.position.y = -0.58;
    g.add(hand);
    return g;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyTilt.add(leftArm, rightArm);

  // Legs (pivoted at hip)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.17, 0.72, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.62, 0.23), suitMat);
    thigh.position.y = -0.31;
    thigh.castShadow = true;
    g.add(thigh);

    const shinWrap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.25), trimWhiteMat);
    shinWrap.position.y = -0.5;
    g.add(shinWrap);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.34), shoeMat);
    shoe.position.set(0, -0.65, -0.05);
    shoe.castShadow = true;
    g.add(shoe);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.18), suitAccentMat);
    stripe.position.set(0, -0.66, -0.14);
    g.add(stripe);
    return g;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyTilt.add(leftLeg, rightLeg);

  // Contact shadow disc placed independently on nearest deck surface below player
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 20), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;

  return {
    root,
    bodyTilt,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfA,
    scarfB,
    contactShadow,
    dispose() {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      suitMat.dispose();
      suitAccentMat.dispose();
      goldTrimMat.dispose();
      trimWhiteMat.dispose();
      skinMat.dispose();
      shoeMat.dispose();
      eyeMat.dispose();
      contactShadow.geometry.dispose();
      contactShadowMat.dispose();
    },
  };
}

export function updateNinjaAnimation(
  rig: NinjaRig,
  player: PlayerSimState,
  elapsed: number
): void {
  rig.root.position.set(player.x, player.y, player.z);
  rig.root.rotation.y = player.yaw;
  rig.root.scale.set(player.squashX, player.squashY, player.squashX);

  const speed = Math.hypot(player.vx, player.vz);
  const sway = Math.sin(elapsed * (6.5 + speed * 0.8));

  // Flowing scarf trails behind velocity
  rig.scarfA.rotation.x = -0.18 - Math.min(0.6, speed * 0.045) + sway * 0.14;
  rig.scarfA.rotation.y = Math.sin(elapsed * 5.2) * 0.18;
  rig.scarfB.rotation.x = -0.26 - Math.min(0.7, speed * 0.05) - sway * 0.16;
  rig.scarfB.rotation.y = Math.cos(elapsed * 6.0) * 0.22;

  // Reset base tilt
  rig.bodyTilt.position.y = 0;
  rig.bodyTilt.rotation.x = 0;
  rig.bodyTilt.rotation.z = 0;
  rig.head.rotation.x = 0;

  switch (player.animState) {
    case 'idle': {
      const breath = Math.sin(elapsed * 3.0);
      rig.bodyTilt.position.y = breath * 0.025;
      rig.leftArm.rotation.x = 0.08 + breath * 0.05;
      rig.rightArm.rotation.x = -0.08 - breath * 0.05;
      rig.leftArm.rotation.z = -0.18;
      rig.rightArm.rotation.z = 0.18;
      rig.leftLeg.rotation.x = 0;
      rig.rightLeg.rotation.x = 0;
      break;
    }
    case 'walk':
    case 'sprint': {
      const isSprint = player.animState === 'sprint';
      const amp = isSprint ? 0.95 : 0.65;
      const swing = Math.sin(player.stridePhase) * amp;
      rig.bodyTilt.position.y = Math.abs(Math.cos(player.stridePhase)) * (isSprint ? 0.09 : 0.05);
      rig.bodyTilt.rotation.x = isSprint ? -0.22 : -0.1;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = isSprint ? -swing * 0.95 : -swing * 0.78;
      rig.rightArm.rotation.x = isSprint ? swing * 0.95 : swing * 0.78;
      rig.leftArm.rotation.z = -0.18;
      rig.rightArm.rotation.z = 0.18;
      break;
    }
    case 'jump': {
      rig.bodyTilt.rotation.x = -0.14;
      rig.leftArm.rotation.x = -2.3;
      rig.rightArm.rotation.x = -2.3;
      rig.leftArm.rotation.z = -0.25;
      rig.rightArm.rotation.z = 0.25;
      rig.leftLeg.rotation.x = 0.55;
      rig.rightLeg.rotation.x = -0.45;
      break;
    }
    case 'fall': {
      const flail = Math.sin(elapsed * 16) * 0.3;
      rig.bodyTilt.rotation.x = 0.08;
      rig.leftArm.rotation.x = -2.1 + flail;
      rig.rightArm.rotation.x = -2.1 - flail;
      rig.leftArm.rotation.z = -0.5;
      rig.rightArm.rotation.z = 0.5;
      rig.leftLeg.rotation.x = -0.25 + flail * 0.5;
      rig.rightLeg.rotation.x = 0.35 - flail * 0.5;
      break;
    }
    case 'grab': {
      rig.bodyTilt.rotation.x = Math.sin(elapsed * 4) * 0.18;
      rig.leftArm.rotation.x = -3.0;
      rig.rightArm.rotation.x = -3.0;
      rig.leftArm.rotation.z = -0.15;
      rig.rightArm.rotation.z = 0.15;
      rig.leftLeg.rotation.x = 0.25;
      rig.rightLeg.rotation.x = 0.4;
      break;
    }
    case 'climb': {
      const reach = Math.sin(player.stridePhase) * 0.65;
      rig.bodyTilt.rotation.x = -0.05;
      rig.leftArm.rotation.x = -2.3 + reach;
      rig.rightArm.rotation.x = -2.3 - reach;
      rig.leftArm.rotation.z = -0.28;
      rig.rightArm.rotation.z = 0.28;
      rig.leftLeg.rotation.x = 0.5 - reach * 0.7;
      rig.rightLeg.rotation.x = 0.5 + reach * 0.7;
      break;
    }
    case 'splash': {
      rig.bodyTilt.rotation.x = 0.5;
      rig.leftArm.rotation.x = -2.6;
      rig.rightArm.rotation.x = -2.4;
      rig.leftLeg.rotation.x = -0.4;
      rig.rightLeg.rotation.x = 0.4;
      break;
    }
    case 'win': {
      const cheer = Math.sin(elapsed * 9);
      rig.bodyTilt.position.y = Math.abs(cheer) * 0.18;
      rig.leftArm.rotation.x = -2.85 + cheer * 0.2;
      rig.rightArm.rotation.x = -2.85 - cheer * 0.2;
      rig.leftArm.rotation.z = -0.4;
      rig.rightArm.rotation.z = 0.4;
      rig.leftLeg.rotation.x = 0.15;
      rig.rightLeg.rotation.x = -0.15;
      break;
    }
  }
}
