import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Layers,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Building2,
  Compass,
  Sliders,
  X,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Box,
  Map as MapIcon,
} from 'lucide-react';
import { api } from '../services/api';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

const MAX_TIMELINE_HOURS = 6;

function computeDepthForHour(hourVal, intensityMmh) {
  const intensityFactor = Math.max(0.25, Number(intensityMmh || 45) / 45);
  return Number(Math.min(16.5, 0.2 + hourVal * 1.95 * intensityFactor).toFixed(2));
}

function getBuildingExposure(building, waterDepthMeters) {
  if (!building) return { submergedM: 0, ratio: 0, status: 'DRY', color: '#10b981' };
  const baseElevationApprox = 0.5;
  const effectiveDepth = Math.max(0, waterDepthMeters - baseElevationApprox);
  const submergedM = Math.min(building.height, effectiveDepth * 2.2);
  const ratio = building.height > 0 ? Math.min(100, Math.round((submergedM / building.height) * 100)) : 0;

  if (effectiveDepth >= 3.0) {
    return { submergedM, ratio, status: 'INUNDATED', color: '#ef4444' };
  }
  if (effectiveDepth >= 1.2) {
    return { submergedM, ratio, status: 'HIGH RISK', color: '#f97316' };
  }
  if (effectiveDepth >= 0.45) {
    return { submergedM, ratio, status: 'CAUTION', color: '#f59e0b' };
  }
  return { submergedM, ratio, status: 'DRY', color: '#10b981' };
}

function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export default function CityDigitalTwin3D({
  selectedLocation = null,
  locations = [],
  simulationIntensity = 45, // mm/h
  isSimulating = false,
  onToggleSimulation = () => {},
}) {
  const mountRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const animFrameRef = useRef(null);
  const waterPlaneRef = useRef(null);
  const groundMeshRef = useRef(null);
  const buildingsGroupRef = useRef(null);
  const canalsGroupRef = useRef(null);
  const floodRingsGroupRef = useRef(null);
  const buildingEntriesRef = useRef([]);

  const { isVisible, prefersReducedMotion } = useVisibilityPause();
  const shouldAnimateLoopRef = useRef(true);

  const [webglSupported] = useState(() => isWebGLAvailable());
  const [contextLost, setContextLost] = useState(false);
  const [isSoftwareGl, setIsSoftwareGl] = useState(false);
  const [use2DFallback, setUse2DFallback] = useState(() => !isWebGLAvailable());

  // Simulation Controls & View States
  const [isPlaying, setIsPlaying] = useState(isSimulating);
  const [simSpeed, setSimSpeed] = useState(1.0);
  const [simHour, setSimHour] = useState(isSimulating ? 1.5 : 0);
  const [cameraPreset, setCameraPreset] = useState('orbit'); // 'orbit' | 'street' | 'top'
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [selectedBuilding, setSelectedBuilding] = useState(null);

  // Active Map Layers
  const [layers, setLayers] = useState({
    buildings: true,
    drainage: true,
    waterAccumulation: true,
    elevationGrid: true,
    riskZones: true,
  });

  const [topologyData, setTopologyData] = useState(null);
  const [loading, setLoading] = useState(true);

  const baselineDepth = 0.2;
  const waterDepthMeters = useMemo(
    () => computeDepthForHour(simHour, simulationIntensity),
    [simHour, simulationIntensity]
  );

  // Refs synced to live React state without recreating WebGLRenderer
  const layersRef = useRef(layers);
  layersRef.current = layers;

  const waterDepthRef = useRef(waterDepthMeters);
  waterDepthRef.current = waterDepthMeters;

  const selectedBuildingIdRef = useRef(selectedBuilding?.id ?? null);
  selectedBuildingIdRef.current = selectedBuilding?.id ?? null;

  const simSpeedRef = useRef(simSpeed);
  simSpeedRef.current = simSpeed;

  const cameraPresetRef = useRef(cameraPreset);
  const cameraTransitionRef = useRef(false);

  useEffect(() => {
    shouldAnimateLoopRef.current = isVisible;
  }, [isVisible]);

  useEffect(() => {
    setIsPlaying(isSimulating);
  }, [isSimulating]);

  // Fetch 3D topology for selected location
  useEffect(() => {
    let active = true;
    const fetchTopology = async () => {
      try {
        setLoading(true);
        const locId = selectedLocation?.id || 1;
        const data = await api.getDigitalTwinTopology(
          locId,
          selectedLocation?.latitude,
          selectedLocation?.longitude
        );
        if (active) {
          setTopologyData(data);
          setSelectedBuilding(null);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load 3D topology:', err);
        if (active) setLoading(false);
      }
    };
    fetchTopology();
    return () => {
      active = false;
    };
  }, [selectedLocation?.id, selectedLocation?.latitude, selectedLocation?.longitude]);

  // Update camera preset transition target without rebuilding scene
  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
    cameraTransitionRef.current = true;
  }, [cameraPreset]);

  // Sync layer visibility immediately without tearing down WebGL context
  useEffect(() => {
    if (buildingsGroupRef.current) {
      buildingsGroupRef.current.visible = layers.buildings;
    }
    if (canalsGroupRef.current) {
      canalsGroupRef.current.visible = layers.drainage;
    }
    if (waterPlaneRef.current) {
      waterPlaneRef.current.visible = layers.waterAccumulation;
    }
    if (floodRingsGroupRef.current) {
      floodRingsGroupRef.current.visible = layers.riskZones;
    }
    if (groundMeshRef.current && groundMeshRef.current.material) {
      groundMeshRef.current.material.wireframe = !layers.elevationGrid;
    }
  }, [layers]);

  // Initialize Three.js WebGL Scene ONCE per topologyData change
  useEffect(() => {
    if (use2DFallback || !webglSupported || !mountRef.current || !topologyData) {
      return undefined;
    }

    const container = mountRef.current;
    const width = container.clientWidth || 720;
    const height = container.clientHeight || 560;

    // 1. Renderer + Software GL detection
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    const gl = renderer.getContext();
    let detectedSoftGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      detectedSoftGl = /swiftshader|llvmpipe|softpipe/i.test(rendererStr);
    } catch {
      detectedSoftGl = false;
    }
    setIsSoftwareGl(detectedSoftGl);

    renderer.setSize(width, height);
    renderer.setPixelRatio(detectedSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !detectedSoftGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.replaceChildren(renderer.domElement);

    const onContextLost = (e) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // 2. Scene + Environment
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b13);
    scene.fog = new THREE.FogExp2(0x060b13, 0.0014);
    sceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3. Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(45, width / height, 1, 3000);
    camera.position.set(285, 240, 325);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 90;
    controls.maxDistance = 780;
    controls.target.set(0, 12, 0);
    controls.update();
    controlsRef.current = controls;

    // 4. Lighting
    const ambientLight = new THREE.AmbientLight(0x1a2639, 1.5);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0x7dd3fc, 2.1);
    dirLight.position.set(200, 400, 150);
    if (!detectedSoftGl) {
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
    }
    scene.add(dirLight);

    const pointCyan = new THREE.PointLight(0x00f5ff, 1.8, 520);
    pointCyan.position.set(0, 140, 0);
    scene.add(pointCyan);

    // 5. Terrain Ground Plane
    const groundGeo = new THREE.PlaneGeometry(750, 750, 32, 32);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const dist = Math.sqrt(vx * vx + vz * vz);
      const elevOffset = Math.sin(vx * 0.02) * Math.cos(vz * 0.02) * 5.5 - dist * 0.012;
      pos.setY(i, elevOffset);
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0c1524,
      roughness: 0.85,
      metalness: 0.25,
      wireframe: !layersRef.current.elevationGrid,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = !detectedSoftGl;
    scene.add(groundMesh);
    groundMeshRef.current = groundMesh;

    const gridHelper = new THREE.GridHelper(750, 36, 0x0ea5e9, 0x1e293b);
    gridHelper.position.y = 0.4;
    scene.add(gridHelper);

    // 6. Extruded Clickable City Buildings
    const bldGroup = new THREE.Group();
    bldGroup.visible = layersRef.current.buildings;
    const sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    sharedBoxGeo.translate(0, 0.5, 0);

    const entries = [];
    const disposables = [groundGeo, groundMat, sharedBoxGeo];

    (topologyData.buildings || []).forEach((b) => {
      let baseColor = 0x1e293b;
      if (b.type === 'COMMERCIAL') baseColor = 0x1e3a5f;
      if (b.criticality === 'HIGH') baseColor = 0x243b55;

      const bldMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.42,
        metalness: 0.65,
        emissive: 0x000000,
        emissiveIntensity: 0,
      });

      const mesh = new THREE.Mesh(sharedBoxGeo, bldMat);
      mesh.scale.set(b.width, b.height, b.depth);
      mesh.position.set(b.x, 0, b.z);
      mesh.castShadow = !detectedSoftGl;
      mesh.receiveShadow = !detectedSoftGl;
      mesh.userData = { building: b };

      const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
      edgeGeo.translate(0, 0.5, 0);
      const edgeMat = new THREE.LineBasicMaterial({
        color: b.criticality === 'HIGH' ? 0x38bdf8 : 0x0284c7,
        transparent: true,
        opacity: 0.5,
      });
      const wireframe = new THREE.LineSegments(edgeGeo, edgeMat);
      mesh.add(wireframe);

      bldGroup.add(mesh);
      entries.push({ mesh, bldMat, edgeMat, baseColor, building: b });
      disposables.push(bldMat, edgeGeo, edgeMat);
    });
    scene.add(bldGroup);
    buildingsGroupRef.current = bldGroup;
    buildingEntriesRef.current = entries;

    // 7. Drainage Canals
    const canalGroup = new THREE.Group();
    canalGroup.visible = layersRef.current.drainage;
    (topologyData.canals || []).forEach((canal) => {
      const points = canal.points.map((p) => new THREE.Vector3(p[0], 0.9, p[2]));
      const curve = new THREE.CatmullRomCurve3(points);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 4.5, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0369a1,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.75,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      canalGroup.add(tube);
      disposables.push(tubeGeo, tubeMat);
    });
    scene.add(canalGroup);
    canalsGroupRef.current = canalGroup;

    // 8. Risk Zone Pulsing Floor Rings
    const ringsGroup = new THREE.Group();
    ringsGroup.visible = layersRef.current.riskZones;
    const ringGeo = new THREE.RingGeometry(24, 29, 32);
    ringGeo.rotateX(-Math.PI / 2);
    disposables.push(ringGeo);

    const riskZonesCoords = [
      { x: -95, z: -70 },
      { x: 110, z: 65 },
      { x: -45, z: 125 },
    ];
    const ringMeshes = riskZonesCoords.map((rz) => {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      const rMesh = new THREE.Mesh(ringGeo, rMat);
      rMesh.position.set(rz.x, 1.2, rz.z);
      ringsGroup.add(rMesh);
      disposables.push(rMat);
      return rMesh;
    });
    scene.add(ringsGroup);
    floodRingsGroupRef.current = ringsGroup;

    // 9. Dynamic Flood Water Plane
    const waterGeo = new THREE.PlaneGeometry(740, 740, detectedSoftGl ? 24 : 44, detectedSoftGl ? 24 : 44);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x00c8ff,
      emissive: 0x005577,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.62,
      roughness: 0.12,
      metalness: 0.78,
    });
    const waterPlane = new THREE.Mesh(waterGeo, waterMat);
    waterPlane.visible = layersRef.current.waterAccumulation;
    waterPlane.position.y = 1.0;
    scene.add(waterPlane);
    waterPlaneRef.current = waterPlane;
    disposables.push(waterGeo, waterMat);

    // 10. Pointer Raycasting (drag-guarded click detection)
    const raycaster = new THREE.Raycaster();
    const pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e) => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;
    };

    const handlePointerUp = (e) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 5 || !layersRef.current.buildings) return;

      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(bldGroup.children, false);
      if (hits.length > 0) {
        const b = hits[0].object?.userData?.building;
        if (b) {
          setSelectedBuilding(b);
          return;
        }
      }
      setSelectedBuilding(null);
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // 11. Animation Loop (pauses cleanly when tab hidden)
    let lastClock = performance.now();
    let frameSkip = 0;

    const PRESET_VECTORS = {
      orbit: { pos: new THREE.Vector3(285, 240, 325), target: new THREE.Vector3(0, 12, 0) },
      street: { pos: new THREE.Vector3(120, 48, 165), target: new THREE.Vector3(0, 22, 0) },
      top: { pos: new THREE.Vector3(0, 480, 12), target: new THREE.Vector3(0, 0, 0) },
    };

    const animate = (now) => {
      animFrameRef.current = requestAnimationFrame(animate);
      if (!shouldAnimateLoopRef.current) return;

      const dt = Math.min(0.06, (now - lastClock) / 1000);
      lastClock = now;

      if (detectedSoftGl) {
        frameSkip = (frameSkip + 1) % 2;
        if (frameSkip !== 0) return;
      }

      // Smooth damped camera preset glide
      if (cameraTransitionRef.current) {
        const preset = PRESET_VECTORS[cameraPresetRef.current] || PRESET_VECTORS.orbit;
        camera.position.lerp(preset.pos, 0.08);
        controls.target.lerp(preset.target, 0.08);
        if (camera.position.distanceTo(preset.pos) < 1.8) {
          cameraTransitionRef.current = false;
        }
      }

      controls.update();

      // Smooth water height & color interpolation
      const depth = waterDepthRef.current;
      const targetY = 1.0 + depth * 0.85;
      if (waterPlaneRef.current) {
        waterPlaneRef.current.position.y = THREE.MathUtils.lerp(
          waterPlaneRef.current.position.y,
          targetY,
          0.12
        );

        if (depth > 8.0) {
          waterPlaneRef.current.material.color.setHex(0xdc2626);
          waterPlaneRef.current.material.emissive.setHex(0x7f1d1d);
        } else if (depth > 4.0) {
          waterPlaneRef.current.material.color.setHex(0xf97316);
          waterPlaneRef.current.material.emissive.setHex(0x7c2d12);
        } else {
          waterPlaneRef.current.material.color.setHex(0x00c8ff);
          waterPlaneRef.current.material.emissive.setHex(0x005577);
        }

        if (!prefersReducedMotion) {
          const t = now * 0.002;
          const wPos = waterPlaneRef.current.geometry.attributes.position;
          for (let i = 0; i < wPos.count; i++) {
            const u = wPos.getX(i);
            const v = wPos.getZ(i);
            wPos.setY(i, Math.sin(u * 0.05 + t) * 0.45 + Math.cos(v * 0.05 + t) * 0.35);
          }
          wPos.needsUpdate = true;
        }
      }

      // Update building highlight & risk tinting
      const selId = selectedBuildingIdRef.current;
      buildingEntriesRef.current.forEach((entry) => {
        const isSel = entry.building.id === selId;
        const exp = getBuildingExposure(entry.building, depth);
        if (isSel) {
          entry.bldMat.color.setHex(0x0891b2);
          entry.bldMat.emissive.setHex(0x06b6d4);
          entry.bldMat.emissiveIntensity = 0.55;
          entry.edgeMat.color.setHex(0x67e8f9);
          entry.edgeMat.opacity = 1;
        } else if (exp.status === 'INUNDATED') {
          entry.bldMat.color.setHex(0x7f1d1d);
          entry.bldMat.emissive.setHex(0xef4444);
          entry.bldMat.emissiveIntensity = 0.25;
          entry.edgeMat.color.setHex(0xf87171);
          entry.edgeMat.opacity = 0.78;
        } else if (exp.status === 'HIGH RISK') {
          entry.bldMat.color.setHex(0x7c2d12);
          entry.bldMat.emissive.setHex(0xf97316);
          entry.bldMat.emissiveIntensity = 0.16;
          entry.edgeMat.color.setHex(0xfb923c);
          entry.edgeMat.opacity = 0.65;
        } else {
          entry.bldMat.color.setHex(entry.baseColor);
          entry.bldMat.emissive.setHex(0x000000);
          entry.bldMat.emissiveIntensity = 0;
          entry.edgeMat.color.setHex(entry.building.criticality === 'HIGH' ? 0x38bdf8 : 0x0284c7);
          entry.edgeMat.opacity = 0.48;
        }
      });

      // Subtle pulse on flood zone rings
      const pulse = prefersReducedMotion ? 1 : 1 + Math.sin(now * 0.003) * 0.12;
      ringMeshes.forEach((rm) => {
        rm.scale.set(pulse, 1, pulse);
        rm.position.y = Math.max(1.2, (waterPlaneRef.current?.position.y || 1.2) + 0.35);
        rm.material.color.setHex(depth > 6 ? 0xef4444 : depth > 2.5 ? 0xf97316 : 0x38bdf8);
      });

      renderer.render(scene, camera);
    };

    animFrameRef.current = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!mountRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight || 560;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTarget.dispose();
      disposables.forEach((d) => d.dispose?.());
      renderer.dispose();
    };
  }, [topologyData, webglSupported, use2DFallback, prefersReducedMotion]);

  // Hydraulic timeline playback progression
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(() => {
      setSimHour((prev) => {
        const next = prev + 0.06 * simSpeed;
        if (next >= MAX_TIMELINE_HOURS) {
          setIsPlaying(false);
          return MAX_TIMELINE_HOURS;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [isPlaying, simSpeed]);

  const handleResetSimulation = () => {
    setIsPlaying(false);
    setSimHour(0);
    setSelectedBuilding(null);
  };

  const toggleLayer = (layerKey) => {
    setLayers((prev) => ({ ...prev, [layerKey]: !prev[layerKey] }));
  };

  const selectedExposure = useMemo(
    () => (selectedBuilding ? getBuildingExposure(selectedBuilding, waterDepthMeters) : null),
    [selectedBuilding, waterDepthMeters]
  );

  const depthDelta = (waterDepthMeters - baselineDepth).toFixed(2);

  return (
    <div
      className={`digital-twin-container ${isFullscreen ? 'fullscreen-mode' : ''}`}
      style={{
        position: 'relative',
        width: '100%',
        borderRadius: '16px',
        overflow: 'hidden',
        border: '1px solid var(--glass-accent-border)',
        background: '#060b13',
      }}
    >
      {/* 3D WebGL Canvas OR 2D Schematic Topographic Fallback */}
      {use2DFallback || contextLost ? (
        <div
          style={{
            width: '100%',
            height: isFullscreen ? '100vh' : '580px',
            background: 'radial-gradient(circle at 50% 45%, #0f1f38 0%, #060b13 78%)',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '76px 24px 128px 24px',
          }}
        >
          <svg viewBox="-380 -280 760 560" style={{ width: '100%', height: '100%', maxHeight: '420px' }}>
            {/* Flood plane overlay */}
            {layers.waterAccumulation && (
              <rect
                x="-360"
                y="-260"
                width="720"
                height="520"
                rx="16"
                fill={
                  waterDepthMeters > 8
                    ? 'rgba(239, 68, 68, 0.24)'
                    : waterDepthMeters > 4
                    ? 'rgba(249, 115, 22, 0.22)'
                    : 'rgba(14, 165, 233, 0.16)'
                }
                stroke="rgba(56, 189, 248, 0.28)"
              />
            )}

            {/* Drainage Canals */}
            {layers.drainage &&
              (topologyData?.canals || []).map((c, idx) => (
                <polyline
                  key={idx}
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="8"
                  strokeLinecap="round"
                  points={c.points.map((p) => `${p[0]},${p[2]}`).join(' ')}
                />
              ))}

            {/* Clickable 2D Building Footprints */}
            {layers.buildings &&
              (topologyData?.buildings || []).map((b) => {
                const exp = getBuildingExposure(b, waterDepthMeters);
                const isSel = selectedBuilding?.id === b.id;
                return (
                  <g
                    key={b.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedBuilding(b)}
                  >
                    <rect
                      x={b.x - b.width / 2}
                      y={b.z - b.depth / 2}
                      width={b.width}
                      height={b.depth}
                      rx="3"
                      fill={isSel ? '#0891b2' : exp.status === 'INUNDATED' ? '#7f1d1d' : '#1e293b'}
                      stroke={isSel ? '#67e8f9' : exp.color}
                      strokeWidth={isSel ? 2.5 : 1.3}
                    />
                  </g>
                );
              })}
          </svg>

          {contextLost && (
            <div
              style={{
                position: 'absolute',
                top: '72px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'rgba(127, 29, 29, 0.92)',
                color: '#fecaca',
                padding: '6px 14px',
                borderRadius: '8px',
                fontSize: '0.75rem',
                fontWeight: '700',
              }}
            >
              WebGL context paused — displaying 2D Hydraulic Schematic
            </div>
          )}
        </div>
      ) : (
        <div
          ref={mountRef}
          style={{ width: '100%', height: isFullscreen ? '100vh' : '580px', cursor: 'grab' }}
        />
      )}

      {/* Floating Header & Camera Controls (NO backdropFilter over WebGL canvas) */}
      <div
        style={{
          position: 'absolute',
          top: '14px',
          left: '14px',
          zIndex: 10,
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            background: 'rgba(6, 11, 19, 0.92)',
            border: '1px solid rgba(0, 245, 255, 0.35)',
            borderRadius: '10px',
            padding: '8px 14px',
            color: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <Building2 size={18} color="#38bdf8" />
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: '800', letterSpacing: '0.03em' }}>
              {selectedLocation?.name || 'Metropolitan Urban Basin'}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
              {use2DFallback ? '2D Schematic Hydro-Map' : '3D City Digital Twin'} • Click any building to inspect
            </div>
          </div>
        </div>

        {/* Camera Presets */}
        {!use2DFallback && (
          <div
            style={{
              display: 'inline-flex',
              gap: '4px',
              background: 'rgba(6, 11, 19, 0.9)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: '9px',
              padding: '4px',
            }}
          >
            {[
              { id: 'orbit', label: 'Aerial Orbit' },
              { id: 'street', label: 'Street Canyon' },
              { id: 'top', label: 'Top-Down' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCameraPreset(p.id)}
                style={{
                  background: cameraPreset === p.id ? 'var(--accent-primary)' : 'transparent',
                  color: cameraPreset === p.id ? '#060b13' : '#cbd5e1',
                  padding: '5px 10px',
                  borderRadius: '6px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {/* 2D Fallback / 3D Toggle */}
        {webglSupported && (
          <button
            type="button"
            onClick={() => setUse2DFallback((v) => !v)}
            style={{
              background: 'rgba(6, 11, 19, 0.9)',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              color: '#e2e8f0',
              padding: '7px 11px',
              borderRadius: '8px',
              fontSize: '0.72rem',
              fontWeight: '700',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
            }}
          >
            {use2DFallback ? <Box size={14} /> : <MapIcon size={14} />}
            <span>{use2DFallback ? '3D WebGL View' : '2D Schematic'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsFullscreen(!isFullscreen)}
          style={{
            background: 'rgba(6, 11, 19, 0.9)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            color: '#fff',
            padding: '8px',
            borderRadius: '8px',
            cursor: 'pointer',
          }}
          title="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>

      {/* Top-Right Layers & Building Inspector */}
      <div
        style={{
          position: 'absolute',
          top: '14px',
          right: '14px',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          width: '215px',
        }}
      >
        <div
          style={{
            background: 'rgba(6, 11, 19, 0.92)',
            border: '1px solid rgba(148, 163, 184, 0.24)',
            borderRadius: '12px',
            padding: '12px',
            color: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.78rem', fontWeight: '800', marginBottom: '8px', color: '#38bdf8' }}>
            <Layers size={14} />
            <span>Scene Layers</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.73rem' }}>
            {Object.entries({
              buildings: 'City Buildings',
              drainage: 'Drainage & Canals',
              elevationGrid: 'Elevation Wireframe',
              waterAccumulation: 'Flood Inundation Plane',
              riskZones: 'Risk Zone Rings',
            }).map(([k, label]) => (
              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: layers[k] ? '#e2e8f0' : '#64748b' }}>
                <input
                  type="checkbox"
                  checked={layers[k]}
                  onChange={() => toggleLayer(k)}
                  style={{ accentColor: '#38bdf8' }}
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        {/* Clickable Building Telemetry Drawer */}
        {selectedBuilding && selectedExposure && (
          <div
            className="fade-slide-enter"
            style={{
              background: 'rgba(6, 11, 19, 0.95)',
              border: `1px solid ${selectedExposure.color}`,
              borderRadius: '12px',
              padding: '12px',
              color: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: '7px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#38bdf8', textTransform: 'uppercase' }}>
                Structure #{selectedBuilding.id}
              </span>
              <button type="button" onClick={() => setSelectedBuilding(null)} style={{ color: '#94a3b8' }}>
                <X size={14} />
              </button>
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: '800' }}>
              {selectedBuilding.type} ({selectedBuilding.criticality})
            </div>
            <div className="tabular-nums" style={{ fontSize: '0.72rem', color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <div>Height: <strong>{selectedBuilding.height} m</strong></div>
              <div>Submerged Base: <strong>{selectedExposure.submergedM.toFixed(1)} m ({selectedExposure.ratio}%)</strong></div>
            </div>
            <div
              style={{
                padding: '4px 8px',
                borderRadius: '6px',
                fontSize: '0.7rem',
                fontWeight: '800',
                textAlign: 'center',
                background: 'rgba(255,255,255,0.06)',
                color: selectedExposure.color,
                border: `1px solid ${selectedExposure.color}`,
              }}
            >
              STATUS: {selectedExposure.status}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Simulation Timeline Dock (Solid/Semi-opaque — NO backdropFilter) */}
      <div
        style={{
          position: 'absolute',
          bottom: '12px',
          left: '14px',
          right: '14px',
          zIndex: 10,
          background: 'rgba(6, 11, 19, 0.93)',
          border: '1px solid rgba(56, 189, 248, 0.32)',
          borderRadius: '14px',
          padding: dockCollapsed ? '8px 16px' : '12px 18px',
          color: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setIsPlaying((p) => !p);
                onToggleSimulation();
              }}
              style={{
                background: isPlaying ? '#ef4444' : '#38bdf8',
                color: isPlaying ? '#fff' : '#060b13',
                padding: '6px 14px',
                borderRadius: '8px',
                fontWeight: '800',
                fontSize: '0.76rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
              }}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{isPlaying ? 'Pause' : 'Simulate Flood'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetSimulation}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(148,163,184,0.3)',
                color: '#cbd5e1',
                padding: '6px 10px',
                borderRadius: '8px',
                fontSize: '0.73rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '4px' }}>
              {[0.5, 1, 2, 4].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSimSpeed(spd)}
                  style={{
                    background: simSpeed === spd ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255,255,255,0.05)',
                    border: simSpeed === spd ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.2)',
                    color: simSpeed === spd ? '#67e8f9' : '#94a3b8',
                    borderRadius: '6px',
                    padding: '3px 7px',
                    fontSize: '0.7rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {/* Before vs After Simulated Water Readout */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <div className="tabular-nums" style={{ fontSize: '0.74rem' }}>
              <span style={{ color: '#94a3b8' }}>Baseline: </span>
              <strong>{baselineDepth.toFixed(1)}m</strong>
              <span style={{ color: '#64748b', margin: '0 6px' }}>→</span>
              <span style={{ color: '#94a3b8' }}>Simulated: </span>
              <strong style={{ color: waterDepthMeters > 6 ? '#ef4444' : waterDepthMeters > 3 ? '#f97316' : '#38bdf8' }}>
                {waterDepthMeters.toFixed(2)}m
              </strong>
              <span style={{ color: '#94a3b8', marginLeft: '5px' }}>(+{depthDelta}m)</span>
            </div>

            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(148,163,184,0.25)',
                color: '#cbd5e1',
                padding: '4px 8px',
                borderRadius: '6px',
                fontSize: '0.7rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
              }}
            >
              {dockCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              <span>{dockCollapsed ? 'Controls' : 'Hide'}</span>
            </button>
          </div>
        </div>

        {/* Timeline Scrubber Slider */}
        {!dockCollapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span className="tabular-nums" style={{ fontSize: '0.72rem', fontWeight: '800', color: '#67e8f9', minWidth: '88px' }}>
              T+{simHour.toFixed(1)}h / {MAX_TIMELINE_HOURS}h
            </span>
            <input
              type="range"
              aria-label="Flood simulation timeline scrubber"
              min="0"
              max={MAX_TIMELINE_HOURS}
              step="0.1"
              value={simHour}
              onChange={(e) => {
                setIsPlaying(false);
                setSimHour(Number(e.target.value));
              }}
              style={{ flex: 1, minWidth: '180px', accentColor: '#38bdf8', cursor: 'pointer' }}
            />
            <span style={{ fontSize: '0.67rem', color: '#94a3b8' }}>
              SIMULATED ({simulationIntensity} mm/h inflow)
            </span>
          </div>
        )}
      </div>

      {/* Model Transparency Badge */}
      <div
        style={{
          position: 'absolute',
          top: '68px',
          left: '14px',
          zIndex: 5,
          background: 'rgba(6, 11, 19, 0.86)',
          border: '1px solid rgba(148, 163, 184, 0.2)',
          padding: '4px 9px',
          borderRadius: '6px',
          fontSize: '0.67rem',
          color: '#94a3b8',
        }}
      >
        * Illustrative Hydraulic Twin {loading ? '· Syncing topology...' : isSoftwareGl ? '· Software GL pacing' : ''}
      </div>
    </div>
  );
}
