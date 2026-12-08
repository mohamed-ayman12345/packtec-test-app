import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw, RefreshCw } from 'lucide-react';
import {
  Bag3DBagType,
  Bag3DHandleType,
  Bag3DPanelArtworkPlacement,
  Bag3DPanelKey,
  Bag3DPaperSubstrate,
} from '../../types';
import { buildProceduralBag3D, BuiltBagSceneObject } from './bagGeometryEngine';

export type CameraPresetKey = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface Bag3DViewportHandle {
  captureSnapshotDataUrl: () => string | null;
  setCameraPreset: (preset: CameraPresetKey) => void;
}

interface Bag3DViewportProps {
  bagType: Bag3DBagType;
  handleType: Bag3DHandleType;
  widthCm: number;
  gussetCm: number;
  lengthCm: number;
  substrate: Bag3DPaperSubstrate;
  handleColor: string;
  panelPlacements: Partial<Record<Bag3DPanelKey, Bag3DPanelArtworkPlacement>>;
}

export const Bag3DViewport = forwardRef<Bag3DViewportHandle, Bag3DViewportProps>(
  (props, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const bagObjRef = useRef<BuiltBagSceneObject | null>(null);
    const autoRotateRef = useRef<boolean>(false);

    const [autoRotate, setAutoRotate] = useState(false);
    const [dockCollapsed, setDockCollapsed] = useState(false);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    useEffect(() => {
      autoRotateRef.current = autoRotate;
      if (controlsRef.current) {
        controlsRef.current.autoRotate = autoRotate;
      }
    }, [autoRotate]);

    const applyCameraPreset = (preset: CameraPresetKey) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;

      const h = Math.max(1.0, (Number(props.lengthCm) || 32) / 10);
      const w = Math.max(0.8, (Number(props.widthCm) || 26) / 10);
      const dist = Math.max(w, h) * 1.9 + 1.2;
      const centerY = h * 0.52;

      controls.target.set(0, centerY, 0);
      switch (preset) {
        case 'front':
          camera.position.set(0, centerY, dist);
          break;
        case 'back':
          camera.position.set(0, centerY, -dist);
          break;
        case 'left':
          camera.position.set(-dist, centerY, 0);
          break;
        case 'right':
          camera.position.set(dist, centerY, 0);
          break;
        case 'top':
          camera.position.set(0, centerY + dist, 0.01);
          break;
        case 'bottom':
          camera.position.set(0, -dist * 0.85, 0.01);
          break;
        case 'iso':
        default:
          camera.position.set(dist * 0.72, centerY + dist * 0.38, dist * 0.82);
          break;
      }
      controls.update();
    };

    useImperativeHandle(ref, () => ({
      captureSnapshotDataUrl: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        renderer.render(scene, camera);
        try {
          return renderer.domElement.toDataURL('image/png', 0.95);
        } catch {
          return null;
        }
      },
      setCameraPreset: applyCameraPreset,
    }));

    // Initialize WebGLRenderer, Scene, RoomEnvironment PMREM, Lights & OrbitControls once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const gl = renderer.getContext();
      const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
      const glRendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      const isSoftwareGl = /SwiftShader|llvmpipe|Softpipe/i.test(glRendererName);

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 540;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.shadowMap.enabled = !isSoftwareGl;
      if (!isSoftwareGl) {
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf1f5f9);
      sceneRef.current = scene;

      // Studio environment reflections
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();

      // Lights
      const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.75);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.55);
      keyLight.position.set(4.5, 7.5, 5.5);
      keyLight.castShadow = !isSoftwareGl;
      if (!isSoftwareGl) {
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.bias = -0.0005;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.65);
      rimLight.position.set(-5, 4, -4);
      scene.add(rimLight);

      // Subtle studio floor shadow plane
      const floorGeo = new THREE.CircleGeometry(9, 48);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.92,
        metalness: 0.0,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.005;
      floor.receiveShadow = !isSoftwareGl;
      scene.add(floor);

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(4.2, 3.2, 4.8);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 1.5;
      controls.maxDistance = 16;
      controls.maxPolarAngle = Math.PI * 0.92;
      controls.target.set(0, 1.5, 0);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 1.4;
      controlsRef.current = controls;

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(200, entry.contentRect.width);
          const h = Math.max(200, entry.contentRect.height);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      resizeObserver.observe(container);

      let rafId = 0;
      let timerId: number | null = null;
      let disposed = false;

      const renderFrame = () => {
        if (disposed) return;
        controls.update();
        renderer.render(scene, camera);
        if (isSoftwareGl) {
          timerId = window.setTimeout(() => {
            rafId = requestAnimationFrame(renderFrame);
          }, 34);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      };
      rafId = requestAnimationFrame(renderFrame);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        if (timerId !== null) window.clearTimeout(timerId);
        resizeObserver.disconnect();
        controls.dispose();
        if (bagObjRef.current) {
          scene.remove(bagObjRef.current.group);
          bagObjRef.current.dispose();
          bagObjRef.current = null;
        }
        floorGeo.dispose();
        floorMat.dispose();
        envTarget.dispose();
        renderer.dispose();
        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
      };
    }, []);

    // Rebuild procedural bag whenever geometry, dimensions, substrate, or panel placements change
    useEffect(() => {
      const scene = sceneRef.current;
      const renderer = rendererRef.current;
      if (!scene || !renderer) return;

      let cancelled = false;
      const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 4;

      void buildProceduralBag3D({
        bagType: props.bagType,
        handleType: props.handleType,
        widthCm: props.widthCm,
        gussetCm: props.gussetCm,
        lengthCm: props.lengthCm,
        substrate: props.substrate,
        handleColor: props.handleColor,
        panelPlacements: props.panelPlacements,
        maxAnisotropy: maxAniso,
      }).then((built) => {
        if (cancelled) {
          built.dispose();
          return;
        }
        if (bagObjRef.current) {
          scene.remove(bagObjRef.current.group);
          bagObjRef.current.dispose();
        }
        bagObjRef.current = built;
        scene.add(built.group);
      });

      return () => {
        cancelled = true;
      };
    }, [
      props.bagType,
      props.handleType,
      props.widthCm,
      props.gussetCm,
      props.lengthCm,
      props.substrate,
      props.handleColor,
      props.panelPlacements,
    ]);

    if (webglUnavailable) {
      return (
        <div className="w-full h-full min-h-[480px] bg-slate-100 rounded-2xl border border-slate-200 flex flex-col items-center justify-center p-6 text-center">
          <p className="text-sm font-bold text-slate-700">WebGL context unavailable in this browser</p>
          <p className="text-xs text-slate-500 mt-1">
            Enable hardware acceleration or WebGL to inspect interactive 3D bag models.
          </p>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full min-h-[520px] bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden select-none">
        {/* Isolated WebGL canvas host */}
        <div ref={mountRef} className="w-full h-full min-h-[520px]" />

        {/* Collapsible bottom camera preset dock (no backdrop-filter over WebGL) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="px-2.5 py-0.5 bg-slate-900 text-white rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-sm"
          >
            {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>Camera Controls</span>
          </button>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1.5 shadow-md">
              {(
                [
                  { id: 'iso' as CameraPresetKey, label: '3/4' },
                  { id: 'front' as CameraPresetKey, label: 'Front' },
                  { id: 'back' as CameraPresetKey, label: 'Back' },
                  { id: 'left' as CameraPresetKey, label: 'Left' },
                  { id: 'right' as CameraPresetKey, label: 'Right' },
                  { id: 'top' as CameraPresetKey, label: 'Top' },
                  { id: 'bottom' as CameraPresetKey, label: 'Bottom' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyCameraPreset(preset.id)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}

              <span className="w-px h-4 bg-slate-200 mx-0.5" />

              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  autoRotate
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                <RefreshCw className="w-3 h-3" />
                <span>Spin</span>
              </button>

              <button
                type="button"
                onClick={() => applyCameraPreset('iso')}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                title="Reset View"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
);

Bag3DViewport.displayName = 'Bag3DViewport';
