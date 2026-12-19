import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BookOpen,
  Compass,
  FolderOpen,
  Grid3X3,
  Info,
  Maximize2,
  PanelLeft,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnalysisMenu } from './components/AnalysisMenu';
import { CatalogPanel } from './components/CatalogPanel';
import { ExperimentsModal } from './components/ExperimentsModal';
import { PropertyInspector } from './components/PropertyInspector';
import { SavedExperimentsModal } from './components/SavedExperimentsModal';
import { createDefaultItem, nextItemId } from './optics/catalog';
import {
  hitTestHandle,
  hitTestItem,
  hitTestProtractor,
  screenToWorld,
  type HandleKind,
} from './optics/interaction';
import { buildExperimentPresets, buildShowcaseScene } from './optics/presets';
import { traceScene } from './optics/rayTracer';
import { renderLabCanvas } from './optics/renderer';
import {
  autosaveWorkspace,
  cloneItems,
  deleteSavedExperiment,
  loadSavedExperiments,
  saveNewExperiment,
} from './optics/storage';
import type {
  AnalysisFlags,
  CameraState,
  ExperimentPreset,
  ExtraOpticalItem,
  LensItem,
  MirrorItem,
  OpticalItem,
  OpticalKind,
  ProtractorState,
  SavedExperiment,
  Vec2,
} from './optics/types';
import { clamp, dist, worldToLocal } from './optics/vec2';

type AppMode = 'title' | 'playing';

type DragState =
  | { kind: 'pan'; startX: number; startY: number; camX: number; camY: number }
  | { kind: 'marquee'; startX: number; startY: number; currX: number; currY: number }
  | {
      kind: 'move-items';
      startWorld: Vec2;
      origins: Map<string, Vec2>;
      snapshot: OpticalItem[];
    }
  | {
      kind: 'handle';
      itemId: string;
      handle: HandleKind;
      snapshot: OpticalItem[];
      startAngle: number;
      startScale: number;
      startDist: number;
      startLength: number;
    }
  | { kind: 'protractor-move'; offsetX: number; offsetY: number }
  | { kind: 'protractor-rotate' };

const DEFAULT_ANALYSIS: AnalysisFlags = {
  showNormals: true,
  showAngles: true,
  showFocalPoints: true,
  showPrincipalAxis: true,
  showDistances: false,
  showProtractor: false,
  showGrid: true,
  showPulses: true,
};

const MAX_HISTORY = 40;

export default function App() {
  const presets = useMemo(() => buildExperimentPresets(), []);
  const initialPreset = presets.find((p) => p.id === 'prism-rainbow') ?? presets[0];

  const [mode, setMode] = useState<AppMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });

  const [items, setItems] = useState<OpticalItem[]>(() =>
    cloneItems(initialPreset.items)
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activePreset, setActivePreset] = useState<ExperimentPreset | null>(
    initialPreset
  );
  const [showPresetInfo, setShowPresetInfo] = useState(false);

  const [historyPast, setHistoryPast] = useState<OpticalItem[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<OpticalItem[][]>([]);

  const [analysis, setAnalysis] = useState<AnalysisFlags>(() => ({
    ...DEFAULT_ANALYSIS,
    ...(initialPreset.recommendedAnalysis ?? {}),
  }));
  const [protractor, setProtractor] = useState<ProtractorState>({
    x: 0,
    y: 0,
    angle: 0,
    radius: 132,
  });

  const [camera, setCamera] = useState<CameraState>({ x: 10, y: 20, zoom: 1 });
  const [isPlaying, setIsPlaying] = useState(true);

  const [desktopCatalogOpen, setDesktopCatalogOpen] = useState(true);
  const [mobileCatalogOpen, setMobileCatalogOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [experimentsOpen, setExperimentsOpen] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [savedList, setSavedList] = useState<SavedExperiment[]>(() =>
    loadSavedExperiments()
  );

  // Toast feedback (non-blocking)
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Canvas & simulation refs for zero-lag 60fps loop
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const timeRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const sizeRef = useRef({ width: 1200, height: 700, dpr: 1 });
  const dragRef = useRef<DragState | null>(null);
  const pointersRef = useRef<Map<number, Vec2>>(new Map());
  const pinchRef = useRef<{ dist: number; mid: Vec2; zoom: number; camX: number; camY: number } | null>(null);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  // Compute trace result whenever items change
  const activeItems = useMemo(
    () => (mode === 'title' ? buildShowcaseScene() : items),
    [mode, items]
  );
  const trace = useMemo(() => traceScene(activeItems), [activeItems]);

  // Keep refs synced for rAF loop
  const stateRef = useRef({
    mode,
    items: activeItems,
    trace,
    camera,
    selectedIds,
    analysis,
    protractor,
    isPlaying,
  });
  useEffect(() => {
    stateRef.current = {
      mode,
      items: activeItems,
      trace,
      camera,
      selectedIds,
      analysis,
      protractor,
      isPlaying,
    };
  }, [mode, activeItems, trace, camera, selectedIds, analysis, protractor, isPlaying]);

  // Sync body dataset.state
  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  // Gentle autosave in playing mode
  useEffect(() => {
    if (mode !== 'playing') return;
    const t = window.setTimeout(() => autosaveWorkspace(items), 450);
    return () => window.clearTimeout(t);
  }, [items, mode]);

  // History helper
  const pushHistory = useCallback((snapshot: OpticalItem[]) => {
    setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneItems(snapshot)]);
    setHistoryFuture([]);
  }, []);

  const commitItems = useCallback(
    (next: OpticalItem[], snapshotBefore?: OpticalItem[]) => {
      if (snapshotBefore) pushHistory(snapshotBefore);
      setItems(next);
    },
    [pushHistory]
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setHistoryFuture((f) => [cloneItems(items), ...f.slice(0, MAX_HISTORY - 1)]);
      setItems(previous);
      setSelectedIds(new Set());
      return prev.slice(0, -1);
    });
  }, [items]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistoryPast((p) => [...p.slice(-(MAX_HISTORY - 1)), cloneItems(items)]);
      setItems(next);
      setSelectedIds(new Set());
      return prev.slice(1);
    });
  }, [items]);

  const fitToScreen = useCallback(
    (targetItems?: OpticalItem[]) => {
      const list = targetItems ?? items;
      const { width, height } = sizeRef.current;
      if (list.length === 0) {
        setCamera({ x: 0, y: 0, zoom: width < 640 ? 0.72 : 1 });
        return;
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const it of list) {
        const pad = 115;
        minX = Math.min(minX, it.x - pad);
        maxX = Math.max(maxX, it.x + pad);
        minY = Math.min(minY, it.y - pad);
        maxY = Math.max(maxY, it.y + pad);
      }
      const bw = Math.max(300, maxX - minX);
      const bh = Math.max(240, maxY - minY);
      const zoom = clamp(
        Math.min((width * 0.86) / bw, (height * 0.78) / bh),
        0.35,
        1.45
      );
      setCamera({
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
        zoom,
      });
    },
    [items]
  );

  // ResizeObserver for crisp DPR Canvas
  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(100, Math.floor(rect.width));
      const h = Math.max(100, Math.floor(rect.height));
      const prevW = sizeRef.current.width;
      const widthChangedBig = Math.abs(w - prevW) > 120;
      sizeRef.current = { width: w, height: h, dpr };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      dirtyRef.current = true;
      if (widthChangedBig) {
        const list = stateRef.current.items;
        if (list.length > 0) {
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (const it of list) {
            minX = Math.min(minX, it.x - 115);
            maxX = Math.max(maxX, it.x + 115);
            minY = Math.min(minY, it.y - 115);
            maxY = Math.max(maxY, it.y + 115);
          }
          const bw = Math.max(300, maxX - minX);
          const bh = Math.max(240, maxY - minY);
          const z = clamp(Math.min((w * 0.88) / bw, (h * 0.78) / bh), 0.32, 1.45);
          setCamera({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom: z });
        }
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-fit once on mount and mode transition
  useEffect(() => {
    const t = window.setTimeout(() => fitToScreen(activeItems), 40);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const dirtyRef = useRef(true);
  const markDirty = useCallback(() => {
    dirtyRef.current = true;
  }, []);

  // Mark dirty whenever visual state changes
  useEffect(() => {
    dirtyRef.current = true;
  }, [mode, activeItems, trace, camera, selectedIds, analysis, protractor, isPlaying]);

  // Main requestAnimationFrame loop (zero React setState inside; idle-skipping when paused!)
  useEffect(() => {
    let rafId = 0;
    const loop = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.05);
      lastFrameRef.current = now;

      const s = stateRef.current;
      const animatingPulses =
        s.isPlaying && (s.mode === 'title' || s.analysis.showPulses);
      if (animatingPulses) {
        timeRef.current += dt;
      }

      if (dirtyRef.current || animatingPulses) {
        dirtyRef.current = false;
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const { width, height, dpr } = sizeRef.current;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderLabCanvas({
              ctx,
              width,
              height,
              camera: s.camera,
              items: s.items,
              trace: s.trace,
              selectedIds: s.selectedIds,
              analysis:
                s.mode === 'title'
                  ? {
                      ...s.analysis,
                      showNormals: false,
                      showAngles: false,
                      showFocalPoints: false,
                      showPrincipalAxis: false,
                      showDistances: false,
                      showProtractor: false,
                      showPulses: true,
                      showGrid: true,
                    }
                  : s.analysis,
              protractor: s.protractor,
              timeSec: timeRef.current,
              marquee: marqueeRef.current,
              hideHandles: s.mode === 'title',
            });
          }
        }
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, []);
  void markDirty;

  // Title Enter/Space start handshake
  const startLab = useCallback(() => {
    setMode('playing');
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (inInput) return;

      if (mode === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startLab();
        }
        return;
      }

      if (e.key === 'Escape') {
        setExperimentsOpen(false);
        setAnalysisOpen(false);
        setSavedOpen(false);
        setConfirmClear(false);
        setSelectedIds(new Set());
        setMobileInspectorOpen(false);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.size > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Add component actions
  const addItemAt = useCallback(
    (kind: OpticalKind, wx: number, wy: number) => {
      const newItem = createDefaultItem(kind, Math.round(wx), Math.round(wy));
      pushHistory(items);
      setItems((prev) => [...prev, newItem]);
      setSelectedIds(new Set([newItem.id]));
      setActivePreset(null);
      setMobileCatalogOpen(false);
      if (window.innerWidth < 1024) setMobileInspectorOpen(true);
      showToast(`${newItem.name} ditambahkan`);
    },
    [items, pushHistory, showToast]
  );

  const handleAddFromCatalog = useCallback(
    (kind: OpticalKind) => {
      const jitterX = (Math.random() - 0.5) * 60;
      const jitterY = (Math.random() - 0.5) * 60;
      addItemAt(kind, camera.x + jitterX, camera.y + jitterY);
    },
    [addItemAt, camera.x, camera.y]
  );

  // Drag ghost from catalog sidebar onto canvas
  const draggingKindRef = useRef<OpticalKind | null>(null);
  const handleStartCatalogDrag = useCallback((kind: OpticalKind) => {
    draggingKindRef.current = kind;
  }, []);

  const handleUpdateItem = useCallback(
    (id: string, patch: Partial<OpticalItem>) => {
      setItems((prev) =>
        prev.map((it) => (it.id === id ? ({ ...it, ...patch } as OpticalItem) : it))
      );
    },
    []
  );

  const handleDuplicate = useCallback(() => {
    if (selectedIds.size === 0) return;
    pushHistory(items);
    const clones: OpticalItem[] = [];
    const newSel = new Set<string>();
    for (const it of items) {
      if (!selectedIds.has(it.id)) continue;
      const c: OpticalItem = {
        ...it,
        id: nextItemId(it.kind),
        x: it.x + 36,
        y: it.y + 36,
      };
      clones.push(c);
      newSel.add(c.id);
    }
    setItems((prev) => [...prev, ...clones]);
    setSelectedIds(newSel);
    showToast(`${clones.length} objek digandakan`);
  }, [items, pushHistory, selectedIds, showToast]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    pushHistory(items);
    setItems((prev) => prev.filter((it) => !selectedIds.has(it.id)));
    setSelectedIds(new Set());
    setMobileInspectorOpen(false);
  }, [items, pushHistory, selectedIds]);

  const handleLoadPreset = useCallback(
    (preset: ExperimentPreset) => {
      const next = cloneItems(preset.items);
      commitItems(next, items);
      setActivePreset(preset);
      setSelectedIds(new Set());
      setShowPresetInfo(true);
      setExperimentsOpen(false);
      setMobileCatalogOpen(false);
      setMobileInspectorOpen(false);
      setMode('playing');
      setAnalysis((prev) => ({
        ...prev,
        showNormals: false,
        showAngles: false,
        showFocalPoints: false,
        showPrincipalAxis: false,
        showDistances: false,
        ...(preset.recommendedAnalysis ?? {}),
      }));
      window.setTimeout(() => fitToScreen(next), 30);
      showToast(preset.title);
    },
    [commitItems, fitToScreen, items, showToast]
  );

  const handleReset = useCallback(() => {
    if (activePreset) {
      const next = cloneItems(activePreset.items);
      commitItems(next, items);
      setSelectedIds(new Set());
      fitToScreen(next);
      showToast('Eksperimen direset');
    } else {
      handleLoadPreset(initialPreset);
    }
  }, [activePreset, commitItems, fitToScreen, handleLoadPreset, initialPreset, items, showToast]);

  const handleClearAll = useCallback(() => {
    pushHistory(items);
    setItems([]);
    setSelectedIds(new Set());
    setActivePreset(null);
    setConfirmClear(false);
    setMobileInspectorOpen(false);
    showToast('Semua objek dihapus');
  }, [items, pushHistory, showToast]);

  const handleSaveExperiment = useCallback(
    (name: string) => {
      saveNewExperiment(name, items);
      setSavedList(loadSavedExperiments());
      showToast(`"${name}" tersimpan`);
    },
    [items, showToast]
  );

  const handleOpenSaved = useCallback(
    (exp: SavedExperiment) => {
      const next = cloneItems(exp.items);
      commitItems(next, items);
      setActivePreset(null);
      setSelectedIds(new Set());
      setSavedOpen(false);
      window.setTimeout(() => fitToScreen(next), 30);
      showToast(`Membuka "${exp.name}"`);
    },
    [commitItems, fitToScreen, items, showToast]
  );

  const handleDeleteSaved = useCallback((id: string) => {
    setSavedList(deleteSavedExperiment(id));
  }, []);

  // Pointer Events on Canvas (Mouse, Touch Drag, Two-Finger Pinch Zoom & Pan!)
  const getLocalCoords = (clientX: number, clientY: number): Vec2 => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'playing') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const local = getLocalCoords(e.clientX, e.clientY);
    pointersRef.current.set(e.pointerId, local);
    setConfirmClear(false);

    // Two-finger pinch zoom & pan on touch screens
    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        dist: Math.max(10, dist(p1, p2)),
        mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
        zoom: camera.zoom,
        camX: camera.x,
        camY: camera.y,
      };
      dragRef.current = null;
      return;
    }

    const { width, height } = sizeRef.current;
    const world = screenToWorld(local.x, local.y, width, height, camera);

    // Middle-click / right-click pans camera
    if (e.button === 1 || e.button === 2) {
      dragRef.current = {
        kind: 'pan',
        startX: local.x,
        startY: local.y,
        camX: camera.x,
        camY: camera.y,
      };
      return;
    }

    // 1. Selected item handle hit-test
    if (selectedIds.size === 1) {
      const selId = Array.from(selectedIds)[0];
      const selItem = items.find((i) => i.id === selId);
      if (selItem) {
        const handle = hitTestHandle(world, selItem, camera.zoom);
        if (handle) {
          dragRef.current = {
            kind: 'handle',
            itemId: selItem.id,
            handle,
            snapshot: cloneItems(items),
            startAngle: selItem.angle,
            startScale: selItem.scale,
            startDist: Math.max(12, dist(world, { x: selItem.x, y: selItem.y })),
            startLength:
              selItem.category === 'mirrors'
                ? selItem.length
                : selItem.category === 'lenses'
                ? selItem.height
                : selItem.category === 'objects'
                ? selItem.width
                : 100,
          };
          return;
        }
      }
    }

    // 2. Virtual Protractor hit-test
    if (analysis.showProtractor) {
      const pHit = hitTestProtractor(world, protractor, camera.zoom);
      if (pHit === 'rotate') {
        dragRef.current = { kind: 'protractor-rotate' };
        return;
      }
      if (pHit === 'move') {
        dragRef.current = {
          kind: 'protractor-move',
          offsetX: protractor.x - world.x,
          offsetY: protractor.y - world.y,
        };
        return;
      }
    }

    // 3. Item body hit-test (top-most first)
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (hitTestItem(world, item, camera.zoom)) {
        let nextSel: Set<string>;
        if (e.shiftKey) {
          nextSel = new Set(selectedIds);
          if (nextSel.has(item.id)) nextSel.delete(item.id);
          else nextSel.add(item.id);
        } else if (selectedIds.has(item.id)) {
          nextSel = new Set(selectedIds);
        } else {
          nextSel = new Set([item.id]);
        }
        setSelectedIds(nextSel);
        if (window.innerWidth < 1024 && nextSel.size === 1) {
          setMobileCatalogOpen(false);
        }
        const origins = new Map<string, Vec2>();
        for (const id of nextSel) {
          const found = items.find((x) => x.id === id);
          if (found) origins.set(id, { x: found.x, y: found.y });
        }
        dragRef.current = {
          kind: 'move-items',
          startWorld: world,
          origins,
          snapshot: cloneItems(items),
        };
        return;
      }
    }

    // 4. Empty canvas: Shift+drag = marquee multi-select, else pan camera & deselect
    if (e.shiftKey) {
      dragRef.current = {
        kind: 'marquee',
        startX: local.x,
        startY: local.y,
        currX: local.x,
        currY: local.y,
      };
      marqueeRef.current = {
        x1: local.x,
        y1: local.y,
        x2: local.x,
        y2: local.y,
      };
    } else {
      setSelectedIds(new Set());
      setMobileInspectorOpen(false);
      dragRef.current = {
        kind: 'pan',
        startX: local.x,
        startY: local.y,
        camX: camera.x,
        camY: camera.y,
      };
    }
  };

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'playing') return;
    const local = getLocalCoords(e.clientX, e.clientY);
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, local);
    }

    // Pinch zoom handling
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const newDist = Math.max(10, dist(p1, p2));
      const newMid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const ratio = newDist / pinchRef.current.dist;
      const nextZoom = clamp(pinchRef.current.zoom * ratio, 0.25, 3.0);
      const dx = (newMid.x - pinchRef.current.mid.x) / nextZoom;
      const dy = (newMid.y - pinchRef.current.mid.y) / nextZoom;
      setCamera({
        x: pinchRef.current.camX - dx,
        y: pinchRef.current.camY - dy,
        zoom: nextZoom,
      });
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;
    const { width, height } = sizeRef.current;
    const world = screenToWorld(local.x, local.y, width, height, camera);

    if (drag.kind === 'pan') {
      const dx = (local.x - drag.startX) / camera.zoom;
      const dy = (local.y - drag.startY) / camera.zoom;
      setCamera((c) => ({ ...c, x: drag.camX - dx, y: drag.camY - dy }));
    } else if (drag.kind === 'marquee') {
      drag.currX = local.x;
      drag.currY = local.y;
      marqueeRef.current = {
        x1: drag.startX,
        y1: drag.startY,
        x2: local.x,
        y2: local.y,
      };
    } else if (drag.kind === 'protractor-move') {
      setProtractor((p) => ({
        ...p,
        x: world.x + drag.offsetX,
        y: world.y + drag.offsetY,
      }));
    } else if (drag.kind === 'protractor-rotate') {
      const ang = Math.atan2(world.y - protractor.y, world.x - protractor.x);
      setProtractor((p) => ({ ...p, angle: ang }));
    } else if (drag.kind === 'move-items') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      setItems((prev) =>
        prev.map((it) => {
          const orig = drag.origins.get(it.id);
          if (!orig) return it;
          return { ...it, x: orig.x + dx, y: orig.y + dy };
        })
      );
    } else if (drag.kind === 'handle') {
      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== drag.itemId) return it;
          if (drag.handle === 'rotate') {
            const ang = Math.atan2(world.y - it.y, world.x - it.x);
            return { ...it, angle: ang };
          }
          if (drag.handle === 'curve') {
            const localPt = worldToLocal({ x: it.x, y: it.y }, it.angle, world);
            if (it.category === 'mirrors' && it.kind === 'curved-mirror') {
              return {
                ...it,
                curveOffset: clamp(localPt.x / it.scale, -120, 120),
              } as MirrorItem;
            }
            if (it.category === 'objects' && it.kind === 'optical-fiber') {
              return {
                ...it,
                bendAmount: clamp(localPt.y / it.scale, -150, 150),
              } as ExtraOpticalItem;
            }
          }
          // Resize handle
          const currDist = Math.max(20, dist(world, { x: it.x, y: it.y }));
          if (it.category === 'mirrors') {
            return { ...it, length: clamp(currDist * 2 / it.scale, 60, 480) } as MirrorItem;
          }
          if (it.category === 'lenses') {
            return { ...it, height: clamp(currDist * 2 / it.scale, 80, 300) } as LensItem;
          }
          const ratio = currDist / drag.startDist;
          return { ...it, scale: clamp(drag.startScale * ratio, 0.45, 2.2) };
        })
      );
    }
  };

  const onCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.kind === 'move-items') {
      const moved = items.some((it) => {
        const orig = drag.origins.get(it.id);
        return orig && (Math.abs(orig.x - it.x) > 1 || Math.abs(orig.y - it.y) > 1);
      });
      if (moved) {
        pushHistory(drag.snapshot);
      } else if (window.innerWidth < 1024 && selectedIds.size === 1) {
        setMobileInspectorOpen(true);
      }
    } else if (drag.kind === 'handle') {
      pushHistory(drag.snapshot);
    } else if (drag.kind === 'marquee') {
      const { width, height } = sizeRef.current;
      const a = screenToWorld(Math.min(drag.startX, drag.currX), Math.min(drag.startY, drag.currY), width, height, camera);
      const b = screenToWorld(Math.max(drag.startX, drag.currX), Math.max(drag.startY, drag.currY), width, height, camera);
      const picked = new Set<string>();
      for (const it of items) {
        if (it.x >= a.x && it.x <= b.x && it.y >= a.y && it.y <= b.y) {
          picked.add(it.id);
        }
      }
      setSelectedIds(picked);
      marqueeRef.current = null;
    }

    dragRef.current = null;
  };

  const onCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (mode !== 'playing') return;
    const local = getLocalCoords(e.clientX, e.clientY);
    const { width, height } = sizeRef.current;
    const before = screenToWorld(local.x, local.y, width, height, camera);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = clamp(camera.zoom * factor, 0.25, 3.0);
    setCamera({
      x: before.x - (local.x - width / 2) / nextZoom,
      y: before.y - (local.y - height / 2) / nextZoom,
      zoom: nextZoom,
    });
  };

  // HTML5 drag-and-drop from catalog panel to canvas
  const onCanvasDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const kind =
      (e.dataTransfer.getData('text/vexel-kind') as OpticalKind) ||
      draggingKindRef.current;
    draggingKindRef.current = null;
    if (!kind) return;
    const local = getLocalCoords(e.clientX, e.clientY);
    const { width, height } = sizeRef.current;
    const world = screenToWorld(local.x, local.y, width, height, camera);
    addItemAt(kind, world.x, world.y);
  };

  const selectedItems = useMemo(
    () => items.filter((it) => selectedIds.has(it.id)),
    [items, selectedIds]
  );

  return (
    <div className="relative flex flex-col w-full h-full bg-[#0b111c] text-slate-100 select-none overflow-hidden">
      {/* Compact Header (hidden on Title screen) */}
      {mode === 'playing' && (
        <header className="h-12 px-3 sm:px-4 bg-[#0e1624] border-b border-slate-800/90 flex items-center justify-between gap-3 shrink-0 z-20 pt-safe">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDesktopCatalogOpen((o) => !o)}
              aria-label="Tampilkan atau sembunyikan koleksi komponen"
              className="hidden lg:flex w-9 h-9 rounded-lg items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
              VEXEL LIGHT LAB
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExperimentsOpen(true)}
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Eksperimen</span>
            </button>
            <button
              type="button"
              onClick={() => setAnalysisOpen(true)}
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Analisis</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSavedList(loadSavedExperiments());
                setSavedOpen(true);
              }}
              className="min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Simpan</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Workspace */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Left Collapsible Component Palette */}
        {mode === 'playing' && desktopCatalogOpen && (
          <aside className="hidden lg:flex w-[264px] border-r border-slate-800 shrink-0 z-10 flex-col">
            <CatalogPanel
              layout="sidebar"
              onAdd={handleAddFromCatalog}
              onStartDrag={handleStartCatalogDrag}
            />
          </aside>
        )}

        {/* Interactive Optical Canvas Stage */}
        <main
          ref={containerRef}
          className="relative flex-1 min-w-0 min-h-0 overflow-hidden touch-none"
        >
          <canvas
            ref={canvasRef}
            data-testid="optics-canvas"
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerUp}
            onPointerCancel={onCanvasPointerUp}
            onWheel={onCanvasWheel}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onCanvasDrop}
            onContextMenu={(e) => e.preventDefault()}
            className="block w-full h-full cursor-grab active:cursor-grabbing"
          />

          {/* Title Screen Overlay over Live Ray-Traced Prism Showcase */}
          {mode === 'title' && (
            <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none px-6 py-10 sm:py-14 bg-gradient-to-b from-[#080d17]/80 via-transparent to-[#080d17]/90">
              <div className="max-w-xl mx-auto text-center pt-4">
                <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-slate-50 drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] text-balance">
                  VEXEL LIGHT LAB
                </h1>
                <p className="mt-2.5 text-xs sm:text-sm font-mono tracking-[0.22em] text-sky-300/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                  CONTROL THE LIGHT. DISCOVER THE SCIENCE.
                </p>
              </div>

              <div className="flex flex-col items-center gap-4 pb-2 pointer-events-auto">
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    data-start="true"
                    onClick={startLab}
                    className="min-h-[48px] px-7 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-bold shadow-lg shadow-sky-950/50 transition-colors whitespace-nowrap"
                  >
                    Mulai Eksperimen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      startLab();
                      setExperimentsOpen(true);
                    }}
                    className="min-h-[48px] px-6 rounded-xl bg-[#141f31]/90 hover:bg-[#1c2a42] border border-slate-700 text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Pilih Eksperimen
                  </button>
                </div>
                <p className="text-[11px] font-mono text-slate-400/90 text-center">
                  Geser objek · Putar handle · Cubit untuk zoom · Enter untuk mulai
                </p>
              </div>
            </div>
          )}

          {/* Unified Top Overlay Row (never overlaps on narrow mobile screens!) */}
          {mode === 'playing' && (
            <div className="absolute top-3 inset-x-3 z-10 flex items-start justify-between gap-2 pointer-events-none">
              <div className="min-w-0 max-w-[min(340px,100%)] pointer-events-auto">
                {activePreset && (
                  showPresetInfo ? (
                    <div className="bg-[#0e1624]/92 border border-slate-700/80 rounded-xl p-3 shadow-lg">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-mono text-sky-400">
                            Eksperimen {String(activePreset.number).padStart(2, '0')}
                          </div>
                          <h2 className="text-xs font-semibold text-slate-100 leading-snug">
                            {activePreset.title}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPresetInfo(false)}
                          aria-label="Sembunyikan penjelasan eksperimen"
                          className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="mt-1.5 text-[11.5px] text-slate-300 leading-relaxed">
                        {activePreset.principle}
                      </p>
                      <div className="mt-2 pt-2 border-t border-slate-800 font-mono text-[11px] text-sky-200">
                        {activePreset.formula}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowPresetInfo(true)}
                      aria-label={activePreset.title}
                      className="min-h-[38px] max-w-full px-2.5 sm:px-3 rounded-xl bg-[#0e1624]/90 border border-slate-700/80 hover:border-sky-500/60 text-xs text-slate-200 flex items-center gap-1.5 shadow-md"
                    >
                      <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="truncate hidden sm:inline">{activePreset.title}</span>
                      <span className="truncate sm:hidden font-mono text-[11px]">Info</span>
                    </button>
                  )
                )}
              </div>

              <div className="flex items-center gap-1 bg-[#0e1624]/90 border border-slate-700/75 rounded-xl p-1 shadow-lg pointer-events-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Jeda animasi cahaya' : 'Putar animasi cahaya'}
                  title={isPlaying ? 'Jeda (Spasi)' : 'Putar (Spasi)'}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-200 hover:bg-slate-800"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyPast.length === 0}
                  aria-label="Urungkan"
                  title="Undo (Ctrl+Z)"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyFuture.length === 0}
                  aria-label="Ulangi"
                  title="Redo (Ctrl+Y)"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-5 bg-slate-800 mx-0.5 hidden sm:block" />
                <button
                  type="button"
                  onClick={() => setCamera((c) => ({ ...c, zoom: clamp(c.zoom * 0.85, 0.25, 3) }))}
                  aria-label="Perkecil zoom"
                  title="Zoom Out"
                  className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-slate-200 hover:bg-slate-800"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCamera((c) => ({ ...c, zoom: clamp(c.zoom * 1.18, 0.25, 3) }))}
                  aria-label="Perbesar zoom"
                  title="Zoom In"
                  className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-slate-200 hover:bg-slate-800"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => fitToScreen()}
                  aria-label="Sesuaikan layar"
                  title="Fit to Screen"
                  className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-slate-200 hover:bg-slate-800"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAnalysis((a) => ({ ...a, showGrid: !a.showGrid }))
                  }
                  aria-label="Aktifkan atau matikan grid"
                  title="Grid On/Off"
                  className={`hidden sm:flex w-8 h-8 rounded-lg items-center justify-center hover:bg-slate-800 ${
                    analysis.showGrid ? 'text-sky-400' : 'text-slate-400'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-5 bg-slate-800 mx-0.5" />
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset eksperimen"
                  title="Reset"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-200 hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                {confirmClear ? (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold whitespace-nowrap"
                  >
                    Hapus?
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    disabled={items.length === 0}
                    aria-label="Hapus semua objek"
                    title="Hapus Semua"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-rose-300 hover:bg-rose-950/60 disabled:opacity-35"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Subtle Zoom indicator readout bottom-left on desktop */}
          {mode === 'playing' && (
            <div className="hidden lg:flex items-center gap-2 absolute bottom-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-[#0e1624]/80 border border-slate-800/80 text-[11px] font-mono tabular-nums text-slate-400 pointer-events-none">
              <span>{Math.round(camera.zoom * 100)}%</span>
              <span aria-hidden="true">·</span>
              <span>{items.length} objek</span>
              <span aria-hidden="true">·</span>
              <span>{trace.segments.length} sinar</span>
            </div>
          )}

          {/* Empty Canvas Hint */}
          {mode === 'playing' && items.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-6">
              <div className="text-center max-w-xs space-y-2">
                <p className="text-sm font-semibold text-slate-200">
                  Bidang eksperimen masih kosong
                </p>
                <p className="text-xs text-slate-400">
                  Tambahkan sumber cahaya, cermin, lensa, atau prisma dari koleksi komponen.
                </p>
              </div>
            </div>
          )}

          {/* Non-blocking Toast */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="absolute bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-lg bg-[#141f31] border border-slate-700 text-xs font-medium text-slate-100 shadow-xl pointer-events-none whitespace-nowrap"
            >
              {toast}
            </div>
          )}
        </main>

        {/* Desktop Contextual Right Property Inspector (only visible when selected!) */}
        {mode === 'playing' && selectedItems.length > 0 && (
          <aside className="hidden lg:flex w-[268px] bg-[#101827] border-l border-slate-800 shrink-0 z-10 flex-col">
            <PropertyInspector
              selectedItems={selectedItems}
              onUpdate={handleUpdateItem}
              onDuplicate={handleDuplicate}
              onDelete={handleDeleteSelected}
              onClose={() => setSelectedIds(new Set())}
            />
          </aside>
        )}
      </div>

      {/* Mobile Compact Bottom Dock (strictly <= 15% viewport height) */}
      {mode === 'playing' && (
        <div className="lg:hidden bg-[#0e1624] border-t border-slate-800 px-2 py-1.5 pb-safe flex items-center justify-around gap-1.5 shrink-0 z-20">
          <button
            type="button"
            onClick={() => {
              setMobileInspectorOpen(false);
              setMobileCatalogOpen((v) => !v);
            }}
            className={`flex-1 min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              mobileCatalogOpen
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/85 text-slate-100'
            }`}
          >
            <Plus className="w-4 h-4" />
            Komponen
          </button>
          {selectedItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMobileCatalogOpen(false);
                setMobileInspectorOpen((v) => !v);
              }}
              className={`flex-1 min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                mobileInspectorOpen
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800/85 text-sky-300 border border-sky-500/40'
              }`}
            >
              Atur Objek
            </button>
          )}
          <button
            type="button"
            onClick={() => fitToScreen()}
            aria-label="Sesuaikan layar"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-slate-800/75 text-slate-200 flex items-center justify-center"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Sheet: Component Catalog Drawer */}
      {mode === 'playing' && mobileCatalogOpen && (
        <div
          className="lg:hidden fixed inset-x-0 bottom-[60px] z-30 border-t border-slate-700 shadow-2xl rounded-t-2xl overflow-hidden bg-[#101827]"
        >
          <CatalogPanel
            layout="drawer"
            onAdd={handleAddFromCatalog}
            onStartDrag={handleStartCatalogDrag}
            onClose={() => setMobileCatalogOpen(false)}
          />
        </div>
      )}

      {/* Mobile Bottom Sheet: Contextual Property Inspector */}
      {mode === 'playing' && mobileInspectorOpen && selectedItems.length > 0 && (
        <div className="lg:hidden fixed inset-x-0 bottom-[60px] z-30 border-t border-slate-700 shadow-2xl rounded-t-2xl overflow-hidden bg-[#101827]">
          <PropertyInspector
            selectedItems={selectedItems}
            onUpdate={handleUpdateItem}
            onDuplicate={handleDuplicate}
            onDelete={handleDeleteSelected}
            onClose={() => setMobileInspectorOpen(false)}
            compactMobile
          />
        </div>
      )}

      {/* Modals */}
      <ExperimentsModal
        open={experimentsOpen}
        presets={presets}
        activePresetId={activePreset?.id ?? null}
        onSelect={handleLoadPreset}
        onClose={() => setExperimentsOpen(false)}
      />

      <AnalysisMenu
        open={analysisOpen}
        flags={analysis}
        onToggle={(key) =>
          setAnalysis((prev) => ({ ...prev, [key]: !prev[key] }))
        }
        onClose={() => setAnalysisOpen(false)}
      />

      <SavedExperimentsModal
        open={savedOpen}
        savedList={savedList}
        onSaveNew={handleSaveExperiment}
        onLoad={handleOpenSaved}
        onDelete={handleDeleteSaved}
        onClose={() => setSavedOpen(false)}
      />
    </div>
  );
}
