import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Layers,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Eye,
  Sliders,
  AlertTriangle,
  Compass,
  Activity,
  CloudRain,
  ShieldAlert,
  Building2,
  Droplets
} from 'lucide-react';
import { api } from '../services/api';

export default function CityDigitalTwin3D({
  selectedLocation = null,
  locations = [],
  onSelectLocation = () => {},
  activeScenario = null,
  simulationIntensity = 45, // mm/h
  isSimulating = false,
  onToggleSimulation = () => {},
}) {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const animFrameRef = useRef(null);
  const waterPlaneRef = useRef(null);
  const buildingsGroupRef = useRef(null);
  const canalsGroupRef = useRef(null);

  // Simulation Controls & View States
  const [isPlaying, setIsPlaying] = useState(isSimulating);
  const [simSpeed, setSimSpeed] = useState(1.0);
  const [simTimeSeconds, setSimTimeSeconds] = useState(0);
  const [waterDepthMeters, setWaterDepthMeters] = useState(0.2);
  const [is2DMode, setIs2DMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Active Map Layers
  const [layers, setLayers] = useState({
    buildings: true,
    drainage: true,
    riskZones: true,
    waterAccumulation: true,
    elevationGrid: true,
    hotspotMarkers: true,
  });

  // Telemetry details
  const [topologyData, setTopologyData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Sync external simulation trigger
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
        const data = await api.getDigitalTwinTopology(locId);
        if (active) {
          setTopologyData(data);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load 3D topology:', err);
        if (active) setLoading(false);
      }
    };
    fetchTopology();
    return () => { active = false; };
  }, [selectedLocation]);

  // Initialize Three.js WebGL Scene
  useEffect(() => {
    if (!mountRef.current || !topologyData) return;

    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight || 560;

    // 1. Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b13);
    scene.fog = new THREE.FogExp2(0x060b13, 0.0018);
    sceneRef.current = scene;

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 1, 3000);
    camera.position.set(280, 260, 340);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // 3. Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    mountRef.current.replaceChildren(renderer.domElement);

    // 4. Lighting
    const ambientLight = new THREE.AmbientLight(0x1a2639, 1.8);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0x38bdf8, 2.2);
    dirLight.position.set(200, 400, 150);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    const pointCyan = new THREE.PointLight(0x00f5ff, 2.0, 500);
    pointCyan.position.set(0, 150, 0);
    scene.add(pointCyan);

    // 5. Terrain Ground Plane
    const groundGeo = new THREE.PlaneGeometry(750, 750, 32, 32);
    groundGeo.rotateX(-Math.PI / 2);

    // Procedural terrain elevation modification
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const dist = Math.sqrt(vx * vx + vz * vz);
      const elevOffset = Math.sin(vx * 0.02) * Math.cos(vz * 0.02) * 6 - (dist * 0.015);
      pos.setY(i, elevOffset);
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0c1524,
      roughness: 0.85,
      metalness: 0.2,
      wireframe: !layers.elevationGrid,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // 6. Grid Helper (Cyber/Futuristic Coordinate Plane)
    const gridHelper = new THREE.GridHelper(750, 36, 0x00f5ff, 0x1e293b);
    gridHelper.position.y = 0.5;
    scene.add(gridHelper);

    // 7. Extruded City Buildings
    const bldGroup = new THREE.Group();
    const bldGeo = new THREE.BoxGeometry(1, 1, 1);
    bldGeo.translate(0, 0.5, 0); // anchor at base

    topologyData.buildings.forEach((b) => {
      let bColor = 0x1e293b;
      if (b.type === 'COMMERCIAL') bColor = 0x1e3a5f;
      if (b.criticality === 'HIGH') bColor = 0x243b55;

      const bldMat = new THREE.MeshStandardMaterial({
        color: bColor,
        roughness: 0.4,
        metalness: 0.7,
      });

      const mesh = new THREE.Mesh(bldGeo, bldMat);
      mesh.scale.set(b.width, b.height, b.depth);
      mesh.position.set(b.x, 0, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      // Roof Edge Glow Wireframe
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(b.width, b.height, b.depth));
      const lineMat = new THREE.LineBasicMaterial({
        color: b.criticality === 'HIGH' ? 0x00f5ff : 0x0284c7,
        transparent: true,
        opacity: 0.45,
      });
      const wireframe = new THREE.LineSegments(edges, lineMat);
      wireframe.position.set(b.x, b.height / 2, b.z);

      mesh.add(wireframe);
      bldGroup.add(mesh);
    });
    scene.add(bldGroup);
    buildingsGroupRef.current = bldGroup;

    // 8. Drainage Canals
    const canalGroup = new THREE.Group();
    topologyData.canals?.forEach((canal) => {
      const points = canal.points.map((p) => new THREE.Vector3(p[0], 0.8, p[2]));
      const curve = new THREE.CatmullRomCurve3(points);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 5, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0369a1,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.8,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      canalGroup.add(tube);
    });
    scene.add(canalGroup);
    canalsGroupRef.current = canalGroup;

    // 9. Dynamic Flood Water Plane (Inundation Mesh)
    const waterGeo = new THREE.PlaneGeometry(740, 740, 48, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x00c8ff,
      emissive: 0x005577,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.65,
      roughness: 0.1,
      metalness: 0.8,
    });
    const waterPlane = new THREE.Mesh(waterGeo, waterMat);
    waterPlane.position.y = 1.0; // initial nominal level
    scene.add(waterPlane);
    waterPlaneRef.current = waterPlane;

    // 10. Animation Loop & Orbit Controls Simulation
    let angle = 0;
    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);

      // Subtle slow cinematic camera orbit unless in 2D top-down mode
      if (!is2DMode) {
        angle += 0.0018 * simSpeed;
        camera.position.x = 380 * Math.cos(angle);
        camera.position.z = 380 * Math.sin(angle);
        camera.lookAt(0, 20, 0);
      } else {
        camera.position.set(0, 450, 0);
        camera.lookAt(0, 0, 0);
      }

      // Gentle water ripple animation
      if (waterPlaneRef.current) {
        const time = Date.now() * 0.0025;
        const wPos = waterPlaneRef.current.geometry.attributes.position;
        for (let i = 0; i < wPos.count; i++) {
          const u = wPos.getX(i);
          const v = wPos.getZ(i);
          wPos.setY(i, Math.sin(u * 0.05 + time) * 0.5 + Math.cos(v * 0.05 + time) * 0.4);
        }
        waterPlaneRef.current.geometry.attributes.position.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };
    animate();

    // Resize Handler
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
      renderer.dispose();
      groundGeo.dispose();
      waterGeo.dispose();
    };
  }, [topologyData, is2DMode, layers]);

  // Hydraulic Flood Simulation Progression
  useEffect(() => {
    let simInterval = null;
    if (isPlaying) {
      simInterval = setInterval(() => {
        setSimTimeSeconds((prev) => {
          const next = prev + 1 * simSpeed;
          // Hydrological height formula: water height surges with rainfall intensity
          const surgeFactor = (simulationIntensity / 60) * 0.08 * simSpeed;
          const newDepth = Math.min(18.0, 0.5 + (next * surgeFactor));
          setWaterDepthMeters(parseFloat(newDepth.toFixed(2)));

          if (waterPlaneRef.current) {
            waterPlaneRef.current.position.y = 1.0 + (newDepth * 0.85);
            // Change color dynamically as water becomes critical
            if (newDepth > 8.0) {
              waterPlaneRef.current.material.color.setHex(0xdc2626); // Critical Red
              waterPlaneRef.current.material.emissive.setHex(0x7f1d1d);
            } else if (newDepth > 4.0) {
              waterPlaneRef.current.material.color.setHex(0xf97316); // High Orange
              waterPlaneRef.current.material.emissive.setHex(0x7c2d12);
            } else {
              waterPlaneRef.current.material.color.setHex(0x00c8ff); // Normal Cyan
              waterPlaneRef.current.material.emissive.setHex(0x005577);
            }
          }
          return next;
        });
      }, 100);
    }
    return () => clearInterval(simInterval);
  }, [isPlaying, simSpeed, simulationIntensity]);

  const handleResetSimulation = () => {
    setIsPlaying(false);
    setSimTimeSeconds(0);
    setWaterDepthMeters(0.2);
    if (waterPlaneRef.current) {
      waterPlaneRef.current.position.y = 1.0;
      waterPlaneRef.current.material.color.setHex(0x00c8ff);
      waterPlaneRef.current.material.emissive.setHex(0x005577);
    }
  };

  const toggleLayer = (layerKey) => {
    setLayers((prev) => ({ ...prev, [layerKey]: !prev[layerKey] }));
  };

  return (
    <div className={`digital-twin-container ${isFullscreen ? 'fullscreen-mode' : ''}`} style={{ position: 'relative', width: '100%', borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(0, 245, 255, 0.25)', background: '#060b13' }}>
      {/* 3D WebGL Canvas Viewport */}
      <div ref={mountRef} style={{ width: '100%', height: isFullscreen ? '100vh' : '580px', cursor: 'grab' }} />

      {/* Floating Header & Location Badge */}
      <div style={{ position: 'absolute', top: '16px', left: '16px', zIndex: 10, display: 'flex', gap: '10px', alignItems: 'center' }}>
        <div style={{ background: 'rgba(6, 11, 19, 0.85)', backdropFilter: 'blur(12px)', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '10px', padding: '8px 16px', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Building2 size={18} color="#00f5ff" />
          <div>
            <div style={{ fontSize: '0.88rem', fontWeight: '700', letterSpacing: '0.04em' }}>
              {selectedLocation?.name || 'Metropolitan Urban Basin'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
              3D City Digital Twin • Hydraulic Terrain Model
            </div>
          </div>
        </div>

        {/* 2D / 3D Switcher */}
        <button
          onClick={() => setIs2DMode(!is2DMode)}
          style={{
            background: is2DMode ? '#0284c7' : 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(0, 245, 255, 0.4)',
            color: '#fff',
            padding: '8px 14px',
            borderRadius: '8px',
            fontSize: '0.75rem',
            fontWeight: '600',
            cursor: 'pointer',
            backdropFilter: 'blur(8px)',
          }}
        >
          {is2DMode ? 'Switch to 3D Orbit' : 'Top-Down 2D View'}
        </button>

        {/* Fullscreen Toggle */}
        <button
          onClick={() => setIsFullscreen(!isFullscreen)}
          style={{
            background: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            color: '#fff',
            padding: '8px',
            borderRadius: '8px',
            cursor: 'pointer',
          }}
          title="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>

      {/* Floating Layer Controls (Top Right) */}
      <div style={{ position: 'absolute', top: '16px', right: '16px', zIndex: 10, background: 'rgba(6, 11, 19, 0.88)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255, 255, 255, 0.15)', borderRadius: '12px', padding: '12px', color: '#fff', minWidth: '190px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', fontWeight: '700', marginBottom: '8px', color: '#00f5ff' }}>
          <Layers size={15} /> Map Layers
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.75rem' }}>
          {Object.entries({
            buildings: 'City Buildings 3D',
            drainage: 'Drainage & Canals',
            elevationGrid: 'Elevation Contour',
            waterAccumulation: 'Inundation Plane',
          }).map(([k, label]) => (
            <label key={k} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: layers[k] ? '#e2e8f0' : '#64748b' }}>
              <input
                type="checkbox"
                checked={layers[k]}
                onChange={() => toggleLayer(k)}
                style={{ accentColor: '#00f5ff' }}
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      {/* Simulation Playback & Timeline Controls (Bottom Overlay) */}
      <div style={{ position: 'absolute', bottom: '16px', left: '16px', right: '16px', zIndex: 10, background: 'rgba(6, 11, 19, 0.92)', backdropFilter: 'blur(16px)', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '14px', padding: '14px 20px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px', color: '#fff' }}>
        
        {/* Play/Pause & Reset */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={() => {
              setIsPlaying(!isPlaying);
              onToggleSimulation();
            }}
            style={{
              background: isPlaying ? '#ef4444' : '#00f5ff',
              color: isPlaying ? '#fff' : '#060b13',
              border: 'none',
              padding: '8px 16px',
              borderRadius: '8px',
              fontWeight: '700',
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: '0 0 15px rgba(0, 245, 255, 0.4)'
            }}
          >
            {isPlaying ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Run Simulation</>}
          </button>

          <button
            onClick={handleResetSimulation}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              color: '#94a3b8',
              padding: '8px 12px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.78rem'
            }}
            title="Reset Simulation"
          >
            <RotateCcw size={14} /> Reset
          </button>
        </div>

        {/* Speed Adjustment */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: '#94a3b8' }}>
          <span>Speed:</span>
          {[0.5, 1.0, 2.0, 4.0].map((spd) => (
            <button
              key={spd}
              onClick={() => setSimSpeed(spd)}
              style={{
                background: simSpeed === spd ? 'rgba(0, 245, 255, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                border: simSpeed === spd ? '1px solid #00f5ff' : '1px solid rgba(255, 255, 255, 0.1)',
                color: simSpeed === spd ? '#00f5ff' : '#94a3b8',
                borderRadius: '6px',
                padding: '3px 8px',
                cursor: 'pointer',
                fontSize: '0.72rem',
                fontWeight: '600'
              }}
            >
              {spd}x
            </button>
          ))}
        </div>

        {/* Water-Depth Legend */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.75rem' }}>
          <span style={{ color: '#94a3b8' }}>Estimated Depth:</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#00c8ff' }} />
            <span>&lt; 0.5m (Safe)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#f97316' }} />
            <span>0.5m - 1.2m (High)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#ef4444' }} />
            <span>&gt; 1.2m (Submerged)</span>
          </div>
        </div>

        {/* Active Telemetry Readout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', background: 'rgba(0, 245, 255, 0.08)', border: '1px solid rgba(0, 245, 255, 0.25)', padding: '6px 14px', borderRadius: '8px' }}>
          <div>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>SIMULATED WATER DEPTH</div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: waterDepthMeters > 4 ? '#ef4444' : (waterDepthMeters > 2 ? '#f97316' : '#00f5ff') }}>
              {waterDepthMeters.toFixed(1)} m
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>ELAPSED</div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#fff' }}>
              +{Math.floor(simTimeSeconds / 60)}h {Math.floor(simTimeSeconds % 60)}m
            </div>
          </div>
        </div>

      </div>

      {/* Model Transparency Disclaimer */}
      <div style={{ position: 'absolute', top: '70px', left: '16px', zIndex: 5, background: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(6px)', padding: '4px 8px', borderRadius: '6px', fontSize: '0.68rem', color: '#64748b' }}>
        * Illustrative Estimated Model — Topological & Hydraulic Approximation
      </div>
    </div>
  );
}
