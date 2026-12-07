import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AnyPieceSymbol } from '../../shared/fairyPieces';

const geometryCache = new Map<AnyPieceSymbol, THREE.BufferGeometry>();

function latheFromProfile(points: [number, number][], segments = 32): THREE.BufferGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(vecs, segments);
  geom.computeVertexNormals();
  return geom;
}

function normalizeForMerge(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  // Remove uv if inconsistent across geometries
  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  return nonIndexed;
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeForMerge);
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    return new THREE.CylinderGeometry(0.25, 0.32, 0.8, 24);
  }
  merged.computeVertexNormals();
  return merged;
}

function buildPawn(): THREE.BufferGeometry {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.33, 0.0],
    [0.33, 0.06],
    [0.29, 0.09],
    [0.26, 0.14],
    [0.20, 0.19],
    [0.14, 0.36],
    [0.11, 0.50],
    [0.17, 0.53],
    [0.17, 0.56],
    [0.10, 0.58],
    [0.0, 0.58],
  ]);

  const head = new THREE.SphereGeometry(0.165, 28, 20);
  head.translate(0, 0.72, 0);

  return safeMerge([body, head]);
}

function buildRook(): THREE.BufferGeometry {
  const base = latheFromProfile([
    [0.0, 0.0],
    [0.36, 0.0],
    [0.36, 0.07],
    [0.31, 0.11],
    [0.28, 0.17],
    [0.22, 0.22],
    [0.19, 0.55],
    [0.24, 0.62],
    [0.26, 0.66],
    [0.26, 0.76],
    [0.0, 0.76],
  ]);

  const parts: THREE.BufferGeometry[] = [base];
  const battlementCount = 6;
  for (let i = 0; i < battlementCount; i++) {
    const angle = (i / battlementCount) * Math.PI * 2;
    const merlon = new THREE.BoxGeometry(0.11, 0.14, 0.11);
    merlon.rotateY(-angle);
    merlon.translate(Math.cos(angle) * 0.19, 0.82, Math.sin(angle) * 0.19);
    parts.push(merlon);
  }

  return safeMerge(parts);
}

function buildKnight(): THREE.BufferGeometry {
  const pedestal = latheFromProfile([
    [0.0, 0.0],
    [0.36, 0.0],
    [0.36, 0.07],
    [0.31, 0.11],
    [0.28, 0.16],
    [0.22, 0.22],
    [0.22, 0.26],
    [0.0, 0.26],
  ]);

  // Sculpted horse head & neck silhouette in XY plane (snout faces +X, then rotated to face -Z)
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, 0.24);
  shape.lineTo(0.16, 0.24);
  shape.quadraticCurveTo(0.17, 0.39, 0.10, 0.51);
  shape.lineTo(0.24, 0.55); // lower jaw
  shape.quadraticCurveTo(0.30, 0.60, 0.27, 0.67); // muzzle
  shape.lineTo(0.08, 0.78); // forehead
  shape.lineTo(0.05, 0.89); // ear tip
  shape.lineTo(-0.02, 0.82); // crown
  shape.quadraticCurveTo(-0.18, 0.75, -0.22, 0.56); // mane curve
  shape.quadraticCurveTo(-0.24, 0.38, -0.18, 0.24);

  const head = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 3,
    curveSegments: 14,
  });
  // Center extrusion along Z, then rotate so snout (+X) points toward -Z (White forward)
  head.translate(0, 0, -0.09);
  head.rotateY(Math.PI / 2);

  // Subtle mane ridge
  const maneShape = new THREE.Shape();
  maneShape.moveTo(-0.19, 0.28);
  maneShape.quadraticCurveTo(-0.26, 0.54, -0.04, 0.82);
  maneShape.lineTo(-0.09, 0.76);
  maneShape.quadraticCurveTo(-0.20, 0.54, -0.14, 0.28);
  const mane = new THREE.ExtrudeGeometry(maneShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  mane.translate(0, 0, -0.03);
  mane.rotateY(Math.PI / 2);

  return safeMerge([pedestal, head, mane]);
}

function buildBishop(): THREE.BufferGeometry {
  const stem = latheFromProfile([
    [0.0, 0.0],
    [0.36, 0.0],
    [0.36, 0.07],
    [0.31, 0.11],
    [0.27, 0.16],
    [0.20, 0.22],
    [0.14, 0.46],
    [0.12, 0.58],
    [0.19, 0.62],
    [0.19, 0.65],
    [0.12, 0.67],
    [0.0, 0.67],
  ]);

  const mitre = latheFromProfile([
    [0.0, 0.66],
    [0.14, 0.68],
    [0.19, 0.76],
    [0.17, 0.86],
    [0.10, 0.96],
    [0.03, 1.03],
    [0.0, 1.04],
  ]);

  const finial = new THREE.SphereGeometry(0.055, 18, 14);
  finial.translate(0, 1.07, 0);

  return safeMerge([stem, mitre, finial]);
}

function buildQueen(): THREE.BufferGeometry {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.39, 0.0],
    [0.39, 0.075],
    [0.33, 0.12],
    [0.29, 0.18],
    [0.22, 0.24],
    [0.15, 0.54],
    [0.13, 0.72],
    [0.22, 0.76],
    [0.22, 0.80],
    [0.16, 0.83],
    [0.23, 0.99],
    [0.19, 1.02],
    [0.14, 1.00],
    [0.0, 1.02],
  ]);

  const parts: THREE.BufferGeometry[] = [body];

  // Crown points
  const points = 8;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const pearl = new THREE.SphereGeometry(0.038, 12, 10);
    pearl.translate(Math.cos(a) * 0.21, 1.05, Math.sin(a) * 0.21);
    parts.push(pearl);
  }

  const dome = new THREE.SphereGeometry(0.14, 22, 14);
  dome.scale(1, 0.65, 1);
  dome.translate(0, 1.04, 0);
  parts.push(dome);

  const finial = new THREE.SphereGeometry(0.055, 16, 12);
  finial.translate(0, 1.15, 0);
  parts.push(finial);

  return safeMerge(parts);
}

function buildKing(): THREE.BufferGeometry {
  const body = latheFromProfile([
    [0.0, 0.0],
    [0.40, 0.0],
    [0.40, 0.08],
    [0.34, 0.13],
    [0.30, 0.19],
    [0.22, 0.26],
    [0.16, 0.58],
    [0.14, 0.78],
    [0.23, 0.82],
    [0.23, 0.87],
    [0.16, 0.90],
    [0.22, 1.07],
    [0.17, 1.12],
    [0.0, 1.14],
  ]);

  const verticalCross = new THREE.BoxGeometry(0.065, 0.24, 0.065);
  verticalCross.translate(0, 1.26, 0);

  const horizontalCross = new THREE.BoxGeometry(0.18, 0.06, 0.065);
  horizontalCross.translate(0, 1.29, 0);

  return safeMerge([body, verticalCross, horizontalCross]);
}

function buildKnightHeadOnly(scale = 1, yOffset = 0): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, 0.24);
  shape.lineTo(0.16, 0.24);
  shape.quadraticCurveTo(0.17, 0.39, 0.10, 0.51);
  shape.lineTo(0.24, 0.55);
  shape.quadraticCurveTo(0.30, 0.60, 0.27, 0.67);
  shape.lineTo(0.08, 0.78);
  shape.lineTo(0.05, 0.89);
  shape.lineTo(-0.02, 0.82);
  shape.quadraticCurveTo(-0.18, 0.75, -0.22, 0.56);
  shape.quadraticCurveTo(-0.24, 0.38, -0.18, 0.24);

  const head = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 3,
    curveSegments: 14,
  });
  head.translate(0, 0, -0.09);
  head.rotateY(Math.PI / 2);
  if (scale !== 1) head.scale(scale, scale, scale);
  if (yOffset !== 0) head.translate(0, yOffset, 0);
  return head;
}

function buildArchbishop(): THREE.BufferGeometry {
  // Knight + Bishop: Knight horse head with Bishop mitre spire & finial orb
  const pedestal = latheFromProfile([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.37, 0.075],
    [0.31, 0.12],
    [0.28, 0.18],
    [0.21, 0.24],
    [0.21, 0.29],
    [0.0, 0.29],
  ]);
  const horse = buildKnightHeadOnly(0.95, 0.05);
  const mitre = latheFromProfile([
    [0.0, 0.76],
    [0.12, 0.78],
    [0.15, 0.88],
    [0.08, 1.02],
    [0.02, 1.12],
    [0.0, 1.13],
  ]);
  mitre.translate(0, 0, 0.03);
  const orb = new THREE.SphereGeometry(0.055, 16, 12);
  orb.translate(0, 1.17, 0.03);
  return safeMerge([pedestal, horse, mitre, orb]);
}

function buildChancellor(): THREE.BufferGeometry {
  // Rook + Knight: Castle turret pedestal & battlements with Knight crest emerging on top
  const tower = latheFromProfile([
    [0.0, 0.0],
    [0.38, 0.0],
    [0.38, 0.075],
    [0.32, 0.12],
    [0.29, 0.18],
    [0.22, 0.24],
    [0.20, 0.56],
    [0.26, 0.62],
    [0.26, 0.70],
    [0.0, 0.70],
  ]);
  const parts: THREE.BufferGeometry[] = [tower];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const merlon = new THREE.BoxGeometry(0.10, 0.12, 0.10);
    merlon.rotateY(-a);
    merlon.translate(Math.cos(a) * 0.20, 0.74, Math.sin(a) * 0.20);
    parts.push(merlon);
  }
  const crest = buildKnightHeadOnly(0.84, 0.48);
  parts.push(crest);
  return safeMerge(parts);
}

function buildAmazon(): THREE.BufferGeometry {
  // Queen + Knight: Royal Queen base & pearl coronet fused with forward-facing horse crest & spire
  const base = latheFromProfile([
    [0.0, 0.0],
    [0.40, 0.0],
    [0.40, 0.08],
    [0.34, 0.13],
    [0.30, 0.19],
    [0.23, 0.26],
    [0.17, 0.52],
    [0.24, 0.57],
    [0.24, 0.63],
    [0.0, 0.63],
  ]);
  const parts: THREE.BufferGeometry[] = [base];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spike = new THREE.ConeGeometry(0.045, 0.16, 10);
    spike.translate(Math.cos(a) * 0.20, 0.69, Math.sin(a) * 0.20);
    parts.push(spike);
  }
  const horse = buildKnightHeadOnly(0.92, 0.40);
  parts.push(horse);
  const crownOrb = new THREE.SphereGeometry(0.065, 16, 12);
  crownOrb.translate(0, 1.24, 0.03);
  parts.push(crownOrb);
  return safeMerge(parts);
}

function buildRoyalGuard(): THREE.BufferGeometry {
  // King + Rook: Heavy Castle Rook body topped with King's imperial crown & 3D cross
  const tower = latheFromProfile([
    [0.0, 0.0],
    [0.39, 0.0],
    [0.39, 0.08],
    [0.33, 0.13],
    [0.29, 0.19],
    [0.22, 0.25],
    [0.20, 0.68],
    [0.27, 0.74],
    [0.27, 0.86],
    [0.20, 0.90],
    [0.23, 1.04],
    [0.17, 1.09],
    [0.0, 1.11],
  ]);
  const parts: THREE.BufferGeometry[] = [tower];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const buttress = new THREE.BoxGeometry(0.09, 0.42, 0.09);
    buttress.rotateY(-a);
    buttress.translate(Math.cos(a) * 0.21, 0.47, Math.sin(a) * 0.21);
    parts.push(buttress);
  }
  const vCross = new THREE.BoxGeometry(0.065, 0.24, 0.065);
  vCross.translate(0, 1.22, 0);
  const hCross = new THREE.BoxGeometry(0.18, 0.06, 0.065);
  hCross.translate(0, 1.25, 0);
  parts.push(vCross, hCross);
  return safeMerge(parts);
}

function buildCentaur(): THREE.BufferGeometry {
  // King + Knight: Knight horse body topped with King's imperial cross crown
  const pedestal = latheFromProfile([
    [0.0, 0.0],
    [0.38, 0.0],
    [0.38, 0.08],
    [0.32, 0.12],
    [0.28, 0.18],
    [0.22, 0.25],
    [0.0, 0.25],
  ]);
  const horse = buildKnightHeadOnly(1.02, 0.04);
  const vCross = new THREE.BoxGeometry(0.06, 0.24, 0.06);
  vCross.translate(0, 1.04, 0.02);
  const hCross = new THREE.BoxGeometry(0.17, 0.055, 0.06);
  hCross.translate(0, 1.07, 0.02);
  return safeMerge([pedestal, horse, vCross, hCross]);
}

function buildDragon(): THREE.BufferGeometry {
  // King + Bishop: Bishop mitre flanked by swept wing-fins + King's cross finial
  const stem = latheFromProfile([
    [0.0, 0.0],
    [0.38, 0.0],
    [0.38, 0.075],
    [0.32, 0.12],
    [0.28, 0.17],
    [0.21, 0.23],
    [0.15, 0.56],
    [0.21, 0.62],
    [0.14, 0.66],
    [0.20, 0.78],
    [0.15, 0.92],
    [0.06, 1.05],
    [0.0, 1.07],
  ]);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.10, 0.42);
  wingShape.lineTo(0.36, 0.68);
  wingShape.lineTo(0.30, 0.92);
  wingShape.lineTo(0.14, 0.76);
  wingShape.lineTo(0.10, 0.42);

  const rightWing = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  rightWing.translate(0, 0, -0.025);

  const leftWing = rightWing.clone();
  leftWing.scale(-1, 1, 1);

  const vCross = new THREE.BoxGeometry(0.06, 0.20, 0.06);
  vCross.translate(0, 1.18, 0);
  const hCross = new THREE.BoxGeometry(0.16, 0.055, 0.06);
  hCross.translate(0, 1.21, 0);

  return safeMerge([stem, rightWing, leftWing, vCross, hCross]);
}

function buildNightrider(): THREE.BufferGeometry {
  // Super-Knight: Twin-crested aerodynamic Knight with swept dorsal blades
  const pedestal = latheFromProfile([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.37, 0.075],
    [0.31, 0.12],
    [0.27, 0.18],
    [0.21, 0.25],
    [0.0, 0.25],
  ]);
  const horse = buildKnightHeadOnly(1.04, 0.02);
  const hornL = new THREE.ConeGeometry(0.045, 0.24, 10);
  hornL.rotateX(-0.35);
  hornL.translate(-0.08, 0.98, 0.02);
  const hornR = new THREE.ConeGeometry(0.045, 0.24, 10);
  hornR.rotateX(-0.35);
  hornR.translate(0.08, 0.98, 0.02);
  const dorsal = new THREE.BoxGeometry(0.06, 0.34, 0.14);
  dorsal.rotateX(0.35);
  dorsal.translate(0, 0.56, 0.18);
  return safeMerge([pedestal, horse, hornL, hornR, dorsal]);
}

export function getPieceGeometry(type: AnyPieceSymbol): THREE.BufferGeometry {
  const cached = geometryCache.get(type);
  if (cached) return cached;

  let geom: THREE.BufferGeometry;
  switch (type) {
    case 'p':
      geom = buildPawn();
      break;
    case 'r':
      geom = buildRook();
      break;
    case 'n':
      geom = buildKnight();
      break;
    case 'b':
      geom = buildBishop();
      break;
    case 'q':
      geom = buildQueen();
      break;
    case 'k':
      geom = buildKing();
      break;
    case 'a':
      geom = buildArchbishop();
      break;
    case 'c':
      geom = buildChancellor();
      break;
    case 'm':
      geom = buildAmazon();
      break;
    case 'g':
      geom = buildRoyalGuard();
      break;
    case 'u':
      geom = buildCentaur();
      break;
    case 'd':
      geom = buildDragon();
      break;
    case 'h':
      geom = buildNightrider();
      break;
  }

  geometryCache.set(type, geom);
  return geom;
}
