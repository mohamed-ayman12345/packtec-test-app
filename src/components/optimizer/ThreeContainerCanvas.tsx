import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ContainerProfile, PlacedBox, PalletConfig, CenterOfGravity } from './types';
import {
  Maximize2,
  Eye,
  Crosshair,
  AlertOctagon,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  RotateCw,
  CheckCircle2,
  X,
  Layers,
  Sparkles,
} from 'lucide-react';

interface ThreeContainerCanvasProps {
  container: ContainerProfile;
  placedBoxes: PlacedBox[];
  palletConfig: PalletConfig;
  cog: CenterOfGravity;
  currentWall: number; // -1 for ALL
  totalWalls: number;
  showCoG: boolean;
  showStackWarnings: boolean;
  onSelectBox: (box: PlacedBox | null) => void;
  selectedBox: PlacedBox | null;
  onUpdateBoxPosition?: (boxId: string, newCoords: { x: number; y: number; z: number; bw?: number; bh?: number; bd?: number }) => boolean;
  isAnimating?: boolean;
}

export const ThreeContainerCanvas: React.FC<ThreeContainerCanvasProps> = ({
  container,
  placedBoxes,
  palletConfig,
  cog,
  currentWall,
  totalWalls,
  showCoG,
  showStackWarnings,
  onSelectBox,
  selectedBox,
  onUpdateBoxPosition,
  isAnimating = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Three.js internal references
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const containerGroupRef = useRef<THREE.Group | null>(null);
  const boxesGroupRef = useRef<THREE.Group | null>(null);
  const cogGroupRef = useRef<THREE.Group | null>(null);
  const boxMeshMapRef = useRef<Map<string, THREE.Mesh>>(new Map());

  // Interactive Hover & Tooltip State
  const [hoveredBox, setHoveredBox] = useState<PlacedBox | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);
  const [cameraPreset, setCameraPreset] = useState<'3d' | 'top' | 'front' | 'side'>('3d');
  const [moveError, setMoveError] = useState<string | null>(null);

  // Initialize Scene, Camera, Renderer, Controls
  useEffect(() => {
    if (!canvasRef.current || !mountRef.current) return;

    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight || 560;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 1000);
    camera.position.set(15, 9, 12);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxDistance = 60;
    controls.minDistance = 2;
    controls.target.set(container.L / 200, container.H / 200, container.W / 200);
    controlsRef.current = controls;

    // Lighting setup
    const ambLight = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(container.L / 100 + 5, 20, container.W / 100 + 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x90b0e0, 0.35);
    fillLight.position.set(-8, 12, -8);
    scene.add(fillLight);

    // Groups
    const cGroup = new THREE.Group();
    scene.add(cGroup);
    containerGroupRef.current = cGroup;

    const bGroup = new THREE.Group();
    scene.add(bGroup);
    boxesGroupRef.current = bGroup;

    const cogGroup = new THREE.Group();
    scene.add(cogGroup);
    cogGroupRef.current = cogGroup;

    // Animation render loop
    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();

      // Gentle rotation for CoG rings if visible
      if (cogGroupRef.current && showCoG) {
        const ring = cogGroupRef.current.getObjectByName('cogRing');
        if (ring) ring.rotation.z += 0.01;
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!mountRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      controls.dispose();
    };
  }, []);

  // Update Container Geometry & Pallet Visuals
  useEffect(() => {
    if (!containerGroupRef.current) return;
    const g = containerGroupRef.current;
    while (g.children.length > 0) g.remove(g.children[0]);

    const L = container.L / 100;
    const W = container.W / 100;
    const H = container.H / 100;

    // Container Floor
    const floorGeo = new THREE.PlaneGeometry(L, W);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x111622,
      roughness: 0.85,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(L / 2, 0.001, W / 2);
    floor.receiveShadow = true;
    g.add(floor);

    // Floor Grid lines
    const gridHelper = new THREE.GridHelper(Math.max(L, W), 20, 0x1e293b, 0x0f172a);
    gridHelper.position.set(L / 2, 0.002, W / 2);
    g.add(gridHelper);

    // Wireframe Container Frame
    const frameGeo = new THREE.BoxGeometry(L, H, W);
    const frameEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(frameGeo),
      new THREE.LineBasicMaterial({ color: 0x334155, linewidth: 2 })
    );
    frameEdges.position.set(L / 2, H / 2, W / 2);
    g.add(frameEdges);

    // Transparent back and left walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(L, H), wallMat);
    backWall.position.set(L / 2, H / 2, 0);
    g.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(0, H / 2, W / 2);
    g.add(leftWall);

    // Door indicator at X = L (Door entrance)
    const doorPoints = [
      new THREE.Vector3(L, 0, 0),
      new THREE.Vector3(L, H, 0),
      new THREE.Vector3(L, H, W),
      new THREE.Vector3(L, 0, W),
      new THREE.Vector3(L, 0, 0),
    ];
    const doorLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(doorPoints),
      new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.5 })
    );
    g.add(doorLine);

    // Add Pallet Meshes & No-Load Zone if Pallets enabled
    if (palletConfig.enabled) {
      const ph = palletConfig.H / 100;
      const palAcross = Math.min(palletConfig.L, palletConfig.W);
      const palAlong = Math.max(palletConfig.L, palletConfig.W);
      const lanes = Math.floor(container.W / palAcross);
      const usableW = (lanes * palAcross) / 100;
      const palMat = new THREE.MeshStandardMaterial({ color: 0x8b6914, roughness: 0.9 });

      let px = 0;
      while (px + palAlong <= container.L + 1) {
        for (let li = 0; li < lanes; li++) {
          const pz = (li * palAcross) / 100;
          const pMesh = new THREE.Mesh(
            new THREE.BoxGeometry((palAlong / 100) * 0.96, ph, (palAcross / 100) * 0.96),
            palMat
          );
          pMesh.position.set((px + palAlong / 2) / 100, ph / 2, pz + palAcross / 200);
          pMesh.receiveShadow = true;
          g.add(pMesh);
        }
        px += palAlong;
      }

      // No-load side gap indicator
      const gapW = container.W / 100 - usableW;
      if (gapW > 0.05) {
        const gapMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
        });
        const gapMesh = new THREE.Mesh(new THREE.PlaneGeometry(L, gapW), gapMat);
        gapMesh.rotation.x = -Math.PI / 2;
        gapMesh.position.set(L / 2, 0.003, usableW + gapW / 2);
        g.add(gapMesh);
      }
    }

    if (controlsRef.current) {
      controlsRef.current.target.set(L / 2, H / 2, W / 2);
    }
  }, [container, palletConfig]);

  // Update Box Meshes
  useEffect(() => {
    if (!boxesGroupRef.current) return;
    const bGroup = boxesGroupRef.current;
    while (bGroup.children.length > 0) bGroup.remove(bGroup.children[0]);
    boxMeshMapRef.current.clear();

    placedBoxes.forEach((box) => {
      const isSelected = selectedBox?.id === box.id;
      const isOverloaded = showStackWarnings && box.isOverloaded;

      // Visibility filter based on currentWall
      let isVisible = true;
      let opacity = 0.94;
      if (currentWall !== -1) {
        if (box.wall === currentWall) {
          isVisible = true;
          opacity = 0.98;
        } else if (box.wall < currentWall) {
          isVisible = true;
          opacity = 0.12; // Translucent previous walls
        } else {
          isVisible = false;
        }
      }

      if (!isVisible) return;

      const sx = (box.bw / 100) * 0.96;
      const sy = (box.bh / 100) * 0.96;
      const sz = (box.bd / 100) * 0.96;

      const geo = new THREE.BoxGeometry(sx, sy, sz);

      let boxColor = box.color;
      let emissive = 0x000000;
      if (isSelected) {
        emissive = 0x0ea5e9;
      } else if (isOverloaded) {
        boxColor = 0xef4444; // Warning red
        emissive = 0x7f1d1d;
      }

      const mat = new THREE.MeshStandardMaterial({
        color: boxColor,
        roughness: 0.45,
        metalness: 0.08,
        transparent: opacity < 0.9,
        opacity: opacity,
        emissive: emissive,
        emissiveIntensity: isSelected ? 0.4 : isOverloaded ? 0.3 : 0,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(box.x / 100, box.y / 100, box.z / 100);
      mesh.castShadow = opacity > 0.5;
      mesh.receiveShadow = opacity > 0.5;

      // Outlines
      const edgeColor = isSelected ? 0x38bdf8 : isOverloaded ? 0xf87171 : 0x000000;
      const edgeMat = new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: isSelected ? 0.8 : 0.3,
        linewidth: isSelected ? 2 : 1,
      });
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
      mesh.add(edges);

      mesh.userData = { boxId: box.id, boxData: box };
      bGroup.add(mesh);
      boxMeshMapRef.current.set(box.id, mesh);
    });
  }, [placedBoxes, currentWall, selectedBox, showStackWarnings]);

  // Update Visual Center of Gravity (CoG) Target and Laser Lines
  useEffect(() => {
    if (!cogGroupRef.current) return;
    const g = cogGroupRef.current;
    while (g.children.length > 0) g.remove(g.children[0]);

    if (!showCoG || placedBoxes.length === 0) return;

    const cx = cog.x / 100;
    const cy = cog.y / 100;
    const cz = cog.z / 100;
    const L = container.L / 100;
    const W = container.W / 100;

    // CoG Target Sphere (Gyroscopic Center)
    const sphereGeo = new THREE.SphereGeometry(0.2, 16, 16);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24, // Amber
      emissive: 0xf59e0b,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.set(cx, cy, cz);
    g.add(sphere);

    // Rotating Gyro ring
    const ringGeo = new THREE.TorusGeometry(0.35, 0.02, 16, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.name = 'cogRing';
    ring.position.set(cx, cy, cz);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    // Vertical Laser Drop-Line to Floor
    const dropPoints = [new THREE.Vector3(cx, cy, cz), new THREE.Vector3(cx, 0.01, cz)];
    const dropLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(dropPoints),
      new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 0.2, gapSize: 0.1 })
    );
    dropLine.computeLineDistances();
    g.add(dropLine);

    // Floor Target Bullseye
    const floorRingGeo = new THREE.RingGeometry(0.1, 0.45, 32);
    const floorRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    });
    const floorTarget = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorTarget.rotation.x = -Math.PI / 2;
    floorTarget.position.set(cx, 0.005, cz);
    g.add(floorTarget);

    // Lateral projection line across width
    const latPoints = [new THREE.Vector3(cx, 0.02, 0), new THREE.Vector3(cx, 0.02, W)];
    const latLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(latPoints),
      new THREE.LineDashedMaterial({ color: 0x60a5fa, dashSize: 0.3, gapSize: 0.2 })
    );
    latLine.computeLineDistances();
    g.add(latLine);

    // Ideal center reference marker (Blue diamond on floor)
    const idealPoints = [
      new THREE.Vector3(L / 2 - 0.2, 0.004, W / 2),
      new THREE.Vector3(L / 2, 0.004, W / 2 + 0.2),
      new THREE.Vector3(L / 2 + 0.2, 0.004, W / 2),
      new THREE.Vector3(L / 2, 0.004, W / 2 - 0.2),
      new THREE.Vector3(L / 2 - 0.2, 0.004, W / 2),
    ];
    const idealMarker = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(idealPoints),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    g.add(idealMarker);
  }, [cog, showCoG, placedBoxes, container]);

  // Raycasting Click & Hover Interaction
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!rendererRef.current || !cameraRef.current || !boxesGroupRef.current) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, cameraRef.current);
    const intersects = raycaster.intersectObjects(boxesGroupRef.current.children, true);

    if (intersects.length > 0) {
      let topObj: THREE.Object3D | null = intersects[0].object;
      while (topObj && !topObj.userData?.boxData && topObj.parent) {
        topObj = topObj.parent;
      }
      if (topObj && topObj.userData?.boxData) {
        onSelectBox(topObj.userData.boxData);
        return;
      }
    }

    // Clicked empty space
    onSelectBox(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!rendererRef.current || !cameraRef.current || !boxesGroupRef.current) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, cameraRef.current);
    const intersects = raycaster.intersectObjects(boxesGroupRef.current.children, true);

    if (intersects.length > 0) {
      let topObj: THREE.Object3D | null = intersects[0].object;
      while (topObj && !topObj.userData?.boxData && topObj.parent) {
        topObj = topObj.parent;
      }
      if (topObj && topObj.userData?.boxData) {
        setHoveredBox(topObj.userData.boxData);
        setTooltipPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        return;
      }
    }

    setHoveredBox(null);
  };

  // Camera Presets
  const setCameraView = (view: '3d' | 'top' | 'front' | 'side') => {
    if (!cameraRef.current || !controlsRef.current) return;
    setCameraPreset(view);
    const L = container.L / 100;
    const H = container.H / 100;
    const W = container.W / 100;
    const cx = L / 2;
    const cy = H / 2;
    const cz = W / 2;

    controlsRef.current.target.set(cx, cy, cz);

    switch (view) {
      case '3d':
        cameraRef.current.position.set(cx + L * 0.9, cy + H * 1.5, cz + W * 1.4);
        break;
      case 'top':
        cameraRef.current.position.set(cx, cy + Math.max(L, W) * 1.4, cz);
        break;
      case 'front':
        cameraRef.current.position.set(cx + L * 1.2, cy, cz);
        break;
      case 'side':
        cameraRef.current.position.set(cx, cy, cz + W * 1.8);
        break;
    }
  };

  // Manual Nudge & Move Box Adjustment with real-time overlap validation
  const handleNudge = (axis: 'x' | 'y' | 'z', deltaCm: number) => {
    if (!selectedBox || !onUpdateBoxPosition) return;
    setMoveError(null);

    const newCoords = {
      x: selectedBox.x + (axis === 'x' ? deltaCm : 0),
      y: selectedBox.y + (axis === 'y' ? deltaCm : 0),
      z: selectedBox.z + (axis === 'z' ? deltaCm : 0),
    };

    const success = onUpdateBoxPosition(selectedBox.id, newCoords);
    if (!success) {
      setMoveError(`Move rejected: Box collision or outside container boundaries!`);
      setTimeout(() => setMoveError(null), 3000);
    }
  };

  const handleRotateSelected = () => {
    if (!selectedBox || !onUpdateBoxPosition) return;
    setMoveError(null);

    // Swap placed depth (bw) and placed width (bd)
    const newCoords = {
      x: selectedBox.x,
      y: selectedBox.y,
      z: selectedBox.z,
      bw: selectedBox.bd,
      bh: selectedBox.bh,
      bd: selectedBox.bw,
    };

    const success = onUpdateBoxPosition(selectedBox.id, newCoords);
    if (!success) {
      setMoveError(`Rotation rejected: Collides with neighboring carton!`);
      setTimeout(() => setMoveError(null), 3000);
    }
  };

  return (
    <div ref={mountRef} className="relative w-full h-full min-h-[540px] bg-slate-950 select-none overflow-hidden rounded-2xl border border-slate-800">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="w-full h-full cursor-grab active:cursor-grabbing block"
      />

      {/* Floating Camera Viewport Toggles (Top Right) */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 p-1 bg-slate-900/85 backdrop-blur-md rounded-xl border border-slate-800/80 shadow-lg z-10">
        <button
          onClick={() => setCameraView('3d')}
          className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            cameraPreset === '3d' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
          }`}
        >
          3D
        </button>
        <button
          onClick={() => setCameraView('top')}
          className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            cameraPreset === 'top' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
          }`}
        >
          Top
        </button>
        <button
          onClick={() => setCameraView('side')}
          className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            cameraPreset === 'side' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
          }`}
        >
          Side
        </button>
        <button
          onClick={() => setCameraView('front')}
          className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            cameraPreset === 'front' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
          }`}
        >
          Door
        </button>
      </div>

      {/* Center of Gravity Balance Badge (Top Left) */}
      <div className="absolute top-3 left-3 flex flex-col gap-2 z-10">
        <div className="flex items-center gap-2 p-2 bg-slate-900/90 backdrop-blur-md rounded-xl border border-slate-800/90 shadow-lg text-xs">
          <div className="flex items-center gap-1.5">
            <Crosshair className="w-4 h-4 text-amber-400" />
            <span className="font-bold text-slate-200">CoG Balance:</span>
          </div>
          {/* Lateral L/R Badge */}
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
              cog.lrStatus === 'balanced'
                ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-500/40'
                : cog.lrStatus === 'slight_tilt'
                ? 'bg-amber-950/80 text-amber-400 border border-amber-500/40'
                : 'bg-rose-950/80 text-rose-400 border border-rose-500/40 animate-pulse'
            }`}
            title={`Left: ${cog.leftWeightKg}kg (${100 - cog.zPct}%) | Right: ${cog.rightWeightKg}kg (${cog.zPct}%)`}
          >
            L/R {cog.lrStatus === 'balanced' ? '✓ Ideal' : `${cog.lrDiffPct}% Dev`}
          </span>

          {/* Longitudinal F/B Axle Badge */}
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
              cog.fbStatus === 'balanced'
                ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-500/40'
                : cog.fbStatus === 'slight_tilt'
                ? 'bg-amber-950/80 text-amber-400 border border-amber-500/40'
                : 'bg-rose-950/80 text-rose-400 border border-rose-500/40 animate-pulse'
            }`}
            title={`Drive Axle: ${cog.kingpinKg}kg | Trailer Axle: ${cog.tandemAxleKg}kg`}
          >
            Axles {cog.fbStatus === 'balanced' ? '✓ OK' : `${cog.fbDiffPct}% Tilt`}
          </span>
        </div>

        {/* Stacking Overload Warning Pill (if any boxes are overloaded) */}
        {showStackWarnings && placedBoxes.some((b) => b.isOverloaded) && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-950/90 border border-rose-500/50 text-rose-300 rounded-xl text-xs font-semibold shadow-lg animate-bounce">
            <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
            <span>⚠️ Stacking Weight Exceeded on some cartons!</span>
          </div>
        )}
      </div>

      {/* Interactive Selected Box Manual Nudge & Adjust HUD (Bottom Center) */}
      {selectedBox && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900/95 backdrop-blur-md border border-sky-500/40 rounded-2xl p-3.5 shadow-2xl flex flex-col gap-2 max-w-lg w-full mx-auto animate-in fade-in slide-in-from-bottom-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: `#${selectedBox.color.toString(16).padStart(6, '0')}` }} />
              <span className="text-xs font-bold text-white">{selectedBox.name}</span>
              <span className="text-[10px] font-mono text-sky-400 bg-sky-950/80 px-1.5 py-0.5 rounded border border-sky-500/30">
                #{selectedBox.id}
              </span>
            </div>
            <button
              onClick={() => onSelectBox(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {moveError && (
            <div className="text-[11px] font-bold text-rose-400 bg-rose-950/80 border border-rose-500/40 px-2 py-1 rounded-lg">
              {moveError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 font-semibold text-[11px]">Position (cm):</span>
              <span className="font-mono text-slate-200">
                X:{Math.round(selectedBox.x)} Y:{Math.round(selectedBox.y)} Z:{Math.round(selectedBox.z)}
              </span>
            </div>

            {/* In-place manual nudge controls */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 bg-slate-800/80 p-1 rounded-lg border border-slate-700">
                <span className="text-[10px] font-bold text-slate-400 px-1">L:</span>
                <button
                  onClick={() => handleNudge('x', -10)}
                  className="px-1.5 py-0.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-[10px] font-mono"
                  title="Move Front -10cm"
                >
                  -10
                </button>
                <button
                  onClick={() => handleNudge('x', 10)}
                  className="px-1.5 py-0.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-[10px] font-mono"
                  title="Move Back +10cm"
                >
                  +10
                </button>
              </div>

              <div className="flex items-center gap-0.5 bg-slate-800/80 p-1 rounded-lg border border-slate-700">
                <span className="text-[10px] font-bold text-slate-400 px-1">W:</span>
                <button
                  onClick={() => handleNudge('z', -10)}
                  className="px-1.5 py-0.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-[10px] font-mono"
                  title="Move Left -10cm"
                >
                  -10
                </button>
                <button
                  onClick={() => handleNudge('z', 10)}
                  className="px-1.5 py-0.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-[10px] font-mono"
                  title="Move Right +10cm"
                >
                  +10
                </button>
              </div>

              <button
                onClick={handleRotateSelected}
                className="flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                title="Rotate 90 degrees around Y axis"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate 90°</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hover Tooltip */}
      {hoveredBox && tooltipPos && (
        <div
          className="absolute z-30 pointer-events-none p-2.5 bg-slate-900/95 backdrop-blur-md rounded-xl border border-emerald-500/50 shadow-2xl text-xs space-y-1 transform -translate-x-1/2 -translate-y-full mb-3"
          style={{ left: tooltipPos.x, top: tooltipPos.y }}
        >
          <div className="font-bold text-white flex items-center justify-between gap-3">
            <span>{hoveredBox.name}</span>
            <span className="text-[10px] font-mono text-emerald-400">Wall {hoveredBox.wall + 1}</span>
          </div>
          <div className="text-[11px] font-mono text-slate-300">
            Placed: {hoveredBox.bw.toFixed(0)} × {hoveredBox.bd.toFixed(0)} × {hoveredBox.bh.toFixed(0)} cm
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Weight: <strong className="text-amber-400">{hoveredBox.weight} kg</strong></span>
            {hoveredBox.stackingWeightOnTop > 0 && (
              <span className={`ml-2 font-bold ${hoveredBox.isOverloaded ? 'text-rose-400' : 'text-slate-300'}`}>
                Top Load: {hoveredBox.stackingWeightOnTop}kg
              </span>
            )}
          </div>
        </div>
      )}

      {/* Subtle Hint Overlay (Bottom Left) */}
      <div className="absolute bottom-3 left-3 text-[11px] text-slate-500 pointer-events-none flex items-center gap-2">
        <span className="bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">Drag to rotate</span>
        <span className="bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">Scroll to zoom</span>
        <span className="bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">Click box to adjust</span>
      </div>
    </div>
  );
};
