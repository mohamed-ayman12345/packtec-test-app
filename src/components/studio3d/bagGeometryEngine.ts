import * as THREE from 'three';
import {
  Bag3DBagType,
  Bag3DHandleType,
  Bag3DPanelArtworkPlacement,
  Bag3DPanelKey,
  Bag3DPaperSubstrate,
} from '../../types';
import { createPanelCanvasTexture, createPaperBumpTexture, getSubstrateRoughness } from './bagTexturePipeline';

export interface BuiltBagSceneObject {
  group: THREE.Group;
  dispose: () => void;
}

function buildTwistedCordLoop(
  widthSpan: number,
  archHeight: number,
  zOffset: number,
  topY: number,
  colorHex: string,
  tubeRadius: number
): THREE.Mesh {
  const hw = widthSpan * 0.5;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-hw, topY - 0.16, zOffset),
    new THREE.Vector3(-hw * 0.92, topY + archHeight * 0.55, zOffset),
    new THREE.Vector3(0, topY + archHeight, zOffset),
    new THREE.Vector3(hw * 0.92, topY + archHeight * 0.55, zOffset),
    new THREE.Vector3(hw, topY - 0.16, zOffset),
  ]);
  const geo = new THREE.TubeGeometry(curve, 32, tubeRadius, 8, false);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.78,
    metalness: 0.04,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function buildFlatStrapLoop(
  widthSpan: number,
  archHeight: number,
  zOffset: number,
  topY: number,
  colorHex: string
): THREE.Mesh {
  const hw = widthSpan * 0.5;
  const strapW = Math.min(0.14, widthSpan * 0.12);
  const outer = new THREE.Shape();
  outer.moveTo(-hw, topY - 0.18);
  outer.lineTo(-hw, topY + archHeight * 0.45);
  outer.absarc(0, topY + archHeight * 0.45, hw, Math.PI, 0, true);
  outer.lineTo(hw, topY - 0.18);
  outer.lineTo(hw - strapW, topY - 0.18);
  outer.lineTo(hw - strapW, topY + archHeight * 0.45);
  outer.absarc(0, topY + archHeight * 0.45, Math.max(0.05, hw - strapW), 0, Math.PI, false);
  outer.lineTo(-hw + strapW, topY - 0.18);
  outer.closePath();

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.translate(0, 0, zOffset - 0.012);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.75,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function buildGussetGeometry(
  depth: number,
  height: number,
  inwardFold: number,
  isLeft: boolean
): THREE.BufferGeometry {
  // 2 vertical columns creating a crisp vertical V-crease fold inward along the gusset
  const xSign = isLeft ? -1 : 1;
  const xOuter = 0;
  const xFold = -xSign * Math.min(depth * 0.38, inwardFold);
  const halfD = depth / 2;
  const halfH = height / 2;

  const positions = new Float32Array([
    // Back half of gusset: (-halfD -> 0)
    xOuter, -halfH, -halfD,
    xFold, -halfH, 0,
    xFold, halfH, 0,
    xOuter, halfH, -halfD,
    // Front half of gusset: (0 -> +halfD)
    xFold, -halfH, 0,
    xOuter, -halfH, halfD,
    xOuter, halfH, halfD,
    xFold, halfH, 0,
  ]);
  const uvs = new Float32Array([
    0, 0, 0.5, 0, 0.5, 1, 0, 1,
    0.5, 0, 1, 0, 1, 1, 0.5, 1,
  ]);
  const indices = isLeft
    ? [0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]
    : [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export async function buildProceduralBag3D(params: {
  bagType: Bag3DBagType;
  handleType: Bag3DHandleType;
  widthCm: number;
  gussetCm: number;
  lengthCm: number;
  substrate: Bag3DPaperSubstrate;
  handleColor: string;
  panelPlacements: Partial<Record<Bag3DPanelKey, Bag3DPanelArtworkPlacement>>;
  maxAnisotropy?: number;
}): Promise<BuiltBagSceneObject> {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Normalize dimensions: 10 cm = 1.0 Three.js world unit
  const w = Math.max(0.8, (Number(params.widthCm) || 26) / 10);
  const rawG = Math.max(0.15, (Number(params.gussetCm) || 12) / 10);
  const h = Math.max(1.0, (Number(params.lengthCm) || 32) / 10);

  const isSheet = params.bagType === 'Sheet';
  const isEnvelope = params.bagType === 'Envelope';
  const isVBottom = params.bagType === 'V bottom';
  const isThermal = params.bagType === 'Thermal';

  const g = isSheet ? 0.04 : isEnvelope ? 0.14 : isVBottom ? Math.min(rawG, 0.45) : rawG;
  const roughness = getSubstrateRoughness(params.substrate);
  const bumpTex = createPaperBumpTexture();
  disposables.push(bumpTex);

  const panelAspects: Record<Bag3DPanelKey, number> = {
    front: w / h,
    back: w / h,
    leftGusset: Math.max(0.25, g / h),
    rightGusset: Math.max(0.25, g / h),
    bottom: Math.max(0.4, w / Math.max(0.2, g)),
    topFold: Math.max(1.2, w / 0.35),
  };

  const panelMaterials: Record<Bag3DPanelKey, THREE.MeshStandardMaterial> = {} as any;
  const panelKeys: Bag3DPanelKey[] = ['front', 'back', 'leftGusset', 'rightGusset', 'bottom', 'topFold'];

  await Promise.all(
    panelKeys.map(async (panel) => {
      const tex = await createPanelCanvasTexture({
        panel,
        substrate: params.substrate,
        placement: params.panelPlacements[panel],
        aspectRatio: panelAspects[panel],
        maxAnisotropy: params.maxAnisotropy,
      });
      disposables.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        bumpMap: bumpTex,
        bumpScale: 0.008,
        roughness,
        metalness: isThermal && panel === 'topFold' ? 0.35 : 0.02,
        side: THREE.DoubleSide,
      });
      disposables.push(mat);
      panelMaterials[panel] = mat;
    })
  );

  // Taper for V-bottom & Envelope bags
  const halfH = h / 2;
  const halfW = w / 2;
  const halfG = g / 2;

  if (isSheet) {
    // Stacked kraft / coated paper sheet slab with subtle top curl
    const sheetGeo = new THREE.BoxGeometry(w, 0.06, h * 0.85, 8, 1, 8);
    disposables.push(sheetGeo);
    const sheetMesh = new THREE.Mesh(sheetGeo, panelMaterials.front);
    sheetMesh.position.set(0, 0.03, 0);
    sheetMesh.castShadow = true;
    sheetMesh.receiveShadow = true;
    group.add(sheetMesh);
  } else {
    // Front Panel
    const frontGeo = new THREE.PlaneGeometry(w, h, 8, 8);
    disposables.push(frontGeo);
    const frontMesh = new THREE.Mesh(frontGeo, panelMaterials.front);
    frontMesh.position.set(0, halfH, halfG);
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;
    group.add(frontMesh);

    // Back Panel
    const backGeo = new THREE.PlaneGeometry(w, h, 8, 8);
    disposables.push(backGeo);
    const backMesh = new THREE.Mesh(backGeo, panelMaterials.back);
    backMesh.rotation.y = Math.PI;
    backMesh.position.set(0, halfH, -halfG);
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;
    group.add(backMesh);

    // Gussets (creased inward V-fold)
    const leftGeo = buildGussetGeometry(g, h, isVBottom || isEnvelope ? 0.02 : Math.min(0.14, g * 0.22), true);
    const rightGeo = buildGussetGeometry(g, h, isVBottom || isEnvelope ? 0.02 : Math.min(0.14, g * 0.22), false);
    disposables.push(leftGeo, rightGeo);

    const leftMesh = new THREE.Mesh(leftGeo, panelMaterials.leftGusset);
    leftMesh.position.set(-halfW, halfH, 0);
    leftMesh.castShadow = true;
    leftMesh.receiveShadow = true;
    group.add(leftMesh);

    const rightMesh = new THREE.Mesh(rightGeo, panelMaterials.rightGusset);
    rightMesh.position.set(halfW, halfH, 0);
    rightMesh.castShadow = true;
    rightMesh.receiveShadow = true;
    group.add(rightMesh);

    // Bottom Base
    const bottomGeo = new THREE.PlaneGeometry(w, g);
    disposables.push(bottomGeo);
    const bottomMesh = new THREE.Mesh(bottomGeo, panelMaterials.bottom);
    bottomMesh.rotation.x = Math.PI / 2;
    bottomMesh.position.set(0, 0.004, 0);
    bottomMesh.receiveShadow = true;
    group.add(bottomMesh);

    // Top Fold Lip / Inner Cuff
    const foldHeight = isEnvelope ? 0.42 : 0.16;
    const topFoldGeo = new THREE.PlaneGeometry(w * 0.996, foldHeight);
    disposables.push(topFoldGeo);
    const topFoldFront = new THREE.Mesh(topFoldGeo, panelMaterials.topFold);
    if (isEnvelope) {
      // Triangular/rectangular envelope flap angled slightly over front
      topFoldFront.position.set(0, h - foldHeight * 0.4, halfG + 0.02);
      topFoldFront.rotation.x = -0.18;
    } else {
      topFoldFront.position.set(0, h - foldHeight / 2, halfG - 0.012);
    }
    group.add(topFoldFront);

    // Inner dark cavity shadow floor near top so bag reads hollow
    const cavityGeo = new THREE.PlaneGeometry(w * 0.96, g * 0.92);
    const cavityMat = new THREE.MeshStandardMaterial({
      color: isThermal ? 0xc8d0d8 : 0x2a241f,
      roughness: isThermal ? 0.28 : 0.95,
      metalness: isThermal ? 0.72 : 0.0,
      side: THREE.DoubleSide,
    });
    disposables.push(cavityGeo, cavityMat);
    const cavityMesh = new THREE.Mesh(cavityGeo, cavityMat);
    cavityMesh.rotation.x = -Math.PI / 2;
    cavityMesh.position.set(0, h - 0.24, 0);
    group.add(cavityMesh);

    // Handles & Inner Reinforcement Patches
    const span = Math.min(w * 0.48, 1.35);
    const archH = Math.min(h * 0.34, 0.92);
    const patchGeo = new THREE.BoxGeometry(span * 1.18, 0.24, 0.015);
    const patchMat = new THREE.MeshStandardMaterial({
      color: params.substrate === 'KraftBrown' ? 0x9b6d3f : 0xe2e6ec,
      roughness: 0.85,
    });
    disposables.push(patchGeo, patchMat);

    if (params.handleType === 'Twist') {
      const fCord = buildTwistedCordLoop(span, archH, halfG - 0.03, h, params.handleColor, 0.032);
      const bCord = buildTwistedCordLoop(span, archH, -halfG + 0.03, h, params.handleColor, 0.032);
      const fPatch = new THREE.Mesh(patchGeo, patchMat);
      fPatch.position.set(0, h - 0.14, halfG - 0.018);
      const bPatch = new THREE.Mesh(patchGeo, patchMat);
      bPatch.position.set(0, h - 0.14, -halfG + 0.018);
      disposables.push(fCord.geometry, fCord.material as THREE.Material, bCord.geometry, bCord.material as THREE.Material);
      group.add(fCord, bCord, fPatch, bPatch);
    } else if (params.handleType === 'Flat') {
      const fStrap = buildFlatStrapLoop(span, archH * 0.92, halfG - 0.028, h, params.handleColor);
      const bStrap = buildFlatStrapLoop(span, archH * 0.92, -halfG + 0.028, h, params.handleColor);
      const fPatch = new THREE.Mesh(patchGeo, patchMat);
      fPatch.position.set(0, h - 0.14, halfG - 0.018);
      const bPatch = new THREE.Mesh(patchGeo, patchMat);
      bPatch.position.set(0, h - 0.14, -halfG + 0.018);
      disposables.push(fStrap.geometry, fStrap.material as THREE.Material, bStrap.geometry, bStrap.material as THREE.Material);
      group.add(fStrap, bStrap, fPatch, bPatch);
    } else if (params.handleType === 'Thermal') {
      // Insulated thermal zip/seal collar bar
      const barGeo = new THREE.BoxGeometry(w * 0.98, 0.09, g * 0.24);
      const barMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(params.handleColor || '#1e293b'),
        roughness: 0.45,
        metalness: 0.25,
      });
      disposables.push(barGeo, barMat);
      const barMesh = new THREE.Mesh(barGeo, barMat);
      barMesh.position.set(0, h + 0.02, 0);
      group.add(barMesh);
    } else if (params.handleType === 'SOS') {
      // Crisp double-folded SOS lip rim around top perimeter
      const rimGeo = new THREE.BoxGeometry(w + 0.018, 0.06, g + 0.018);
      const rimMat = new THREE.MeshStandardMaterial({
        color: params.substrate === 'KraftBrown' ? 0xa57442 : 0xeef1f5,
        roughness: 0.84,
      });
      disposables.push(rimGeo, rimMat);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(0, h - 0.03, 0);
      group.add(rim);
    }
  }

  return {
    group,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
