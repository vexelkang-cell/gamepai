import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Maximize2, Minus, Plus } from 'lucide-react';
import {
  CircuitComponent,
  CircuitData,
  CircuitExample,
  ComponentType,
  DEFAULT_SETTINGS,
  LabMode,
  ProbeState,
  ScopeSettings,
  SimSettings,
  SimSnapshot,
  ToolMode,
  Wire,
} from './sim/types';
import { getCatalogEntry, getNextLabel, SWITCH_TYPES } from './sim/catalog';
import { DEFAULT_STARTUP_CIRCUIT } from './sim/examples';
import {
  getCircuitBounds,
  getComponentTerminalsWorld,
  hitTestWire,
  snapToGrid,
} from './sim/geometry';
import {
  createInitialSimState,
  PersistentSimState,
  resetSimState,
  stepCircuitSimulation,
} from './sim/solver';
import { loadAutosave, saveAutosave } from './sim/storage';
import { renderWorkspace } from './render/canvasRenderer';
import { TopBar } from './components/TopBar';
import { BottomBar } from './components/BottomBar';
import { ComponentDrawer } from './components/ComponentDrawer';
import { PropertyPanel } from './components/PropertyPanel';
import { OscilloscopeModal } from './components/OscilloscopeModal';
import { AnalysisPanel } from './components/AnalysisPanel';
import { ExamplesModal } from './components/ExamplesModal';
import { LearningModal } from './components/LearningModal';
import { StorageModal } from './components/StorageModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ValidationBar } from './components/ValidationBar';

interface HistoryEntry {
  components: CircuitComponent[];
  wires: Wire[];
}

function cloneCircuit<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function createEmptySnapshot(): SimSnapshot {
  return {
    time: 0,
    running: true,
    nodeVoltages: { [-1]: 0 },
    termToNode: {},
    components: {},
    wires: {},
    issues: [],
    totalPower: 0,
    totalCurrent: 0,
    totalEnergy: 0,
    hasAC: false,
    dominantFrequency: 0,
    powerFactor: 1,
    history: [],
    lastStepOk: true,
  };
}

export default function App() {
  const initialData = useMemo<CircuitData>(() => {
    const saved = loadAutosave();
    if (saved && saved.components.length > 0) return saved;
    return cloneCircuit(DEFAULT_STARTUP_CIRCUIT);
  }, []);

  const [circuitId, setCircuitId] = useState(initialData.id);
  const [circuitName, setCircuitName] = useState(initialData.name);
  const [components, setComponents] = useState<CircuitComponent[]>(initialData.components);
  const [wires, setWires] = useState<Wire[]>(initialData.wires);
  const [settings, setSettings] = useState<SimSettings>({
    ...DEFAULT_SETTINGS,
    ...(initialData.settings ?? {}),
  });

  // Undo / Redo history
  const [history, setHistory] = useState<HistoryEntry[]>([
    { components: cloneCircuit(initialData.components), wires: cloneCircuit(initialData.wires) },
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);

  // Simulation runtime controls
  const [running, setRunning] = useState(true);
  const [snapshot, setSnapshot] = useState<SimSnapshot>(createEmptySnapshot);

  // Tool & selection states
  const [activeTool, setActiveTool] = useState<ToolMode>('select');
  const [selectedCompIds, setSelectedCompIds] = useState<Set<string>>(new Set());
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [probeA, setProbeA] = useState<ProbeState>({ compId: null, termId: null });
  const [probeB, setProbeB] = useState<ProbeState>({ compId: null, termId: null });
  const [scope, setScope] = useState<ScopeSettings>({
    timeScaleMs: 20,
    voltScaleA: 5,
    voltScaleB: 5,
    couplingA: 'DC',
    couplingB: 'DC',
    triggerLevel: 0,
    paused: false,
    showChA: true,
    showChB: true,
  });

  // Overlays / modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [learningOpen, setLearningOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState<'save' | 'load' | null>(null);
  const [labMode, setLabMode] = useState<LabMode>('free');

  // Refs for high-FPS Canvas loop without React re-render overhead
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const simStateRef = useRef<PersistentSimState>(createInitialSimState());
  const latestSnapRef = useRef<SimSnapshot>(createEmptySnapshot());
  const componentsRef = useRef(components);
  const wiresRef = useRef(wires);
  const settingsRef = useRef(settings);
  const runningRef = useRef(running);
  const selectedCompsRef = useRef(selectedCompIds);
  const selectedWireRef = useRef(selectedWireId);
  const probeARef = useRef(probeA);
  const probeBRef = useRef(probeB);
  const activeToolRef = useRef(activeTool);

  const viewRef = useRef({ panX: 0, panY: 0, zoom: 1, width: 800, height: 600, dpr: 1 });
  const animTimeRef = useRef(0);
  const hoverTermRef = useRef<{ compId: string; termId: string; wx: number; wy: number } | null>(null);
  const dragWireRef = useRef<{
    fromCompId: string;
    fromTermId: string;
    fromX: number;
    fromY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragActionRef = useRef<
    | null
    | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | { kind: 'comp'; compId: string; offsetX: number; offsetY: number; startX: number; startY: number; moved: boolean }
    | { kind: 'pinch'; startDist: number; startZoom: number; midX: number; midY: number; origPanX: number; origPanY: number }
  >(null);

  // Sync refs
  useEffect(() => { componentsRef.current = components; }, [components]);
  useEffect(() => { wiresRef.current = wires; }, [wires]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { selectedCompsRef.current = selectedCompIds; }, [selectedCompIds]);
  useEffect(() => { selectedWireRef.current = selectedWireId; }, [selectedWireId]);
  useEffect(() => { probeARef.current = probeA; }, [probeA]);
  useEffect(() => { probeBRef.current = probeB; }, [probeB]);
  useEffect(() => { activeToolRef.current = activeTool; }, [activeTool]);

  // Autosave gently
  useEffect(() => {
    const t = setTimeout(() => {
      saveAutosave({ id: circuitId, name: circuitName, components, wires, settings, updatedAt: Date.now() });
    }, 600);
    return () => clearTimeout(t);
  }, [circuitId, circuitName, components, wires, settings]);

  const pushHistory = useCallback((nextComps: CircuitComponent[], nextWires: Wire[]) => {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      sliced.push({ components: cloneCircuit(nextComps), wires: cloneCircuit(nextWires) });
      if (sliced.length > 40) sliced.shift();
      return sliced;
    });
    setHistoryIdx((idx) => Math.min(39, idx + 1));
  }, [historyIdx]);

  const fitCircuitToView = useCallback((comps: CircuitComponent[]) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const w = Math.max(300, rect.width);
    const h = Math.max(240, rect.height);
    const b = getCircuitBounds(comps);
    const bw = Math.max(240, b.maxX - b.minX);
    const bh = Math.max(200, b.maxY - b.minY);
    const zoom = Math.max(0.5, Math.min(1.45, Math.min((w - 80) / bw, (h - 100) / bh)));
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    viewRef.current.zoom = zoom;
    viewRef.current.panX = w / 2 - cx * zoom;
    viewRef.current.panY = h / 2 - cy * zoom;
  }, []);

  // ResizeObserver & initial fit
  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    const resize = () => {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      viewRef.current.width = rect.width;
      viewRef.current.height = rect.height;
      viewRef.current.dpr = dpr;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };
    resize();
    fitCircuitToView(initialData.components);
    const ro = new ResizeObserver(() => {
      const prevW = viewRef.current.width;
      const prevH = viewRef.current.height;
      resize();
      if (Math.abs(viewRef.current.width - prevW) > 120 || Math.abs(viewRef.current.height - prevH) > 120) {
        fitCircuitToView(componentsRef.current);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitCircuitToView, initialData.components]);

  // Main 60fps Canvas render + controlled MNA simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastFrame = performance.now();
    let lastUiSync = 0;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
      lastFrame = now;

      const simDt = rawDt * settingsRef.current.simSpeed;
      if (runningRef.current) {
        animTimeRef.current += simDt;
      }

      // Run MNA circuit solver
      const snap = stepCircuitSimulation(
        componentsRef.current,
        wiresRef.current,
        simStateRef.current,
        {
          dt: simDt,
          advanceTime: runningRef.current,
          probeA: probeARef.current,
          probeB: probeBRef.current,
        }
      );
      latestSnapRef.current = snap;

      // Throttle React state sync (~10 Hz) so 60 FPS canvas stays crisp
      if (now - lastUiSync > 100) {
        lastUiSync = now;
        if (!scope.paused) {
          setSnapshot(snap);
        }
      }

      // Draw drafting workspace
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderWorkspace(
          ctx,
          viewRef.current,
          componentsRef.current,
          wiresRef.current,
          snap,
          settingsRef.current,
          {
            selectedCompIds: selectedCompsRef.current,
            selectedWireId: selectedWireRef.current,
            hoverTerm: hoverTermRef.current,
            dragWire: dragWireRef.current,
            probeA: probeARef.current,
            probeB: probeBRef.current,
            animTime: animTimeRef.current,
            wireModeActive: activeToolRef.current === 'wire',
          }
        );
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [scope.paused]);

  // Helper: convert client coordinates to world coordinates
  const toWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0, sx: 0, sy: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      sx,
      sy,
      x: (sx - viewRef.current.panX) / viewRef.current.zoom,
      y: (sy - viewRef.current.panY) / viewRef.current.zoom,
    };
  };

  const findNearestTerminal = (wx: number, wy: number, radius = 18) => {
    let best: { compId: string; termId: string; wx: number; wy: number; dist: number } | null = null;
    for (const c of componentsRef.current) {
      for (const t of getComponentTerminalsWorld(c)) {
        const d = Math.hypot(t.wx - wx, t.wy - wy);
        if (d <= radius && (!best || d < best.dist)) {
          best = { compId: c.id, termId: t.id, wx: t.wx, wy: t.wy, dist: d };
        }
      }
    }
    return best;
  };

  const findComponentAt = (wx: number, wy: number): CircuitComponent | null => {
    for (let i = componentsRef.current.length - 1; i >= 0; i--) {
      const c = componentsRef.current[i];
      const e = getCatalogEntry(c.type);
      const hw = (c.rotation % 180 === 0 ? e.width : e.height) / 2 + 8;
      const hh = (c.rotation % 180 === 0 ? e.height : e.width) / 2 + 8;
      if (Math.abs(wx - c.x) <= hw && Math.abs(wy - c.y) <= hh) {
        return c;
      }
    }
    return null;
  };

  // Pointer & Multitouch Handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const pt = toWorld(e.clientX, e.clientY);
    pointersRef.current.set(e.pointerId, { x: pt.sx, y: pt.sy });

    // Pinch zoom with 2 fingers
    if (pointersRef.current.size === 2) {
      const vals = Array.from(pointersRef.current.values());
      const dist = Math.hypot(vals[1].x - vals[0].x, vals[1].y - vals[0].y);
      dragActionRef.current = {
        kind: 'pinch',
        startDist: Math.max(10, dist),
        startZoom: viewRef.current.zoom,
        midX: (vals[0].x + vals[1].x) / 2,
        midY: (vals[0].y + vals[1].y) / 2,
        origPanX: viewRef.current.panX,
        origPanY: viewRef.current.panY,
      };
      dragWireRef.current = null;
      return;
    }

    const nearTerm = findNearestTerminal(pt.x, pt.y, activeTool === 'wire' ? 24 : 16);

    // Probe assignment modes
    if (activeTool === 'probe_a' || activeTool === 'probe_b') {
      if (nearTerm) {
        if (activeTool === 'probe_a') setProbeA({ compId: nearTerm.compId, termId: nearTerm.termId });
        else setProbeB({ compId: nearTerm.compId, termId: nearTerm.termId });
        setActiveTool('select');
      }
      return;
    }

    // Start dragging a wire from terminal (always works when clicking terminal!)
    if (nearTerm && (activeTool === 'wire' || nearTerm.dist < 15)) {
      dragWireRef.current = {
        fromCompId: nearTerm.compId,
        fromTermId: nearTerm.termId,
        fromX: nearTerm.wx,
        fromY: nearTerm.wy,
        currX: pt.x,
        currY: pt.y,
      };
      setSelectedCompIds(new Set());
      setSelectedWireId(null);
      return;
    }

    // Component hit test
    const hitComp = findComponentAt(pt.x, pt.y);
    if (hitComp && activeTool !== 'wire') {
      setSelectedCompIds(new Set([hitComp.id]));
      setSelectedWireId(null);
      dragActionRef.current = {
        kind: 'comp',
        compId: hitComp.id,
        offsetX: pt.x - hitComp.x,
        offsetY: pt.y - hitComp.y,
        startX: pt.x,
        startY: pt.y,
        moved: false,
      };
      return;
    }

    // Wire hit test
    const compMap = new Map(componentsRef.current.map((c) => [c.id, c]));
    const hitWire = wiresRef.current.find((w) => hitTestWire({ x: pt.x, y: pt.y }, w, compMap, 12));
    if (hitWire) {
      setSelectedWireId(hitWire.id);
      setSelectedCompIds(new Set());
      return;
    }

    // Empty workspace -> pan
    setSelectedCompIds(new Set());
    setSelectedWireId(null);
    dragActionRef.current = {
      kind: 'pan',
      startX: pt.sx,
      startY: pt.sy,
      origPanX: viewRef.current.panX,
      origPanY: viewRef.current.panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toWorld(e.clientX, e.clientY);
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: pt.sx, y: pt.sy });
    }

    // Always update hover terminal for snap feedback
    hoverTermRef.current = findNearestTerminal(pt.x, pt.y, activeTool === 'wire' ? 26 : 18);

    // Handle active pinch zoom
    if (dragActionRef.current?.kind === 'pinch' && pointersRef.current.size >= 2) {
      const vals = Array.from(pointersRef.current.values());
      const dist = Math.hypot(vals[1].x - vals[0].x, vals[1].y - vals[0].y);
      const act = dragActionRef.current;
      const nextZoom = Math.max(0.35, Math.min(2.5, act.startZoom * (dist / act.startDist)));
      const scale = nextZoom / act.startZoom;
      viewRef.current.zoom = nextZoom;
      viewRef.current.panX = act.midX - (act.midX - act.origPanX) * scale;
      viewRef.current.panY = act.midY - (act.midY - act.origPanY) * scale;
      return;
    }

    // Handle dragging wire preview
    if (dragWireRef.current) {
      dragWireRef.current.currX = pt.x;
      dragWireRef.current.currY = pt.y;
      return;
    }

    // Handle dragging component
    if (dragActionRef.current?.kind === 'comp') {
      const act = dragActionRef.current;
      if (Math.hypot(pt.x - act.startX, pt.y - act.startY) > 4) {
        act.moved = true;
      }
      if (act.moved) {
        let nx = pt.x - act.offsetX;
        let ny = pt.y - act.offsetY;
        if (settingsRef.current.snapToGrid) {
          nx = snapToGrid(nx, settingsRef.current.gridSize);
          ny = snapToGrid(ny, settingsRef.current.gridSize);
        }
        setComponents((prev) =>
          prev.map((c) => (c.id === act.compId ? { ...c, x: nx, y: ny } : c))
        );
      }
      return;
    }

    // Handle pan
    if (dragActionRef.current?.kind === 'pan') {
      const act = dragActionRef.current;
      viewRef.current.panX = act.origPanX + (pt.sx - act.startX);
      viewRef.current.panY = act.origPanY + (pt.sy - act.startY);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);

    // Finish wire connection
    if (dragWireRef.current) {
      const dw = dragWireRef.current;
      const target = hoverTermRef.current;
      if (
        target &&
        !(target.compId === dw.fromCompId && target.termId === dw.fromTermId)
      ) {
        const exists = wiresRef.current.some(
          (w) =>
            (w.fromCompId === dw.fromCompId && w.fromTermId === dw.fromTermId && w.toCompId === target.compId && w.toTermId === target.termId) ||
            (w.fromCompId === target.compId && w.fromTermId === target.termId && w.toCompId === dw.fromCompId && w.toTermId === dw.fromTermId)
        );
        if (!exists) {
          const isPE = settingsRef.current.wireColor === '#16a34a';
          const newWire: Wire = {
            id: `w_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            fromCompId: dw.fromCompId,
            fromTermId: dw.fromTermId,
            toCompId: target.compId,
            toTermId: target.termId,
            color: settingsRef.current.wireColor,
            style: settingsRef.current.wireStyle,
            isPE,
          };
          const nextWires = [...wiresRef.current, newWire];
          setWires(nextWires);
          pushHistory(componentsRef.current, nextWires);
        }
      }
      dragWireRef.current = null;
      return;
    }

    // Handle click-to-toggle switches & logic inputs!
    if (dragActionRef.current?.kind === 'comp') {
      const act = dragActionRef.current;
      if (!act.moved) {
        const target = componentsRef.current.find((c) => c.id === act.compId);
        if (target) {
          if (SWITCH_TYPES.has(target.type) || target.type === 'dpst' || target.type === 'mcb' || target.type === 'rcd') {
            handleUpdateParam(target.id, { closed: !(target.params.closed ?? false), tripped: false });
          } else if (target.type === 'spdt' || target.type === 'dpdt') {
            handleUpdateParam(target.id, { position: (target.params.position ?? 0) === 0 ? 1 : 0 });
          } else if (target.type === 'logic_source') {
            handleUpdateParam(target.id, { logicState: (target.params.logicState ?? 0) === 1 ? 0 : 1 });
          }
        }
      } else {
        pushHistory(componentsRef.current, wiresRef.current);
      }
    }

    dragActionRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = toWorld(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(0.35, Math.min(2.6, viewRef.current.zoom * factor));
    viewRef.current.panX = pt.sx - pt.x * nextZoom;
    viewRef.current.panY = pt.sy - pt.y * nextZoom;
    viewRef.current.zoom = nextZoom;
  };

  // Actions
  const handleAddComponent = useCallback((type: ComponentType) => {
    const entry = getCatalogEntry(type);
    const cx = (viewRef.current.width / 2 - viewRef.current.panX) / viewRef.current.zoom;
    const cy = (viewRef.current.height / 2 - viewRef.current.panY) / viewRef.current.zoom;
    const jitter = ((componentsRef.current.length % 5) - 2) * 20;
    const newComp: CircuitComponent = {
      id: `c_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      type,
      label: getNextLabel(type, componentsRef.current),
      x: snapToGrid(cx + jitter, settingsRef.current.gridSize),
      y: snapToGrid(cy + jitter, settingsRef.current.gridSize),
      rotation: 0,
      params: cloneCircuit(entry.defaultParams),
    };
    const next = [...componentsRef.current, newComp];
    setComponents(next);
    setSelectedCompIds(new Set([newComp.id]));
    setSelectedWireId(null);
    setActiveTool('select');
    pushHistory(next, wiresRef.current);
    // On narrow mobile screens close drawer immediately so user sees the placed part
    if (window.innerWidth < 768) setDrawerOpen(false);
  }, [pushHistory]);

  const handleUpdateParam = useCallback((id: string, patch: Partial<CircuitComponent['params']>) => {
    if (patch.blown === false) delete simStateRef.current.blown[id];
    if (patch.tripped === false) delete simStateRef.current.tripped[id];
    setComponents((prev) =>
      prev.map((c) => (c.id === id ? { ...c, params: { ...c.params, ...patch } } : c))
    );
  }, []);

  const handleRotate = useCallback((id: string) => {
    setComponents((prev) => {
      const next = prev.map((c) =>
        c.id === id ? { ...c, rotation: (c.rotation + 90) % 360 } : c
      );
      pushHistory(next, wiresRef.current);
      return next;
    });
  }, [pushHistory]);

  const handleDuplicate = useCallback((id: string) => {
    const src = componentsRef.current.find((c) => c.id === id);
    if (!src) return;
    const copy: CircuitComponent = {
      ...cloneCircuit(src),
      id: `c_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      label: getNextLabel(src.type, componentsRef.current),
      x: src.x + 40,
      y: src.y + 40,
    };
    const next = [...componentsRef.current, copy];
    setComponents(next);
    setSelectedCompIds(new Set([copy.id]));
    pushHistory(next, wiresRef.current);
  }, [pushHistory]);

  const handleDeleteComp = useCallback((id: string) => {
    const nextComps = componentsRef.current.filter((c) => c.id !== id);
    const nextWires = wiresRef.current.filter((w) => w.fromCompId !== id && w.toCompId !== id);
    setComponents(nextComps);
    setWires(nextWires);
    setSelectedCompIds(new Set());
    pushHistory(nextComps, nextWires);
  }, [pushHistory]);

  const handleUpdateWire = useCallback((id: string, patch: Partial<Wire>) => {
    setWires((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  }, []);

  const handleDeleteWire = useCallback((id: string) => {
    const nextWires = wiresRef.current.filter((w) => w.id !== id);
    setWires(nextWires);
    setSelectedWireId(null);
    pushHistory(componentsRef.current, nextWires);
  }, [pushHistory]);

  const handleUndo = useCallback(() => {
    if (historyIdx <= 0) return;
    const entry = history[historyIdx - 1];
    setComponents(cloneCircuit(entry.components));
    setWires(cloneCircuit(entry.wires));
    setHistoryIdx((i) => i - 1);
  }, [history, historyIdx]);

  const handleRedo = useCallback(() => {
    if (historyIdx >= history.length - 1) return;
    const entry = history[historyIdx + 1];
    setComponents(cloneCircuit(entry.components));
    setWires(cloneCircuit(entry.wires));
    setHistoryIdx((i) => i + 1);
  }, [history, historyIdx]);

  const handleResetSim = useCallback(() => {
    resetSimState(simStateRef.current);
    setComponents((prev) =>
      prev.map((c) => ({
        ...c,
        params: { ...c.params, blown: false, tripped: false },
      }))
    );
    setSnapshot(createEmptySnapshot());
  }, []);

  const handleLoadCircuitData = useCallback((data: CircuitData, autoRun = true) => {
    resetSimState(simStateRef.current);
    const comps = cloneCircuit(data.components);
    const ws = cloneCircuit(data.wires);
    setCircuitId(data.id);
    setCircuitName(data.name);
    setComponents(comps);
    setWires(ws);
    if (data.settings) setSettings((s) => ({ ...s, ...data.settings }));
    setSelectedCompIds(new Set());
    setSelectedWireId(null);
    setProbeA({ compId: null, termId: null });
    setProbeB({ compId: null, termId: null });
    setHistory([{ components: cloneCircuit(comps), wires: cloneCircuit(ws) }]);
    setHistoryIdx(0);
    setRunning(autoRun);
    requestAnimationFrame(() => fitCircuitToView(comps));
  }, [fitCircuitToView]);

  const handleOpenExample = useCallback((ex: CircuitExample, autoRun: boolean) => {
    handleLoadCircuitData(ex.circuit, autoRun);
  }, [handleLoadCircuitData]);

  const handleExportPNG = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${circuitName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'vexel_circuit'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }, [circuitName]);

  const handleFocusComponent = useCallback((compId?: string) => {
    if (!compId) return;
    const c = componentsRef.current.find((x) => x.id === compId);
    if (!c) return;
    setSelectedCompIds(new Set([c.id]));
    setSelectedWireId(null);
    viewRef.current.panX = viewRef.current.width / 2 - c.x * viewRef.current.zoom;
    viewRef.current.panY = viewRef.current.height / 2 - c.y * viewRef.current.zoom;
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const selId = Array.from(selectedCompsRef.current)[0];
        if (selId) handleDeleteComp(selId);
        else if (selectedWireRef.current) handleDeleteWire(selectedWireRef.current);
      } else if (e.key === 'r' || e.key === 'R') {
        const selId = Array.from(selectedCompsRef.current)[0];
        if (selId) handleRotate(selId);
      } else if (e.key === ' ') {
        e.preventDefault();
        setRunning((r) => !r);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        setActiveTool('select');
        dragWireRef.current = null;
        setDrawerOpen(false);
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDeleteComp, handleDeleteWire, handleRotate, handleUndo, handleRedo]);

  const selectedComp = useMemo(() => {
    const id = Array.from(selectedCompIds)[0];
    return id ? components.find((c) => c.id === id) ?? null : null;
  }, [selectedCompIds, components]);

  const selectedWire = useMemo(
    () => (selectedWireId ? wires.find((w) => w.id === selectedWireId) ?? null : null),
    [selectedWireId, wires]
  );

  const zoomStep = (dir: 1 | -1) => {
    const factor = dir === 1 ? 1.2 : 1 / 1.2;
    const cx = viewRef.current.width / 2;
    const cy = viewRef.current.height / 2;
    const wx = (cx - viewRef.current.panX) / viewRef.current.zoom;
    const wy = (cy - viewRef.current.panY) / viewRef.current.zoom;
    const nz = Math.max(0.35, Math.min(2.6, viewRef.current.zoom * factor));
    viewRef.current.zoom = nz;
    viewRef.current.panX = cx - wx * nz;
    viewRef.current.panY = cy - wy * nz;
  };

  return (
    <div
      className="w-screen h-screen flex flex-col overflow-hidden bg-slate-950"
      data-state={running ? 'running' : 'paused'}
      data-components={components.length}
      data-wires={wires.length}
      data-view={settings.viewMode}
    >
      <TopBar
        circuitName={circuitName}
        running={running}
        canUndo={historyIdx > 0}
        canRedo={historyIdx < history.length - 1}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSave={() => setStorageOpen('save')}
        onLoad={() => setStorageOpen('load')}
        onReset={handleResetSim}
        onToggleRun={() => setRunning((r) => !r)}
        onOpenExamples={() => setExamplesOpen(true)}
      />

      {/* Main Drafting Workspace (maximizes viewport area) */}
      <main
        ref={containerRef}
        className="relative flex-1 min-h-0 w-full overflow-hidden bg-slate-50"
      >
        <canvas
          ref={canvasRef}
          data-testid="circuit-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`w-full h-full block ${
            activeTool === 'wire' || activeTool === 'probe_a' || activeTool === 'probe_b'
              ? 'cursor-crosshair'
              : 'cursor-grab active:cursor-grabbing'
          }`}
        />

        {/* Subtle compact floating Zoom & View controls (top-right corner) */}
        <div className="fixed top-[52px] right-2.5 z-20 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => zoomStep(1)}
            title="Perbesar (Zoom In)"
            aria-label="Zoom In"
            className="w-8 h-8 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-100 flex items-center justify-center shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => zoomStep(-1)}
            title="Perkecil (Zoom Out)"
            aria-label="Zoom Out"
            className="w-8 h-8 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-100 flex items-center justify-center shadow-md cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => fitCircuitToView(componentsRef.current)}
            title="Reset Tampilan (Fit to View)"
            aria-label="Reset Tampilan"
            className="w-8 h-8 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-100 flex items-center justify-center shadow-md cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setSettings((s) => ({
                ...s,
                viewMode: s.viewMode === 'schematic' ? 'component' : 'schematic',
              }))
            }
            title={
              settings.viewMode === 'schematic'
                ? 'Ganti ke Component View'
                : 'Ganti ke Schematic View (IEC)'
            }
            aria-label="Ganti Tampilan Simbol"
            className={`w-8 h-8 rounded-lg border flex items-center justify-center shadow-md cursor-pointer transition-colors ${
              settings.viewMode === 'component'
                ? 'bg-sky-600 border-sky-400 text-white'
                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/80 text-slate-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Active tool contextual hint */}
        {(activeTool === 'wire' || activeTool === 'probe_a' || activeTool === 'probe_b') && (
          <div className="fixed bottom-[62px] left-1/2 -translate-x-1/2 z-25 bg-slate-900/92 text-slate-100 text-[11px] font-medium px-3 py-1.5 rounded-full border border-sky-500/50 shadow-lg whitespace-nowrap">
            {activeTool === 'wire'
              ? 'Tarik dari satu titik terminal ke terminal lain'
              : activeTool === 'probe_a'
                ? 'Ketuk terminal untuk memasang Probe Ch A'
                : 'Ketuk terminal untuk memasang Probe Ch B'}
          </div>
        )}

        {/* Validation alert bar */}
        <ValidationBar issues={snapshot.issues} onFocusComponent={handleFocusComponent} />

        {/* Drawers & Panels */}
        <ComponentDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onSelectComponent={handleAddComponent}
        />

        <PropertyPanel
          component={selectedComp}
          wire={selectedWire}
          runtime={selectedComp ? snapshot.components[selectedComp.id] : undefined}
          onUpdateParam={handleUpdateParam}
          onRotate={handleRotate}
          onDuplicate={handleDuplicate}
          onDeleteComp={handleDeleteComp}
          onUpdateWire={handleUpdateWire}
          onDeleteWire={handleDeleteWire}
          onClose={() => {
            setSelectedCompIds(new Set());
            setSelectedWireId(null);
          }}
        />

        <OscilloscopeModal
          open={scopeOpen}
          snapshot={snapshot}
          scope={scope}
          activeTool={activeTool}
          probeA={probeA}
          probeB={probeB}
          onChangeScope={(patch) => setScope((s) => ({ ...s, ...patch }))}
          onSetTool={setActiveTool}
          onClose={() => setScopeOpen(false)}
        />

        <AnalysisPanel
          open={analysisOpen}
          snapshot={snapshot}
          onClose={() => setAnalysisOpen(false)}
        />

        <SettingsDrawer
          open={moreOpen}
          settings={settings}
          onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
          onOpenExamples={() => setExamplesOpen(true)}
          onOpenLearning={() => setLearningOpen(true)}
          onOpenScope={() => setScopeOpen(true)}
          onOpenAnalysis={() => setAnalysisOpen(true)}
          onExportPNG={handleExportPNG}
          onClose={() => setMoreOpen(false)}
        />
      </main>

      <BottomBar
        activeTool={activeTool}
        drawerOpen={drawerOpen}
        running={running}
        measureOpen={scopeOpen || analysisOpen}
        moreOpen={moreOpen}
        onToggleComponents={() => {
          setDrawerOpen((o) => !o);
          setMoreOpen(false);
          setScopeOpen(false);
          setAnalysisOpen(false);
        }}
        onToggleWire={() => {
          setActiveTool((t) => (t === 'wire' ? 'select' : 'wire'));
          setDrawerOpen(false);
          setMoreOpen(false);
        }}
        onToggleMeasure={() => {
          setScopeOpen((o) => !o);
          setDrawerOpen(false);
          setMoreOpen(false);
          setAnalysisOpen(false);
        }}
        onToggleRun={() => setRunning((r) => !r)}
        onToggleMore={() => {
          setMoreOpen((o) => !o);
          setDrawerOpen(false);
          setScopeOpen(false);
          setAnalysisOpen(false);
        }}
      />

      {/* Modals */}
      <ExamplesModal
        open={examplesOpen}
        onClose={() => setExamplesOpen(false)}
        onOpenExample={handleOpenExample}
        onResetCurrent={handleResetSim}
      />

      <LearningModal
        open={learningOpen}
        activeMode={labMode}
        onSelectMode={setLabMode}
        onOpenExample={handleOpenExample}
        onClose={() => setLearningOpen(false)}
      />

      <StorageModal
        open={storageOpen !== null}
        mode={storageOpen ?? 'save'}
        currentCircuit={{ id: circuitId, name: circuitName, components, wires, settings }}
        onLoadCircuit={(data) => handleLoadCircuitData(data, true)}
        onRenameCurrent={setCircuitName}
        onExportPNG={handleExportPNG}
        onClose={() => setStorageOpen(null)}
      />
    </div>
  );
}
