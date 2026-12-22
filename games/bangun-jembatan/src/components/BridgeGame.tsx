import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Wrench,
  Undo2,
  Trash2,
  Move,
  Grid,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Eye,
  Lightbulb,
  Home,
} from 'lucide-react';
import { bridgeAudio } from '../game/audio';
import { createInitialBlueprint, getSpanGeometry, LEVELS } from '../game/levels';
import { DECK_Y, MATERIAL_ORDER, MATERIALS, UNIT_PX } from '../game/materials';
import {
  calculateBlueprintCost,
  calculateStars,
  canPlaceBeam,
  cloneBlueprint,
  countMaterialUsage,
  createSimulation,
  pruneOrphanNodes,
  stepSimulation,
} from '../game/physics';
import {
  CameraState,
  computeAutoFitCamera,
  createParticlePool,
  HoverPreview,
  renderFrame,
  screenToWorld,
  spawnParticles,
  updateParticles,
} from '../game/renderer';
import {
  loadProgress,
  loadSavedBlueprint,
  loadSoundEnabled,
  ProgressMap,
  saveBlueprint,
  saveProgress,
  saveSoundEnabled,
} from '../game/storage';
import {
  AppScreen,
  Blueprint,
  BuildTool,
  LevelDef,
  MaterialId,
  NodeData,
  SimPhase,
  SimState,
  TestResultSnapshot,
  UndoEntry,
  VisualMode,
} from '../game/types';
import { VEHICLES } from '../game/vehicles';
import { MaterialIcon, VehicleIcon } from './GameIcons';
import { LevelSelectModal } from './LevelSelectModal';
import { ResultModal } from './ResultModal';
import { TitleScreen } from './TitleScreen';

const VISUAL_MODES: Array<{ id: VisualMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'stress', label: 'Tegangan' },
  { id: 'deform', label: 'Deformasi' },
  { id: 'damage', label: 'Kerusakan' },
];

function getInitialAutoStart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function snapToGrid(wx: number, wy: number, level: LevelDef) {
  const { leftX } = getSpanGeometry(level);
  const step = UNIT_PX * 0.5;
  const gx = leftX + Math.round((wx - leftX) / step) * step;
  const gy = DECK_Y + Math.round((wy - DECK_Y) / step) * step;
  const clampedX = Math.max(leftX - UNIT_PX * 0.5, Math.min(leftX + (level.spanUnits + 0.5) * UNIT_PX, gx));
  const clampedY = Math.max(DECK_Y - UNIT_PX * 3.5, Math.min(level.floorY - 12, gy));
  return { x: clampedX, y: clampedY };
}

function getNextId(items: Array<{ id: number }>): number {
  let max = 0;
  for (const item of items) {
    if (item.id > max) max = item.id;
  }
  return max + 1;
}

export function BridgeGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [progress, setProgress] = useState<ProgressMap>(() => loadProgress());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const enabled = loadSoundEnabled();
    bridgeAudio.setEnabled(enabled);
    return enabled;
  });

  const [screen, setScreen] = useState<AppScreen>(() =>
    getInitialAutoStart() ? 'playing' : 'title',
  );
  const [levelId, setLevelId] = useState<number>(1);
  const [simPhase, setSimPhase] = useState<SimPhase>('build');
  const [tool, setTool] = useState<BuildTool>('road');
  const [visualMode, setVisualMode] = useState<VisualMode>('normal');
  const [showGuide, setShowGuide] = useState<boolean>(true);
  const [showLevelModal, setShowLevelModal] = useState<boolean>(false);
  const [blueprint, setBlueprint] = useState<Blueprint>(() => {
    const lvl = LEVELS[0];
    return loadSavedBlueprint(lvl.id) ?? createInitialBlueprint(lvl);
  });
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [result, setResult] = useState<TestResultSnapshot | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Discrete live simulation telemetry synced at ~6Hz (never 60Hz!)
  const [simHud, setSimHud] = useState({
    damagePercent: 0,
    maxLoadKg: 0,
    vehicleProgress: 0,
    brokenCount: 0,
  });

  const level: LevelDef = useMemo(
    () => LEVELS.find((l) => l.id === levelId) ?? LEVELS[0],
    [levelId],
  );
  const vehicleSpec = VEHICLES[level.vehicle];
  const materialUsage = useMemo(() => countMaterialUsage(blueprint.beams), [blueprint.beams]);
  const blueprintCost = useMemo(() => calculateBlueprintCost(blueprint.beams), [blueprint.beams]);

  const totalStars = useMemo(
    () => Object.values(progress).reduce((sum, p) => sum + (p.stars ?? 0), 0),
    [progress],
  );
  const completedCount = useMemo(
    () => Object.values(progress).filter((p) => p.completed).length,
    [progress],
  );

  // Mutable refs for 60 FPS canvas loop without React re-renders
  const screenRef = useRef<AppScreen>(screen);
  const levelRef = useRef<LevelDef>(level);
  const blueprintRef = useRef<Blueprint>(blueprint);
  const simRef = useRef<SimState | null>(null);
  const simPhaseRef = useRef<SimPhase>(simPhase);
  const toolRef = useRef<BuildTool>(tool);
  const visualModeRef = useRef<VisualMode>(visualMode);
  const showGuideRef = useRef<boolean>(showGuide);
  const cameraRef = useRef<CameraState>({ x: 0, y: 40, zoom: 1 });
  const sizeRef = useRef<{ width: number; height: number }>({ width: 390, height: 844 });
  const particlesRef = useRef(createParticlePool());
  const toastTimerRef = useRef<number | null>(null);

  // Pointer interaction state in refs
  const hoveredNodeIdRef = useRef<number | null>(null);
  const hoveredBeamIdRef = useRef<number | null>(null);
  const dragStartNodeRef = useRef<NodeData | null>(null);
  const dragStartWasNewRef = useRef<boolean>(false);
  const movingNodeIdRef = useRef<number | null>(null);
  const dragPreviewRef = useRef<HoverPreview | null>(null);
  const isPanningRef = useRef<boolean>(false);
  const panStartRef = useRef<{ sx: number; sy: number; cx: number; cy: number } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const pinchZoomRef = useRef<number>(1);
  const lastHudSyncRef = useRef<number>(0);

  useEffect(() => {
    screenRef.current = screen;
    const bodyState =
      screen === 'title'
        ? 'title'
        : screen === 'paused'
          ? 'paused'
          : screen === 'result'
            ? 'gameover'
            : 'playing';
    document.body.dataset.state = bodyState;
  }, [screen]);

  useEffect(() => {
    document.body.dataset.phase = simPhase;
    document.body.dataset.level = String(levelId);
    document.body.dataset.beams = String(blueprint.beams.length);
  }, [simPhase, levelId, blueprint.beams.length]);

  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  useEffect(() => {
    blueprintRef.current = blueprint;
  }, [blueprint]);

  useEffect(() => {
    simPhaseRef.current = simPhase;
  }, [simPhase]);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);

  useEffect(() => {
    visualModeRef.current = visualMode;
  }, [visualMode]);

  useEffect(() => {
    showGuideRef.current = showGuide;
  }, [showGuide]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 1900);
  }, []);

  const fitCamera = useCallback((targetLevel?: LevelDef) => {
    const lvl = targetLevel ?? levelRef.current;
    const { width, height } = sizeRef.current;
    const isNarrow = width < 640;
    const topReserve = isNarrow ? 102 : 76;
    const bottomReserve = isNarrow ? 186 : 158;
    cameraRef.current = computeAutoFitCamera(lvl, width, height, topReserve, bottomReserve);
  }, []);

  const persistCurrentBlueprint = useCallback((lvlId: number, bp: Blueprint) => {
    saveBlueprint(lvlId, bp);
  }, []);

  const pushUndo = useCallback((bp: Blueprint) => {
    setUndoStack((prev) => [...prev.slice(-24), cloneBlueprint(bp)]);
  }, []);

  const loadLevelById = useCallback(
    (id: number, keepScreenPlaying = true) => {
      const target = LEVELS.find((l) => l.id === id) ?? LEVELS[0];
      const saved = loadSavedBlueprint(target.id);
      const nextBp = saved ?? createInitialBlueprint(target);
      simRef.current = null;
      setLevelId(target.id);
      setBlueprint(nextBp);
      setUndoStack([]);
      setSimPhase('build');
      setResult(null);
      setSimHud({ damagePercent: 0, maxLoadKg: 0, vehicleProgress: 0, brokenCount: 0 });
      setShowGuide(Boolean(target.guide));
      setShowLevelModal(false);
      if (keepScreenPlaying) {
        setScreen('playing');
      }
      fitCamera(target);
    },
    [fitCamera],
  );

  const handleStartFromTitle = useCallback(() => {
    bridgeAudio.playClick();
    // Pick highest unlocked incomplete level or level 1
    const firstOpen =
      LEVELS.find((l) => progress[l.id]?.unlocked && !progress[l.id]?.completed) ??
      LEVELS[0];
    loadLevelById(firstOpen.id, true);
  }, [loadLevelById, progress]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      bridgeAudio.setEnabled(next);
      saveSoundEnabled(next);
      if (next) bridgeAudio.playClick();
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    if (simPhaseRef.current !== 'build') return;
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const restored = cloneBlueprint(last);
      setBlueprint(restored);
      persistCurrentBlueprint(levelRef.current.id, restored);
      bridgeAudio.playErase();
      return prev.slice(0, -1);
    });
  }, [persistCurrentBlueprint]);

  const handleResetBuild = useCallback(() => {
    bridgeAudio.playErase();
    simRef.current = null;
    setSimPhase('build');
    setScreen('playing');
    setResult(null);
    setSimHud({ damagePercent: 0, maxLoadKg: 0, vehicleProgress: 0, brokenCount: 0 });
    const fresh = createInitialBlueprint(levelRef.current);
    pushUndo(blueprintRef.current);
    setBlueprint(fresh);
    persistCurrentBlueprint(levelRef.current.id, fresh);
    fitCamera(levelRef.current);
  }, [fitCamera, persistCurrentBlueprint, pushUndo]);

  const handleRepairToBuild = useCallback(() => {
    bridgeAudio.playClick();
    simRef.current = null;
    setSimPhase('build');
    setScreen('playing');
    setResult(null);
    setSimHud({ damagePercent: 0, maxLoadKg: 0, vehicleProgress: 0, brokenCount: 0 });
  }, []);

  const finishTestOutcome = useCallback(
    (outcome: 'success' | 'failed', failReason: string) => {
      const sim = simRef.current;
      const lvl = levelRef.current;
      const bp = blueprintRef.current;
      if (!sim) return;

      const cost = calculateBlueprintCost(bp.beams);
      const stars = calculateStars(outcome, cost, lvl, sim.damagePercent);
      const snapshot: TestResultSnapshot = {
        outcome,
        levelId: lvl.id,
        stars,
        damagePercent: sim.damagePercent,
        brokenCount: sim.brokenCount,
        totalBeams: sim.totalBeams,
        maxLoadKg: sim.maxLoadKg,
        materialCost: cost,
        materialCount: bp.beams.length,
        budget: lvl.budget,
        failReason,
        peakStressPercent: Math.round(sim.peakStressGlobal * 100),
      };

      setResult(snapshot);
      setSimPhase(outcome);
      setScreen('result');

      if (outcome === 'success') {
        bridgeAudio.playSuccess();
        setProgress((prev) => {
          const next = { ...prev };
          const current = next[lvl.id];
          next[lvl.id] = {
            unlocked: true,
            completed: true,
            stars: Math.max(current?.stars ?? 0, stars),
            bestCost:
              current?.bestCost === null || current?.bestCost === undefined
                ? cost
                : Math.min(current.bestCost, cost),
            bestMaxLoadKg: Math.max(current?.bestMaxLoadKg ?? 0, sim.maxLoadKg),
            bestDamagePercent: Math.min(current?.bestDamagePercent ?? 100, sim.damagePercent),
          };
          if (lvl.id < LEVELS.length) {
            next[lvl.id + 1] = {
              ...(next[lvl.id + 1] ?? {
                unlocked: true,
                stars: 0,
                bestCost: null,
                bestMaxLoadKg: 0,
                bestDamagePercent: 100,
                completed: false,
              }),
              unlocked: true,
            };
          }
          saveProgress(next);
          return next;
        });
      } else {
        bridgeAudio.playFail();
      }
    },
    [],
  );

  const handleStartTest = useCallback(() => {
    const bp = blueprintRef.current;
    const roadCount = bp.beams.filter((b) => MATERIALS[b.material].isRoad).length;
    if (roadCount === 0) {
      bridgeAudio.playInvalid();
      showToast('Pasang Jalan Jembatan terlebih dahulu');
      return;
    }
    bridgeAudio.playStartTest();
    persistCurrentBlueprint(levelRef.current.id, bp);
    dragPreviewRef.current = null;
    dragStartNodeRef.current = null;
    const sim = createSimulation(bp, levelRef.current);
    simRef.current = sim;
    setResult(null);
    setSimPhase('running');
    setScreen('playing');
    setSimHud({ damagePercent: 0, maxLoadKg: 0, vehicleProgress: 0, brokenCount: 0 });
  }, [persistCurrentBlueprint, showToast]);

  const handleTogglePauseSim = useCallback(() => {
    if (simPhaseRef.current === 'running') {
      bridgeAudio.playClick();
      setSimPhase('paused');
      setScreen('paused');
    } else if (simPhaseRef.current === 'paused') {
      bridgeAudio.playClick();
      setSimPhase('running');
      setScreen('playing');
    }
  }, []);

  const handleZoom = useCallback((factor: number) => {
    const cam = cameraRef.current;
    cam.zoom = Math.max(0.4, Math.min(2.4, cam.zoom * factor));
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current === 'title' || showLevelModal) return;
      const key = e.key.toLowerCase();
      if (key === 'escape' || key === 'p') {
        if (simPhaseRef.current === 'running' || simPhaseRef.current === 'paused') {
          e.preventDefault();
          handleTogglePauseSim();
        }
        return;
      }
      if (key === 't' && simPhaseRef.current === 'build') {
        e.preventDefault();
        handleStartTest();
      } else if (key === 'r') {
        e.preventDefault();
        if (simPhaseRef.current === 'build') handleResetBuild();
        else handleRepairToBuild();
      } else if (key === 'z' && simPhaseRef.current === 'build') {
        e.preventDefault();
        handleUndo();
      } else if (key === 'e' && simPhaseRef.current === 'build') {
        setTool('erase');
      } else if (key === 'm' && simPhaseRef.current === 'build') {
        setTool('move');
      } else if (['1', '2', '3', '4', '5', '6'].includes(key) && simPhaseRef.current === 'build') {
        const idx = Number(key) - 1;
        setTool(MATERIAL_ORDER[idx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRepairToBuild, handleResetBuild, handleStartTest, handleTogglePauseSim, handleUndo, showLevelModal]);

  // ResizeObserver for crisp HiDPI Canvas sizing
  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const resize = () => {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      sizeRef.current = { width: w, height: h };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitCamera(levelRef.current);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitCamera]);

  // Main 60 FPS Canvas & Simulation Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const { width, height } = sizeRef.current;
      const sim = simRef.current;

      if (sim && simPhaseRef.current === 'running') {
        stepSimulation(sim, levelRef.current, dt, {
          onBeamBreak: (bx, by, material) => {
            bridgeAudio.playBreak();
            spawnParticles(particlesRef.current, bx, by, 14, 'spark', '#FBBF24');
            spawnParticles(
              particlesRef.current,
              bx,
              by,
              8,
              'debris',
              MATERIALS[material].color,
            );
          },
          onVehicleSplash: (vx, vy) => {
            bridgeAudio.playSplash();
            const color = levelRef.current.theme === 'canyon' ? '#8A5D41' : '#BAE6FD';
            spawnParticles(particlesRef.current, vx, vy, 24, 'splash', color);
          },
          onCreak: (stress) => {
            bridgeAudio.playCreak(stress);
          },
          onOutcome: (outcome, reason) => {
            finishTestOutcome(outcome, reason);
          },
        });

        // Throttled HUD updates (~6 Hz)
        if (now - lastHudSyncRef.current > 150) {
          lastHudSyncRef.current = now;
          const avgProgress =
            sim.vehicles.reduce((sum, v) => sum + v.distanceRatio, 0) /
            Math.max(1, sim.vehicles.length);
          setSimHud({
            damagePercent: sim.damagePercent,
            maxLoadKg: sim.maxLoadKg,
            vehicleProgress: Math.round(avgProgress * 100),
            brokenCount: sim.brokenCount,
          });
        }
      }

      updateParticles(particlesRef.current, dt, levelRef.current.floorY);

      if (ctx) {
        renderFrame(ctx, {
          level: levelRef.current,
          blueprint: blueprintRef.current,
          sim,
          camera:
            screenRef.current === 'title'
              ? computeAutoFitCamera(levelRef.current, width, height, 118, 96)
              : cameraRef.current,
          visualMode: visualModeRef.current,
          tool: toolRef.current,
          showGuide: showGuideRef.current,
          isTitleShowcase: screenRef.current === 'title',
          hoveredNodeId: hoveredNodeIdRef.current,
          hoveredBeamId: hoveredBeamIdRef.current,
          dragPreview: dragPreviewRef.current,
          particles: particlesRef.current,
          time: now * 0.001,
          width,
          height,
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [finishTestOutcome]);

  // Pointer & Touch helpers
  const getCanvasPoint = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { sx: 0, sy: 0, wx: 0, wy: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const w = screenToWorld(sx, sy, sizeRef.current.width, sizeRef.current.height, cameraRef.current);
    return { sx, sy, wx: w.x, wy: w.y };
  };

  const findNearestNode = (wx: number, wy: number, maxScreenPx = 30): NodeData | null => {
    const maxWorld = maxScreenPx / Math.max(0.4, cameraRef.current.zoom);
    let best: NodeData | null = null;
    let bestDist = maxWorld;
    for (const n of blueprintRef.current.nodes) {
      const d = Math.hypot(n.x - wx, n.y - wy);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  };

  const findNearestBeamId = (wx: number, wy: number, maxScreenPx = 22): number | null => {
    const maxWorld = maxScreenPx / Math.max(0.4, cameraRef.current.zoom);
    const nodeMap = new Map<number, NodeData>();
    for (const n of blueprintRef.current.nodes) nodeMap.set(n.id, n);
    let bestId: number | null = null;
    let bestDist = maxWorld;
    for (const b of blueprintRef.current.beams) {
      const na = nodeMap.get(b.a);
      const nb = nodeMap.get(b.b);
      if (!na || !nb) continue;
      const d = pointToSegmentDist(wx, wy, na.x, na.y, nb.x, nb.y);
      if (d < bestDist) {
        bestDist = d;
        bestId = b.id;
      }
    }
    return bestId;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (screenRef.current !== 'playing' || showLevelModal) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sx, sy, wx, wy } = getCanvasPoint(e.clientX, e.clientY);
    activePointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // Multi-touch pinch zoom
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchZoomRef.current = cameraRef.current.zoom;
      dragStartNodeRef.current = null;
      dragPreviewRef.current = null;
      return;
    }

    // Pan with right/middle button or during test mode
    if (e.button === 1 || e.button === 2 || simPhaseRef.current !== 'build') {
      isPanningRef.current = true;
      panStartRef.current = {
        sx,
        sy,
        cx: cameraRef.current.x,
        cy: cameraRef.current.y,
      };
      return;
    }

    const activeTool = toolRef.current;

    if (activeTool === 'erase') {
      const bid = findNearestBeamId(wx, wy, 24);
      if (bid !== null) {
        pushUndo(blueprintRef.current);
        const pruned = pruneOrphanNodes({
          nodes: blueprintRef.current.nodes,
          beams: blueprintRef.current.beams.filter((b) => b.id !== bid),
        });
        setBlueprint(pruned);
        persistCurrentBlueprint(levelRef.current.id, pruned);
        bridgeAudio.playErase();
      }
      return;
    }

    if (activeTool === 'move') {
      const near = findNearestNode(wx, wy, 32);
      if (near && !near.fixed) {
        pushUndo(blueprintRef.current);
        movingNodeIdRef.current = near.id;
      } else {
        isPanningRef.current = true;
        panStartRef.current = {
          sx,
          sy,
          cx: cameraRef.current.x,
          cy: cameraRef.current.y,
        };
      }
      return;
    }

    // Material placement: start from nearest node or snapped grid coordinate
    const mat = activeTool as MaterialId;
    const near = findNearestNode(wx, wy, 32);
    if (near) {
      dragStartNodeRef.current = near;
      dragStartWasNewRef.current = false;
    } else {
      const snapped = snapToGrid(wx, wy, levelRef.current);
      dragStartNodeRef.current = {
        id: -1,
        x: snapped.x,
        y: snapped.y,
        fixed: false,
      };
      dragStartWasNewRef.current = true;
    }

    dragPreviewRef.current = {
      startNode: dragStartNodeRef.current,
      endX: dragStartNodeRef.current.x,
      endY: dragStartNodeRef.current.y,
      snapNode: null,
      valid: false,
      lengthUnits: 0,
      material: mat,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy, wx, wy } = getCanvasPoint(e.clientX, e.clientY);
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
    }

    // Handle pinch zoom
    if (activePointersRef.current.size === 2 && pinchDistRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 10) {
        const nextZoom = (pinchZoomRef.current * dist) / pinchDistRef.current;
        cameraRef.current.zoom = Math.max(0.4, Math.min(2.4, nextZoom));
      }
      return;
    }

    if (isPanningRef.current && panStartRef.current) {
      const dx = (sx - panStartRef.current.sx) / cameraRef.current.zoom;
      const dy = (sy - panStartRef.current.sy) / cameraRef.current.zoom;
      cameraRef.current.x = panStartRef.current.cx - dx;
      cameraRef.current.y = panStartRef.current.cy - dy;
      return;
    }

    if (simPhaseRef.current !== 'build') return;

    // Move node mode
    if (movingNodeIdRef.current !== null) {
      const snapped = snapToGrid(wx, wy, levelRef.current);
      const id = movingNodeIdRef.current;
      const next: Blueprint = {
        nodes: blueprintRef.current.nodes.map((n) =>
          n.id === id ? { ...n, x: snapped.x, y: snapped.y } : n,
        ),
        beams: blueprintRef.current.beams,
      };
      blueprintRef.current = next;
      setBlueprint(next);
      return;
    }

    // Update hover affordances
    const nearNode = findNearestNode(wx, wy, 28);
    hoveredNodeIdRef.current = nearNode?.id ?? null;
    if (toolRef.current === 'erase') {
      hoveredBeamIdRef.current = findNearestBeamId(wx, wy, 24);
    } else {
      hoveredBeamIdRef.current = null;
    }

    // Update beam placement preview
    if (dragStartNodeRef.current) {
      const mat = toolRef.current as MaterialId;
      let endX: number;
      let endY: number;
      let snapNode: NodeData | null = null;

      if (nearNode && nearNode.id !== dragStartNodeRef.current.id) {
        endX = nearNode.x;
        endY = nearNode.y;
        snapNode = nearNode;
      } else {
        const snapped = snapToGrid(wx, wy, levelRef.current);
        endX = snapped.x;
        endY = snapped.y;
      }

      const check = canPlaceBeam(
        blueprintRef.current,
        levelRef.current,
        mat,
        dragStartNodeRef.current.x,
        dragStartNodeRef.current.y,
        endX,
        endY,
        dragStartNodeRef.current.id > 0 ? dragStartNodeRef.current.id : undefined,
        snapNode?.id,
      );

      dragPreviewRef.current = {
        startNode: dragStartNodeRef.current,
        endX,
        endY,
        snapNode,
        valid: check.ok,
        reason: check.reason,
        lengthUnits: check.lengthPx / UNIT_PX,
        material: mat,
      };
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (isPanningRef.current) {
      isPanningRef.current = false;
      panStartRef.current = null;
      return;
    }
    if (movingNodeIdRef.current !== null) {
      movingNodeIdRef.current = null;
      persistCurrentBlueprint(levelRef.current.id, blueprintRef.current);
      bridgeAudio.playClick();
      return;
    }

    const preview = dragPreviewRef.current;
    const startNode = dragStartNodeRef.current;
    dragStartNodeRef.current = null;
    dragPreviewRef.current = null;

    if (!preview || !startNode || simPhaseRef.current !== 'build') return;
    if (Math.hypot(preview.endX - startNode.x, preview.endY - startNode.y) < 16) return;

    if (!preview.valid) {
      bridgeAudio.playInvalid();
      if (preview.reason) showToast(preview.reason);
      return;
    }

    const bp = cloneBlueprint(blueprintRef.current);
    pushUndo(blueprintRef.current);

    let aId = startNode.id;
    if (dragStartWasNewRef.current || aId < 0) {
      const existing = bp.nodes.find((n) => Math.hypot(n.x - startNode.x, n.y - startNode.y) < 6);
      if (existing) {
        aId = existing.id;
      } else {
        aId = getNextId(bp.nodes);
        bp.nodes.push({ id: aId, x: startNode.x, y: startNode.y, fixed: false });
      }
    }

    let bId: number;
    if (preview.snapNode) {
      bId = preview.snapNode.id;
    } else {
      const existing = bp.nodes.find((n) => Math.hypot(n.x - preview.endX, n.y - preview.endY) < 6);
      if (existing) {
        bId = existing.id;
      } else {
        bId = getNextId(bp.nodes);
        bp.nodes.push({ id: bId, x: preview.endX, y: preview.endY, fixed: false });
      }
    }

    if (aId === bId) return;
    const newBeamId = getNextId(bp.beams);
    bp.beams.push({
      id: newBeamId,
      a: aId,
      b: bId,
      material: preview.material,
    });

    setBlueprint(bp);
    persistCurrentBlueprint(levelRef.current.id, bp);
    bridgeAudio.playPlace(preview.material);
    spawnParticles(
      particlesRef.current,
      (startNode.x + preview.endX) * 0.5,
      (startNode.y + preview.endY) * 0.5,
      5,
      'dust',
      '#F8FAFC',
    );
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    handleZoom(factor);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-[#18222C]"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Full-viewport interactive 2D Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="bridge-canvas"
        className="block w-full h-full touch-none cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      />

      {/* Title Screen Overlay */}
      {screen === 'title' && !showLevelModal && (
        <TitleScreen
          completedCount={completedCount}
          totalStars={totalStars}
          maxStars={LEVELS.length * 3}
          onStart={handleStartFromTitle}
          onOpenLevels={() => {
            bridgeAudio.playClick();
            setShowLevelModal(true);
          }}
        />
      )}

      {/* Playing / Build / Test HUD */}
      {screen !== 'title' && (
        <>
          {/* TOP COMPACT BAR */}
          <header className="fixed top-0 inset-x-0 z-20 pointer-events-none px-2.5 pt-2">
            <div className="max-w-3xl mx-auto flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 bg-[#18222C]/92 border border-[#304252] rounded-xl px-2.5 py-1.5 shadow-lg pointer-events-auto">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    aria-label="Kembali ke menu utama"
                    onClick={() => {
                      bridgeAudio.playClick();
                      simRef.current = null;
                      setSimPhase('build');
                      setScreen('title');
                    }}
                    className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#243240] hover:bg-[#314254] text-[#E2E8F0] shrink-0 cursor-pointer"
                  >
                    <Home className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      bridgeAudio.playClick();
                      setShowLevelModal(true);
                    }}
                    className="flex items-center gap-1.5 px-2.5 h-9 rounded-lg bg-[#243240] hover:bg-[#314254] text-[#F8FAFC] shrink-0 cursor-pointer"
                  >
                    <Grid className="w-4 h-4 text-[#F59E0B]" />
                    <span className="font-display font-bold text-lg leading-none whitespace-nowrap">
                      LV {level.id}
                    </span>
                  </button>
                  <div className="hidden sm:flex flex-col min-w-0 leading-tight">
                    <span className="text-xs font-bold text-[#F8FAFC] truncate">
                      {level.title}
                    </span>
                    <span className="text-[11px] text-[#9FB3C8] flex items-center gap-1 truncate">
                      <VehicleIcon id={level.vehicle} className="w-4 h-3 shrink-0" />
                      {vehicleSpec.name} · {vehicleSpec.massKg} kg
                    </span>
                  </div>
                </div>

                {/* Budget & Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right leading-tight pr-1">
                    <div className="text-[10px] font-semibold text-[#9FB3C8] uppercase tracking-wider">
                      Biaya
                    </div>
                    <div
                      className={`font-mono-tech text-xs sm:text-sm font-bold leading-none ${
                        blueprintCost > level.budget ? 'text-[#EF4444]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {blueprintCost}/{level.budget}
                    </div>
                  </div>
                  {level.guide && simPhase === 'build' && (
                    <button
                      type="button"
                      aria-label={showGuide ? 'Sembunyikan panduan' : 'Tampilkan panduan'}
                      onClick={() => {
                        bridgeAudio.playClick();
                        setShowGuide((g) => !g);
                      }}
                      className={`w-9 h-9 flex items-center justify-center rounded-lg border shrink-0 cursor-pointer ${
                        showGuide
                          ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B]'
                          : 'bg-[#243240] border-transparent text-[#9FB3C8]'
                      }`}
                    >
                      <Lightbulb className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
                    onClick={handleToggleSound}
                    className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#243240] hover:bg-[#314254] text-[#F8FAFC] shrink-0 cursor-pointer"
                  >
                    {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#9FB3C8]" />}
                  </button>
                </div>
              </div>

              {/* Visualization Mode Switcher Row + Mobile Vehicle Line */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-0.5 bg-[#18222C]/90 border border-[#304252] rounded-lg p-0.5 pointer-events-auto">
                  <Eye className="hidden sm:block w-3.5 h-3.5 text-[#9FB3C8] ml-1.5 mr-0.5 shrink-0" />
                  {VISUAL_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        bridgeAudio.playClick();
                        setVisualMode(m.id);
                      }}
                      className={`px-2 sm:px-2.5 py-1 rounded text-[10.5px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        visualMode === m.id
                          ? 'bg-[#F59E0B] text-[#111827]'
                          : 'text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="sm:hidden flex items-center gap-1 px-2 py-1 rounded-lg bg-[#18222C]/90 border border-[#304252] text-[10px] font-semibold text-[#E2E8F0] whitespace-nowrap shrink-0">
                  <VehicleIcon id={level.vehicle} className="w-3.5 h-2.5 shrink-0" />
                  <span className="font-mono-tech">{vehicleSpec.massKg}kg</span>
                </div>
              </div>

              {/* Stress Color Legend when visualization overlay is active */}
              {visualMode !== 'normal' && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-2.5 py-1 rounded-lg bg-[#18222C]/88 border border-[#304252] text-[10px] font-medium text-[#E2E8F0] w-fit">
                  <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-[#22C55E] inline-block" />Aman</span>
                  <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-[#EAB308] inline-block" />Terbebani</span>
                  <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-[#F97316] inline-block" />Tinggi</span>
                  <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-[#EF4444] inline-block" />Hampir Patah</span>
                  <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-sm bg-[#64748B] inline-block" />Rusak</span>
                </div>
              )}
            </div>
          </header>

          {/* Compact right-side Zoom Controls */}
          <div className="fixed right-2.5 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-1.5 pointer-events-auto">
            <button
              type="button"
              aria-label="Perbesar"
              onClick={() => handleZoom(1.2)}
              className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#18222C]/88 border border-[#304252] text-[#F8FAFC] hover:bg-[#243240] cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Perkecil"
              onClick={() => handleZoom(0.82)}
              className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#18222C]/88 border border-[#304252] text-[#F8FAFC] hover:bg-[#243240] cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Paskan kamera"
              onClick={() => fitCamera()}
              className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#18222C]/88 border border-[#304252] text-[#F8FAFC] hover:bg-[#243240] cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* Feedback Toast */}
          {toastMsg && (
            <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-[#18222C] border border-[#F59E0B] text-xs font-semibold text-[#FEF3C7] shadow-xl pointer-events-none whitespace-nowrap">
              {toastMsg}
            </div>
          )}

          {/* BOTTOM THUMB-FRIENDLY DOCK */}
          <footer className="fixed bottom-0 inset-x-0 z-20 pointer-events-none px-2 pb-2">
            <div className="max-w-3xl mx-auto bg-[#18222C]/95 border border-[#304252] rounded-2xl p-2 shadow-2xl pointer-events-auto">
              {simPhase === 'build' ? (
                <div className="flex flex-col gap-2">
                  {/* Material Inventory Strip */}
                  <div className="grid grid-cols-6 gap-1.5">
                    {MATERIAL_ORDER.map((id) => {
                      const spec = MATERIALS[id];
                      const maxStock = level.inventory[id];
                      const used = materialUsage[id];
                      const remaining = Math.max(0, maxStock - used);
                      const isSelected = tool === id;
                      const out = remaining === 0 || maxStock === 0;

                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            bridgeAudio.playClick();
                            setTool(id);
                          }}
                          className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl border min-h-[60px] transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#2A3B4C] border-[#F59E0B] text-[#F8FAFC]'
                              : out
                                ? 'bg-[#121922] border-[#222F3D] text-[#64748B] opacity-70'
                                : 'bg-[#1E2A36] border-[#2C3C4B] text-[#E2E8F0] hover:bg-[#263544]'
                          }`}
                        >
                          <MaterialIcon id={id} className="w-6 h-6 shrink-0" />
                          <span className="text-[10px] font-semibold leading-tight mt-0.5 truncate max-w-full">
                            {spec.shortName}
                          </span>
                          <span
                            className={`font-mono-tech text-[11px] font-bold leading-none mt-0.5 ${
                              remaining === 0 ? 'text-[#EF4444]' : 'text-[#F59E0B]'
                            }`}
                          >
                            {remaining}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Tool & Action Row */}
                  <div className="grid grid-cols-5 gap-1.5 items-center">
                    <button
                      type="button"
                      aria-label="Geser titik"
                      onClick={() => {
                        bridgeAudio.playClick();
                        setTool('move');
                      }}
                      className={`flex flex-col items-center justify-center h-12 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                        tool === 'move'
                          ? 'bg-[#2A3B4C] border-[#F59E0B] text-[#F59E0B]'
                          : 'bg-[#202D3A] border-[#2E3F50] text-[#CBD5E1] hover:bg-[#2A3A4A]'
                      }`}
                    >
                      <Move className="w-4 h-4 mb-0.5" />
                      Geser
                    </button>

                    <button
                      type="button"
                      aria-label="Hapus balok"
                      onClick={() => {
                        bridgeAudio.playClick();
                        setTool('erase');
                      }}
                      className={`flex flex-col items-center justify-center h-12 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                        tool === 'erase'
                          ? 'bg-[#451A1F] border-[#EF4444] text-[#FCA5A5]'
                          : 'bg-[#202D3A] border-[#2E3F50] text-[#CBD5E1] hover:bg-[#2A3A4A]'
                      }`}
                    >
                      <Trash2 className="w-4 h-4 mb-0.5" />
                      Hapus
                    </button>

                    <button
                      type="button"
                      aria-label="Batalkan langkah terakhir"
                      disabled={undoStack.length === 0}
                      onClick={handleUndo}
                      className="flex flex-col items-center justify-center h-12 rounded-xl border bg-[#202D3A] border-[#2E3F50] text-[#CBD5E1] hover:bg-[#2A3A4A] disabled:opacity-40 text-[10px] font-semibold cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Undo2 className="w-4 h-4 mb-0.5" />
                      Undo
                    </button>

                    <button
                      type="button"
                      aria-label="Reset konstruksi"
                      onClick={handleResetBuild}
                      className="flex flex-col items-center justify-center h-12 rounded-xl border bg-[#202D3A] border-[#2E3F50] text-[#CBD5E1] hover:bg-[#2A3A4A] text-[10px] font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4 mb-0.5" />
                      Reset
                    </button>

                    <button
                      type="button"
                      onClick={handleStartTest}
                      className="flex items-center justify-center gap-1 h-12 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] active:scale-95 text-[#111827] font-display font-extrabold text-xl tracking-wide shadow-[0_3px_0_#92400E] cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      TEST
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {/* Live Simulation Telemetry */}
                  <div className="flex items-center justify-between gap-3 px-1">
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-[#9FB3C8]">
                        Kerusakan{' '}
                        <strong
                          className={`font-mono-tech ${
                            simHud.damagePercent > 25 ? 'text-[#EF4444]' : 'text-[#10B981]'
                          }`}
                        >
                          {simHud.damagePercent}%
                        </strong>
                      </span>
                      <span className="text-[#9FB3C8]">
                        Beban{' '}
                        <strong className="font-mono-tech text-[#F8FAFC]">
                          {simHud.maxLoadKg} kg
                        </strong>
                      </span>
                    </div>
                    <div className="flex-1 max-w-[140px] h-2 rounded-full bg-[#0F172A] overflow-hidden">
                      <div
                        className="h-full bg-[#10B981] transition-all duration-150"
                        style={{ width: `${simHud.vehicleProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Test Control Buttons */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={handleRepairToBuild}
                      className="flex items-center justify-center gap-1.5 h-12 rounded-xl bg-[#243240] hover:bg-[#314254] border border-[#3B4C5D] text-[#F8FAFC] font-display font-bold text-lg cursor-pointer"
                    >
                      <Wrench className="w-4 h-4" />
                      BUILD
                    </button>
                    <button
                      type="button"
                      onClick={handleTogglePauseSim}
                      className="flex items-center justify-center gap-1.5 h-12 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-display font-extrabold text-lg cursor-pointer"
                    >
                      {simPhase === 'paused' ? (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          LANJUT
                        </>
                      ) : (
                        <>
                          <Pause className="w-4 h-4 fill-current" />
                          PAUSE
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleStartTest}
                      className="flex items-center justify-center gap-1.5 h-12 rounded-xl bg-[#243240] hover:bg-[#314254] border border-[#3B4C5D] text-[#F8FAFC] font-display font-bold text-lg cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      RESET
                    </button>
                  </div>
                </div>
              )}
            </div>
          </footer>
        </>
      )}

      {/* Pause Overlay Card */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Simulasi Dijeda"
            className="w-full max-w-xs rounded-2xl bg-[#18222C] border border-[#334454] p-5 text-center shadow-2xl"
          >
            <h2 className="font-display text-3xl font-extrabold text-[#F8FAFC] tracking-wide mb-4">
              DIJEDA
            </h2>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePauseSim}
                className="w-full py-3 min-h-[46px] rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#111827] font-display font-extrabold text-xl cursor-pointer"
              >
                LANJUTKAN
              </button>
              <button
                type="button"
                onClick={handleStartTest}
                className="w-full py-3 min-h-[44px] rounded-xl bg-[#243240] hover:bg-[#314254] text-[#F8FAFC] font-display font-bold text-lg cursor-pointer"
              >
                ULANGI UJI
              </button>
              <button
                type="button"
                onClick={handleRepairToBuild}
                className="w-full py-3 min-h-[44px] rounded-xl bg-[#243240] hover:bg-[#314254] text-[#F8FAFC] font-display font-bold text-lg cursor-pointer"
              >
                REPAIR / BUILD
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Level Select Modal */}
      {showLevelModal && (
        <LevelSelectModal
          currentLevelId={levelId}
          progress={progress}
          onSelect={(id) => {
            bridgeAudio.playClick();
            loadLevelById(id, true);
          }}
          onClose={() => setShowLevelModal(false)}
        />
      )}

      {/* Test Result Modal */}
      {screen === 'result' && result && (
        <ResultModal
          result={result}
          hasNextLevel={levelId < LEVELS.length}
          onNext={() => {
            bridgeAudio.playClick();
            loadLevelById(levelId + 1, true);
          }}
          onRetry={handleStartTest}
          onRepair={handleRepairToBuild}
          onOpenLevels={() => {
            bridgeAudio.playClick();
            setShowLevelModal(true);
          }}
        />
      )}
    </div>
  );
}
