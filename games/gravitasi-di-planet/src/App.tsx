import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  ChevronRight,
  Globe,
  Columns2,
  Layers,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Gauge,
} from 'lucide-react';
import { sfx } from './audio/sfx';
import { ObjectDrawer } from './components/ObjectDrawer';
import { PhysicsHud, type TelemetrySnapshot } from './components/PhysicsHud';
import { PlanetModal } from './components/PlanetModal';
import { TitleOverlay, type LabMode } from './components/TitleOverlay';
import {
  CHALLENGES,
  MULTI_PRESETS,
  OBJECT_MAP,
  PLANET_MAP,
  type ObjectCategory,
  type ObjectDef,
  type PlanetId,
} from './sim/data';
import {
  computeThrowVelocity,
  createBody,
  evaluateChallengeProgress,
  getBottomClearance,
  stepSimulation,
  type DragSample,
  type SimBody,
} from './sim/physics';
import {
  ParticlePool,
  computeChamberMetrics,
  drawBodyShadow,
  drawBodyTrail,
  drawHeightRuler,
  drawObject,
  drawPlanetBackground,
  drawTargetZone,
  screenToWorld,
  worldToScreen,
  type ChamberMetrics,
} from './sim/renderer';

type AppState = 'title' | 'playing' | 'paused';

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2];

const MODE_OPTIONS: Array<{ id: LabMode; label: string; shortLabel: string }> = [
  { id: 'free', label: 'Eksperimen Bebas', shortLabel: 'Bebas' },
  { id: 'compare', label: 'Bandingkan Planet', shortLabel: 'Banding' },
  { id: 'challenge', label: 'Tantangan Jatuh', shortLabel: 'Tantang' },
  { id: 'multi', label: 'Multi-Benda', shortLabel: 'Multi' },
];

interface ActiveDrag {
  pointerId: number;
  chamberIndex: number;
  bodyUid: number;
  offsetX: number; // meters
  offsetY: number; // meters
  samples: DragSample[];
}

export default function App() {
  // UI State
  const [appState, setAppState] = useState<AppState>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [mode, setMode] = useState<LabMode>('free');
  const [planetId, setPlanetId] = useState<PlanetId>('earth');
  const [compareLeftPlanet, setCompareLeftPlanet] = useState<PlanetId>('earth');
  const [compareRightPlanet, setCompareRightPlanet] = useState<PlanetId>('moon');
  const [compareDefId, setCompareDefId] = useState<string>('basketball');

  const [category, setCategory] = useState<ObjectCategory>('all');
  const [drawerMinimized, setDrawerMinimized] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [airResistance, setAirResistance] = useState(false);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [muted, setMuted] = useState(false);

  // Dialogs & overlays
  const [planetModalTarget, setPlanetModalTarget] = useState<'main' | 'left' | 'right' | null>(null);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [challengeComplete, setChallengeComplete] = useState(false);
  const [challengeProgress, setChallengeProgress] = useState({
    complete: false,
    progressLabel: 'Jatuhkan benda untuk memulai',
    ratio: 0,
  });
  const [hasFrozenBodies, setHasFrozenBodies] = useState(false);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    selectedDefId: 'basketball',
    speed: 0,
    height: 0,
    fallTime: 0,
    bounceCount: 0,
    bodyCount: 0,
    compareLeftTime: null,
    compareRightTime: null,
    compareLeftSpeed: 0,
    compareRightSpeed: 0,
    compareWinner: null,
  });

  // Canvas & simulation refs (kept completely outside React render loop)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const particlesRef = useRef<ParticlePool>(new ParticlePool());
  const bodiesMainRef = useRef<SimBody[]>([]);
  const bodiesLeftRef = useRef<SimBody[]>([]);
  const bodiesRightRef = useRef<SimBody[]>([]);
  const selectedUidRef = useRef<number | null>(null);
  const dragsRef = useRef<Map<number, ActiveDrag>>(new Map());
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 800, h: 600 });

  // Smooth planet background crossfade refs
  const transitionRef = useRef<{ from: PlanetId; to: PlanetId; progress: number }>({
    from: 'earth',
    to: 'earth',
    progress: 1,
  });

  // Live mirrors for RAF loop
  const stateRef = useRef({
    appState,
    mode,
    planetId,
    compareLeftPlanet,
    compareRightPlanet,
    airResistance,
    simSpeed,
    drawerMinimized,
    challengeIdx,
    challengeComplete,
  });

  useEffect(() => {
    const prevPlanet = stateRef.current.planetId;
    if (planetId !== prevPlanet) {
      transitionRef.current = { from: prevPlanet, to: planetId, progress: 0 };
    }
    stateRef.current = {
      appState,
      mode,
      planetId,
      compareLeftPlanet,
      compareRightPlanet,
      airResistance,
      simSpeed,
      drawerMinimized,
      challengeIdx,
      challengeComplete,
    };
  }, [
    appState,
    mode,
    planetId,
    compareLeftPlanet,
    compareRightPlanet,
    airResistance,
    simSpeed,
    drawerMinimized,
    challengeIdx,
    challengeComplete,
  ]);

  // Mirror state to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = appState;
  }, [appState]);

  const getGroundRatio = useCallback(() => {
    const h = canvasSizeRef.current.h;
    const isShort = h < 640;
    if (stateRef.current.appState === 'title') return 0.80;
    if (stateRef.current.drawerMinimized) return 0.86;
    return isShort ? 0.65 : 0.72;
  }, []);

  const getChambers = useCallback((): ChamberMetrics[] => {
    const { w, h } = canvasSizeRef.current;
    const groundRatio = getGroundRatio();
    if (stateRef.current.mode === 'compare') {
      const half = w / 2;
      return [
        computeChamberMetrics(w, h, groundRatio, 0, half),
        computeChamberMetrics(w, h, groundRatio, half, half),
      ];
    }
    return [computeChamberMetrics(w, h, groundRatio, 0, w)];
  }, [getGroundRatio]);

  // Populate welcoming ambient objects on Title / initial Free play
  const seedAmbientBodies = useCallback((forMode: LabMode) => {
    particlesRef.current.clear();
    dragsRef.current.clear();
    const chambers = getChambers();

    if (forMode === 'compare') {
      const leftM = chambers[0];
      const rightM = chambers[1] ?? chambers[0];
      const defId = compareDefId;
      const bL = createBody(defId, leftM.chamberWidthMeters * 0.5, 7.6, { frozen: true });
      const bR = createBody(defId, rightM.chamberWidthMeters * 0.5, 7.6, { frozen: true });
      bodiesLeftRef.current = [bL];
      bodiesRightRef.current = [bR];
      selectedUidRef.current = bL.uid;
      setHasFrozenBodies(true);
      return;
    }

    const m = chambers[0];
    if (forMode === 'multi') {
      const preset = MULTI_PRESETS[0];
      const count = preset.objectIds.length;
      bodiesMainRef.current = preset.objectIds.map((id, idx) => {
        const frac = (idx + 1) / (count + 1);
        return createBody(id, m.chamberWidthMeters * frac, 8.0, { frozen: true });
      });
      selectedUidRef.current = bodiesMainRef.current[0]?.uid ?? null;
      setHasFrozenBodies(true);
      return;
    }

    if (forMode === 'challenge') {
      const ch = CHALLENGES[challengeIdx] ?? CHALLENGES[0];
      const startId = ch.suggestedObjectIds[0] ?? 'basketball';
      const b1 = createBody(startId, m.chamberWidthMeters * 0.42, 7.2, { frozen: true });
      const list = [b1];
      if (ch.requireSimultaneous && ch.suggestedObjectIds[1]) {
        list.push(createBody(ch.suggestedObjectIds[1], m.chamberWidthMeters * 0.58, 7.2, { frozen: true }));
      }
      bodiesMainRef.current = list;
      selectedUidRef.current = b1.uid;
      setChallengeComplete(false);
      setHasFrozenBodies(true);
      return;
    }

    // Free Experiment & Title backdrop: lively trio framed cleanly away from center title lockup
    const isTitle = stateRef.current.appState === 'title';
    const b1 = createBody('basketball', m.chamberWidthMeters * (isTitle ? 0.16 : 0.32), 6.2);
    b1.vx = isTitle ? 0.25 : 0.45;
    const b2 = createBody('rubber_duck', m.chamberWidthMeters * (isTitle ? 0.84 : 0.52), 7.6);
    b2.vx = isTitle ? -0.2 : -0.25;
    const b3 = createBody('apple', m.chamberWidthMeters * (isTitle ? 0.26 : 0.68), 4.6);
    bodiesMainRef.current = [b1, b2, b3];
    selectedUidRef.current = b1.uid;
    setHasFrozenBodies(false);
  }, [getChambers, compareDefId, challengeIdx]);

  // Seed once canvas has size
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      seedAmbientBodies(mode);
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Main Canvas Setup & 60Hz Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvasSizeRef.current = { w: rect.width, h: rect.height };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();

    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSec = 0;
    let lastHudSync = 0;

    const loop = (now: number) => {
      const rawDt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsedSec += rawDt;

      const s = stateRef.current;
      const { w, h } = canvasSizeRef.current;
      const chambers = getChambers();

      // Advance planet transition crossfade
      if (transitionRef.current.progress < 1) {
        transitionRef.current.progress = Math.min(1, transitionRef.current.progress + rawDt * 2.8);
      }

      // Advance simulation unless paused
      const shouldStep = s.appState === 'playing' || s.appState === 'title';
      if (shouldStep) {
        const effScale = s.appState === 'title' ? 0.72 : s.simSpeed;

        if (s.mode === 'compare') {
          const evL = stepSimulation(
            bodiesLeftRef.current,
            rawDt,
            {
              planetId: s.compareLeftPlanet,
              chamberWidthMeters: chambers[0].chamberWidthMeters,
              chamberHeightMeters: chambers[0].chamberHeightMeters,
              airResistance: s.airResistance,
            },
            effScale
          );
          const evR = stepSimulation(
            bodiesRightRef.current,
            rawDt,
            {
              planetId: s.compareRightPlanet,
              chamberWidthMeters: chambers[1].chamberWidthMeters,
              chamberHeightMeters: chambers[1].chamberHeightMeters,
              airResistance: s.airResistance,
            },
            effScale
          );

          const pL = PLANET_MAP[s.compareLeftPlanet];
          const pR = PLANET_MAP[s.compareRightPlanet];
          for (const ev of evL) {
            const pt = worldToScreen(ev.x, ev.y, chambers[0]);
            particlesRef.current.emitImpact(0, pL, pt.px, pt.py, ev.speed, ev.mass, ev.type);
            if (s.appState === 'playing') sfx.playImpact(ev.material, ev.speed, ev.mass);
          }
          for (const ev of evR) {
            const pt = worldToScreen(ev.x, ev.y, chambers[1]);
            particlesRef.current.emitImpact(1, pR, pt.px, pt.py, ev.speed, ev.mass, ev.type);
            if (s.appState === 'playing') sfx.playImpact(ev.material, ev.speed, ev.mass);
          }
        } else {
          const events = stepSimulation(
            bodiesMainRef.current,
            rawDt,
            {
              planetId: s.planetId,
              chamberWidthMeters: chambers[0].chamberWidthMeters,
              chamberHeightMeters: chambers[0].chamberHeightMeters,
              airResistance: s.airResistance,
            },
            effScale
          );
          const planet = PLANET_MAP[s.planetId];
          for (const ev of events) {
            const pt = worldToScreen(ev.x, ev.y, chambers[0]);
            particlesRef.current.emitImpact(0, planet, pt.px, pt.py, ev.speed, ev.mass, ev.type);
            if (s.appState === 'playing') sfx.playImpact(ev.material, ev.speed, ev.mass);
          }

          // Gently re-bounce title screen demo bodies so background stays alive on left/right sides
          if (s.appState === 'title') {
            for (const b of bodiesMainRef.current) {
              if (b.hasLanded && Math.abs(b.vy) < 0.05 && Math.abs(b.vx) < 0.05 && Math.sin(elapsedSec + b.uid) > 0.96) {
                b.vy = 6.8;
                b.vx = 0;
              }
            }
          }
        }
        particlesRef.current.update(rawDt * (s.appState === 'title' ? 0.85 : s.simSpeed));
      }

      // Render frame
      ctx.clearRect(0, 0, w, h);

      if (s.mode === 'compare') {
        const leftM = chambers[0];
        const rightM = chambers[1];
        drawPlanetBackground(ctx, s.compareLeftPlanet, leftM, h, elapsedSec, 1);
        drawHeightRuler(ctx, s.compareLeftPlanet, leftM);
        drawPlanetBackground(ctx, s.compareRightPlanet, rightM, h, elapsedSec, 1);
        drawHeightRuler(ctx, s.compareRightPlanet, rightM);

        // Draw bodies & shadows left
        for (const b of bodiesLeftRef.current) {
          const def = OBJECT_MAP[b.defId];
          if (def) {
            drawBodyShadow(ctx, b, def, leftM);
            drawBodyTrail(ctx, b, def, leftM);
          }
        }
        for (const b of bodiesLeftRef.current) {
          drawObject(ctx, b, leftM, b.uid === selectedUidRef.current);
        }
        particlesRef.current.draw(ctx, 0);

        // Draw bodies & shadows right
        for (const b of bodiesRightRef.current) {
          const def = OBJECT_MAP[b.defId];
          if (def) {
            drawBodyShadow(ctx, b, def, rightM);
            drawBodyTrail(ctx, b, def, rightM);
          }
        }
        for (const b of bodiesRightRef.current) {
          drawObject(ctx, b, rightM, b.uid === selectedUidRef.current);
        }
        particlesRef.current.draw(ctx, 1);

        // Crisp center divider line
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(leftM.width - 2, 0, 4, h);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
        ctx.fillRect(leftM.width - 0.5, 0, 1, leftM.groundY);
        ctx.restore();
      } else {
        const m = chambers[0];
        const tr = transitionRef.current;
        if (tr.progress < 1) {
          drawPlanetBackground(ctx, tr.from, m, h, elapsedSec, 1);
          drawPlanetBackground(ctx, tr.to, m, h, elapsedSec, tr.progress);
        } else {
          drawPlanetBackground(ctx, s.planetId, m, h, elapsedSec, 1);
        }
        if (s.appState !== 'title') {
          drawHeightRuler(ctx, s.planetId, m);
        }

        // Drop Challenge target zone marker
        if (s.mode === 'challenge' && s.appState === 'playing') {
          const ch = CHALLENGES[s.challengeIdx];
          if (ch?.targetZoneXNorm !== undefined && ch?.targetZoneWidthNorm !== undefined) {
            drawTargetZone(ctx, m, {
              xNorm: ch.targetZoneXNorm,
              widthNorm: ch.targetZoneWidthNorm,
              reached: s.challengeComplete,
            }, elapsedSec);
          }
        }

        // Draw horizontal release bar when objects are frozen waiting to drop
        const frozen = bodiesMainRef.current.filter((b) => b.isFrozen);
        if (frozen.length > 0 && s.appState === 'playing') {
          const lineY = worldToScreen(0, frozen[0].y, m).py;
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.setLineDash([7, 6]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(m.x + 18, lineY);
          ctx.lineTo(m.x + m.width - 18, lineY);
          ctx.stroke();
          ctx.restore();
        }

        for (const b of bodiesMainRef.current) {
          const def = OBJECT_MAP[b.defId];
          if (def) {
            drawBodyShadow(ctx, b, def, m);
            drawBodyTrail(ctx, b, def, m);
          }
        }
        for (const b of bodiesMainRef.current) {
          drawObject(ctx, b, m, s.appState === 'playing' && b.uid === selectedUidRef.current);
        }
        particlesRef.current.draw(ctx, 0);
      }

      // Throttled HUD telemetry sync (~8Hz) so React never fights 60Hz animation
      if (s.appState === 'playing' && now - lastHudSync > 125) {
        lastHudSync = now;
        if (s.mode === 'compare') {
          const bL = bodiesLeftRef.current[0];
          const bR = bodiesRightRef.current[0];
          let winner: 'left' | 'right' | 'tie' | null = null;
          if (bL?.hasLanded && (!bR?.hasLanded || (bL.firstLandTime ?? 99) < (bR.firstLandTime ?? 99) - 0.02)) {
            winner = 'left';
          } else if (bR?.hasLanded && (!bL?.hasLanded || (bR.firstLandTime ?? 99) < (bL.firstLandTime ?? 99) - 0.02)) {
            winner = 'right';
          } else if (bL?.hasLanded && bR?.hasLanded) {
            winner = 'tie';
          }
          const next: TelemetrySnapshot = {
            selectedDefId: bL?.defId ?? compareDefId,
            speed: bL ? Math.round(Math.hypot(bL.vx, bL.vy) * 10) / 10 : 0,
            height: bL ? Math.round(getBottomClearance(bL) * 10) / 10 : 0,
            fallTime: bL ? Math.round((bL.firstLandTime ?? bL.fallTime) * 100) / 100 : 0,
            bounceCount: bL?.bounceCount ?? 0,
            bodyCount: bodiesLeftRef.current.length + bodiesRightRef.current.length,
            compareLeftTime: bL ? Math.round((bL.firstLandTime ?? bL.fallTime) * 100) / 100 : null,
            compareRightTime: bR ? Math.round((bR.firstLandTime ?? bR.fallTime) * 100) / 100 : null,
            compareLeftSpeed: bL ? Math.round((bL.hasLanded ? bL.impactSpeed : Math.hypot(bL.vx, bL.vy)) * 10) / 10 : 0,
            compareRightSpeed: bR ? Math.round((bR.hasLanded ? bR.impactSpeed : Math.hypot(bR.vx, bR.vy)) * 10) / 10 : 0,
            compareWinner: winner,
          };
          setTelemetry((prev) =>
            prev.compareLeftTime === next.compareLeftTime &&
            prev.compareRightTime === next.compareRightTime &&
            prev.compareLeftSpeed === next.compareLeftSpeed &&
            prev.compareRightSpeed === next.compareRightSpeed &&
            prev.compareWinner === next.compareWinner &&
            prev.selectedDefId === next.selectedDefId
              ? prev
              : next
          );
        } else {
          const list = bodiesMainRef.current;
          const sel = list.find((b) => b.uid === selectedUidRef.current) ?? list[list.length - 1];
          const frozenCount = list.filter((b) => b.isFrozen).length;
          setHasFrozenBodies((prev) => (prev === (frozenCount > 0) ? prev : frozenCount > 0));
          const next: TelemetrySnapshot = {
            selectedDefId: sel?.defId ?? null,
            speed: sel ? Math.round(Math.hypot(sel.vx, sel.vy) * 10) / 10 : 0,
            height: sel ? Math.round(getBottomClearance(sel) * 10) / 10 : 0,
            fallTime: sel ? Math.round((sel.firstLandTime ?? sel.fallTime) * 100) / 100 : 0,
            bounceCount: sel?.bounceCount ?? 0,
            bodyCount: list.length,
            compareLeftTime: null,
            compareRightTime: null,
            compareLeftSpeed: 0,
            compareRightSpeed: 0,
            compareWinner: null,
          };
          setTelemetry((prev) =>
            prev.selectedDefId === next.selectedDefId &&
            prev.speed === next.speed &&
            prev.height === next.height &&
            prev.fallTime === next.fallTime &&
            prev.bounceCount === next.bounceCount &&
            prev.bodyCount === next.bodyCount
              ? prev
              : next
          );

          if (s.mode === 'challenge') {
            const ch = CHALLENGES[s.challengeIdx];
            if (ch) {
              const prog = evaluateChallengeProgress(ch, list, chambers[0].chamberWidthMeters);
              setChallengeProgress((prev) =>
                prev.complete === prog.complete && prev.progressLabel === prog.progressLabel
                  ? prev
                  : prog
              );
              if (prog.complete && !s.challengeComplete) {
                setChallengeComplete(true);
                sfx.playSuccess();
              }
            }
          }
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [getChambers, compareDefId]);

  // Pointer Drag, Drop & Flick handlers (unified Pointer Events for touch + mouse)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (appState !== 'playing') return;
    sfx.unlock();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const chambers = getChambers();

    let chamberIndex = 0;
    if (mode === 'compare' && px >= chambers[0].width) {
      chamberIndex = 1;
    }
    const m = chambers[chamberIndex];
    const world = screenToWorld(px, py, m);
    const list =
      mode === 'compare'
        ? chamberIndex === 0
          ? bodiesLeftRef.current
          : bodiesRightRef.current
        : bodiesMainRef.current;

    // Hit test topmost body first with forgiving touch radius
    let picked: SimBody | null = null;
    let bestDist = Infinity;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      const hitR = Math.max(0.55, b.radius * 1.45);
      const d = Math.hypot(world.x - b.x, world.y - b.y);
      if (d <= hitR && d < bestDist) {
        bestDist = d;
        picked = b;
      }
    }

    if (picked) {
      picked.isDragging = true;
      picked.isFrozen = false;
      picked.vx = 0;
      picked.vy = 0;
      picked.omega = 0;
      picked.trail = [];
      selectedUidRef.current = picked.uid;
      canvas.setPointerCapture(e.pointerId);
      dragsRef.current.set(e.pointerId, {
        pointerId: e.pointerId,
        chamberIndex,
        bodyUid: picked.uid,
        offsetX: picked.x - world.x,
        offsetY: picked.y - world.y,
        samples: [{ x: picked.x, y: picked.y, t: performance.now() / 1000 }],
      });
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragsRef.current.get(e.pointerId);
    if (!drag) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const chambers = getChambers();
    const m = chambers[drag.chamberIndex] ?? chambers[0];
    const world = screenToWorld(px, py, m);

    const list =
      mode === 'compare'
        ? drag.chamberIndex === 0
          ? bodiesLeftRef.current
          : bodiesRightRef.current
        : bodiesMainRef.current;
    const body = list.find((b) => b.uid === drag.bodyUid);
    if (!body) return;

    const clampedX = Math.max(body.halfW, Math.min(m.chamberWidthMeters - body.halfW, world.x + drag.offsetX));
    const clampedY = Math.max(body.halfH, Math.min(m.chamberHeightMeters - body.halfH, world.y + drag.offsetY));
    body.x = clampedX;
    body.y = clampedY;
    body.vx = 0;
    body.vy = 0;

    const nowS = performance.now() / 1000;
    drag.samples.push({ x: clampedX, y: clampedY, t: nowS });
    if (drag.samples.length > 10) drag.samples.shift();
  };

  const releaseDrag = useCallback((pointerId: number) => {
    const drag = dragsRef.current.get(pointerId);
    if (!drag) return;
    dragsRef.current.delete(pointerId);

    const list =
      stateRef.current.mode === 'compare'
        ? drag.chamberIndex === 0
          ? bodiesLeftRef.current
          : bodiesRightRef.current
        : bodiesMainRef.current;
    const body = list.find((b) => b.uid === drag.bodyUid);
    if (!body) return;

    const { vx, vy } = computeThrowVelocity(drag.samples);
    body.isDragging = false;
    body.vx = vx;
    body.vy = vy;
    body.omega = vx * 0.65;
    body.thrown = Math.hypot(vx, vy) > 2.2;
    body.dropStartHeight = getBottomClearance(body);
    body.fallTime = 0;
    body.hasLanded = false;
    body.firstLandTime = null;
    body.impactSpeed = 0;
    body.bounceCount = 0;
    body.maxBounceHeight = 0;
    body.measuring = true;
    sfx.playRelease();
  }, []);

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    releaseDrag(e.pointerId);
  };

  // Clear stuck drags on window blur / visibility change
  useEffect(() => {
    const clearAll = () => {
      for (const pid of Array.from(dragsRef.current.keys())) {
        releaseDrag(pid);
      }
    };
    window.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', clearAll);
    return () => {
      window.removeEventListener('blur', clearAll);
      document.removeEventListener('visibilitychange', clearAll);
    };
  }, [releaseDrag]);

  // Spawn or swap objects from bottom tray
  const handleSpawnObject = useCallback(
    (def: ObjectDef, dragClientX?: number, dragClientY?: number) => {
      sfx.unlock();
      const chambers = getChambers();

      if (mode === 'compare') {
        setCompareDefId(def.id);
        const leftM = chambers[0];
        const rightM = chambers[1] ?? chambers[0];
        const bL = createBody(def.id, leftM.chamberWidthMeters * 0.5, 7.6, { frozen: true });
        const bR = createBody(def.id, rightM.chamberWidthMeters * 0.5, 7.6, { frozen: true });
        bodiesLeftRef.current = [bL];
        bodiesRightRef.current = [bR];
        selectedUidRef.current = bL.uid;
        setHasFrozenBodies(true);
        particlesRef.current.clear();
        return;
      }

      const m = chambers[0];
      // Cap total active objects so mobile stays silky 60fps
      if (bodiesMainRef.current.length >= 24) {
        bodiesMainRef.current.shift();
      }

      let spawnX = m.chamberWidthMeters * (0.28 + Math.random() * 0.44);
      let spawnY = 7.6;
      const shouldDrag = dragClientX !== undefined && dragClientY !== undefined && canvasRef.current;
      if (shouldDrag && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const w = screenToWorld(dragClientX - rect.left, dragClientY - rect.top, m);
        spawnX = Math.max(def.width / 2, Math.min(m.chamberWidthMeters - def.width / 2, w.x));
        spawnY = Math.max(def.height / 2, Math.min(m.chamberHeightMeters - def.height / 2, w.y));
      }

      const isHoldMode = mode === 'multi' && bodiesMainRef.current.some((b) => b.isFrozen);
      const body = createBody(def.id, spawnX, spawnY, { frozen: !shouldDrag && isHoldMode });
      if (shouldDrag) {
        body.isDragging = true;
        body.measuring = false;
      }
      bodiesMainRef.current.push(body);
      selectedUidRef.current = body.uid;
      if (!shouldDrag && !isHoldMode) {
        sfx.playRelease();
      }
      setHasFrozenBodies(bodiesMainRef.current.some((b) => b.isFrozen));
    },
    [mode, getChambers]
  );

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      const preset = MULTI_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      particlesRef.current.clear();
      const m = getChambers()[0];
      const count = preset.objectIds.length;
      const rows = count > 8 ? 2 : 1;
      const perRow = Math.ceil(count / rows);

      bodiesMainRef.current = preset.objectIds.map((id, idx) => {
        const row = Math.floor(idx / perRow);
        const col = idx % perRow;
        const rowCount = Math.min(perRow, count - row * perRow);
        const frac = (col + 1) / (rowCount + 1);
        const y = row === 0 ? 8.3 : 6.6;
        return createBody(id, m.chamberWidthMeters * frac, y, { frozen: true });
      });
      selectedUidRef.current = bodiesMainRef.current[0]?.uid ?? null;
      setHasFrozenBodies(true);
    },
    [getChambers]
  );

  const handleDropAll = useCallback(() => {
    sfx.unlock();
    if (mode === 'compare') {
      const chambers = getChambers();
      const leftM = chambers[0];
      const rightM = chambers[1] ?? chambers[0];
      particlesRef.current.clear();
      // Always reset & drop simultaneously from identical height 7.8m
      const bL = createBody(compareDefId, leftM.chamberWidthMeters * 0.5, 7.8, { frozen: false });
      const bR = createBody(compareDefId, rightM.chamberWidthMeters * 0.5, 7.8, { frozen: false });
      bodiesLeftRef.current = [bL];
      bodiesRightRef.current = [bR];
      selectedUidRef.current = bL.uid;
      setHasFrozenBodies(false);
      sfx.playRelease();
      return;
    }

    for (const b of bodiesMainRef.current) {
      if (b.isFrozen) {
        b.isFrozen = false;
        b.measuring = true;
        b.fallTime = 0;
        b.hasLanded = false;
        b.firstLandTime = null;
        b.bounceCount = 0;
        b.dropStartHeight = getBottomClearance(b);
      }
    }
    setHasFrozenBodies(false);
    sfx.playRelease();
  }, [mode, compareDefId, getChambers]);

  const handleReset = useCallback(() => {
    sfx.unlock();
    particlesRef.current.clear();
    dragsRef.current.clear();
    if (mode === 'compare') {
      seedAmbientBodies('compare');
    } else if (mode === 'multi') {
      seedAmbientBodies('multi');
    } else if (mode === 'challenge') {
      seedAmbientBodies('challenge');
    } else {
      bodiesMainRef.current = [];
      selectedUidRef.current = null;
      setHasFrozenBodies(false);
    }
  }, [mode, seedAmbientBodies]);

  const handleSwitchMode = useCallback(
    (nextMode: LabMode) => {
      sfx.unlock();
      setMode(nextMode);
      setModeMenuOpen(false);
      if (nextMode === 'challenge') {
        const ch = CHALLENGES[challengeIdx] ?? CHALLENGES[0];
        setPlanetId(ch.planetId);
        setChallengeComplete(false);
      }
      setTimeout(() => {
        seedAmbientBodies(nextMode);
      }, 20);
    },
    [challengeIdx, seedAmbientBodies]
  );

  const handleSelectChallenge = useCallback(
    (idx: number) => {
      const ch = CHALLENGES[idx];
      if (!ch) return;
      setChallengeIdx(idx);
      setPlanetId(ch.planetId);
      setChallengeComplete(false);
      particlesRef.current.clear();
      const m = getChambers()[0];
      const list: SimBody[] = [
        createBody(ch.suggestedObjectIds[0] ?? 'basketball', m.chamberWidthMeters * 0.42, 7.2, { frozen: true }),
      ];
      if (ch.requireSimultaneous && ch.suggestedObjectIds[1]) {
        list.push(createBody(ch.suggestedObjectIds[1], m.chamberWidthMeters * 0.58, 7.2, { frozen: true }));
      }
      bodiesMainRef.current = list;
      selectedUidRef.current = list[0]?.uid ?? null;
      setHasFrozenBodies(true);
    },
    [getChambers]
  );

  const handleStart = useCallback(
    (chosenMode?: LabMode) => {
      sfx.unlock();
      (document.activeElement as HTMLElement | null)?.blur?.();
      const targetMode = chosenMode ?? 'free';
      setMode(targetMode);
      setAppState('playing');
      setTimeout(() => {
        seedAmbientBodies(targetMode);
      }, 20);
    },
    [seedAmbientBodies]
  );

  const handleTogglePause = useCallback(() => {
    setAppState((prev) => (prev === 'paused' ? 'playing' : 'paused'));
  }, []);

  const handleCycleSpeed = useCallback(() => {
    setSimSpeed((prev) => {
      const idx = SPEED_OPTIONS.indexOf(prev);
      return SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sfx.setMuted(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (appState === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStart('free');
        }
        return;
      }
      if (e.key === ' ' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handleTogglePause();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'Escape') {
        if (planetModalTarget) setPlanetModalTarget(null);
        else if (modeMenuOpen) setModeMenuOpen(false);
        else handleTogglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appState, handleStart, handleTogglePause, handleReset, handleToggleMute, planetModalTarget, modeMenuOpen]);

  const currentPlanet = PLANET_MAP[planetId];
  const currentChallenge = CHALLENGES[challengeIdx] ?? CHALLENGES[0];
  const currentModeObj = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[100dvh] overflow-hidden bg-slate-950 select-none"
    >
      {/* Full-viewport interactive Canvas 2D Simulation */}
      <canvas
        ref={canvasRef}
        data-testid="gravity-canvas"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className="block w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Title Screen */}
      {appState === 'title' && <TitleOverlay onStart={handleStart} />}

      {/* Active Game HUD */}
      {appState !== 'title' && (
        <>
          {/* Compact Top Bar */}
          <header
            className="fixed top-0 left-0 right-0 z-30 safe-top px-2.5 sm:px-4 pt-2 pointer-events-none"
          >
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
              {/* Left cluster: Planet Switcher + Mode Switcher */}
              <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
                {mode !== 'compare' ? (
                  <button
                    type="button"
                    onClick={() => setPlanetModalTarget('main')}
                    aria-label={`Pilih planet. Saat ini ${currentPlanet.name} ${currentPlanet.gravity} meter per detik kuadrat`}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/15 text-xs sm:text-sm font-semibold text-white hover:border-amber-300/60 transition-colors cursor-pointer min-h-[42px] whitespace-nowrap shrink-0"
                    style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                      style={{ backgroundColor: currentPlanet.swatchColor }}
                      aria-hidden="true"
                    />
                    <span>{currentPlanet.name}</span>
                    <span className="font-mono-tabular text-amber-300 text-xs">
                      {currentPlanet.gravity.toFixed(2).replace('.', ',')}
                    </span>
                  </button>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400/40 text-xs font-display font-bold text-amber-300 min-h-[42px] whitespace-nowrap shrink-0"
                    style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                  >
                    <Columns2 className="w-4 h-4" aria-hidden="true" />
                    <span>Bandingkan</span>
                  </span>
                )}

                {/* Mode selector popover */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setModeMenuOpen((v) => !v)}
                    aria-expanded={modeMenuOpen}
                    aria-label={`Mode eksperimen: ${currentModeObj.label}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 text-xs sm:text-sm font-medium text-slate-100 hover:bg-slate-800/95 transition-colors cursor-pointer min-h-[42px] whitespace-nowrap shrink-0"
                    style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                  >
                    {mode === 'free' && <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />}
                    {mode === 'compare' && <Columns2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />}
                    {mode === 'challenge' && <Trophy className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />}
                    {mode === 'multi' && <Layers className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />}
                    <span className="hidden sm:inline">{currentModeObj.label}</span>
                    <span className="sm:hidden">{currentModeObj.shortLabel}</span>
                  </button>

                  {modeMenuOpen && (
                    <div
                      className="absolute left-0 mt-1.5 w-52 rounded-xl border border-white/15 shadow-2xl p-1.5 z-50"
                      style={{ backgroundColor: 'rgba(15, 23, 42, 0.96)' }}
                    >
                      {MODE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSwitchMode(opt.id)}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer text-left ${
                            mode === opt.id
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : 'text-slate-100 hover:bg-white/10'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {opt.id === mode && <ChevronRight className="w-4 h-4" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right cluster: Utility Icon Controls */}
              <div className="pointer-events-auto flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCycleSpeed}
                  tabIndex={-1}
                  aria-label={`Kecepatan simulasi ${simSpeed}x`}
                  className="inline-flex items-center gap-1 px-2.5 h-[42px] rounded-xl border border-white/15 text-xs font-mono-tabular font-semibold text-amber-300 hover:bg-slate-800/95 transition-colors cursor-pointer"
                  style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                >
                  <Gauge className="w-3.5 h-3.5 text-slate-300 hidden sm:inline" aria-hidden="true" />
                  <span>{simSpeed}×</span>
                </button>

                <button
                  type="button"
                  onClick={handleTogglePause}
                  tabIndex={-1}
                  aria-label={appState === 'paused' ? 'Lanjutkan simulasi' : 'Jeda simulasi'}
                  className="w-[42px] h-[42px] flex items-center justify-center rounded-xl border border-white/15 text-slate-100 hover:bg-slate-800/95 transition-colors cursor-pointer"
                  style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                >
                  {appState === 'paused' ? <Play className="w-4 h-4 fill-white" /> : <Pause className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  tabIndex={-1}
                  aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                  className="w-[42px] h-[42px] flex items-center justify-center rounded-xl border border-white/15 text-slate-100 hover:bg-slate-800/95 transition-colors cursor-pointer"
                  style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                >
                  {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  tabIndex={-1}
                  aria-label="Reset eksperimen"
                  className="w-[42px] h-[42px] flex items-center justify-center rounded-xl border border-white/15 text-slate-100 hover:bg-slate-800/95 transition-colors cursor-pointer"
                  style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Secondary contextual overlay beneath header */}
            <div className="max-w-6xl mx-auto mt-2 flex items-start justify-between gap-2">
              {/* Real-time Physics HUD (Single Chamber Modes) */}
              <PhysicsHud
                planetId={planetId}
                telemetry={telemetry}
                collapsed={hudCollapsed}
                onToggleCollapse={() => setHudCollapsed((v) => !v)}
                airResistance={airResistance}
                onToggleAirResistance={() => setAirResistance((v) => !v)}
                isCompare={mode === 'compare'}
              />

              {/* Challenge Mode Compact Card */}
              {mode === 'challenge' && (
                <div
                  className="pointer-events-auto flex-1 max-w-[290px] rounded-xl border border-amber-400/40 px-3 py-2.5 text-slate-100 shadow-lg"
                  style={{ backgroundColor: 'rgba(11, 17, 32, 0.90)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-xs sm:text-sm text-amber-300 truncate">
                      {challengeIdx + 1}. {currentChallenge.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectChallenge((challengeIdx + 1) % CHALLENGES.length)}
                      className="text-[11px] font-medium text-slate-300 hover:text-white underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ganti
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-200 mt-1 leading-snug">
                    {currentChallenge.goalText}
                  </p>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(4, Math.round(challengeProgress.ratio * 100))}%`,
                        backgroundColor: challengeComplete ? '#10b981' : '#f59e0b',
                      }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] font-mono-tabular">
                    <span className={challengeComplete ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                      {challengeProgress.progressLabel}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Compare Gravity Dual Chamber Headers */}
            {mode === 'compare' && (
              <div className="max-w-6xl mx-auto grid grid-cols-2 gap-3 mt-1">
                {[
                  {
                    side: 'left' as const,
                    pId: compareLeftPlanet,
                    time: telemetry.compareLeftTime,
                    speed: telemetry.compareLeftSpeed,
                    won: telemetry.compareWinner === 'left',
                  },
                  {
                    side: 'right' as const,
                    pId: compareRightPlanet,
                    time: telemetry.compareRightTime,
                    speed: telemetry.compareRightSpeed,
                    won: telemetry.compareWinner === 'right',
                  },
                ].map((ch) => {
                  const p = PLANET_MAP[ch.pId];
                  return (
                    <div key={ch.side} className="flex flex-col items-center pointer-events-auto">
                      <button
                        type="button"
                        onClick={() => setPlanetModalTarget(ch.side)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/15 text-xs font-semibold text-white hover:border-amber-300/60 transition-colors cursor-pointer min-h-[38px]"
                        style={{ backgroundColor: 'rgba(11, 17, 32, 0.88)' }}
                      >
                        <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: p.swatchColor }} aria-hidden="true" />
                        <span>{p.name}</span>
                        <span className="font-mono-tabular text-amber-300">
                          {p.gravity.toFixed(2).replace('.', ',')}
                        </span>
                      </button>
                      <div
                        className="mt-1 px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular text-white flex items-center gap-2 border border-white/10"
                        style={{ backgroundColor: 'rgba(11, 17, 32, 0.82)' }}
                      >
                        <span>{(ch.time ?? 0).toFixed(2)}s</span>
                        <span className="text-slate-400">·</span>
                        <span>{ch.speed.toFixed(1)} m/s</span>
                      </div>
                      {ch.won && (
                        <div className="mt-1 px-2.5 py-0.5 rounded-md bg-emerald-500 text-slate-950 font-display font-bold text-[11px]">
                          Mendarat Duluan!
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </header>

          {/* Collapsible Bottom Collection Drawer (20 Objects) */}
          <ObjectDrawer
            mode={mode}
            category={category}
            onCategoryChange={setCategory}
            minimized={drawerMinimized}
            onToggleMinimized={() => setDrawerMinimized((v) => !v)}
            selectedCompareDefId={compareDefId}
            onSpawnObject={handleSpawnObject}
            onApplyPreset={handleApplyPreset}
            onDropAll={handleDropAll}
            hasFrozenBodies={hasFrozenBodies}
          />
        </>
      )}

      {/* Planet Selector Modal */}
      {planetModalTarget && (
        <PlanetModal
          title={
            planetModalTarget === 'left'
              ? 'Pilih Planet Kiri'
              : planetModalTarget === 'right'
                ? 'Pilih Planet Kanan'
                : 'Pilih Lokasi Eksperimen'
          }
          selectedPlanetId={
            planetModalTarget === 'left'
              ? compareLeftPlanet
              : planetModalTarget === 'right'
                ? compareRightPlanet
                : planetId
          }
          onSelect={(next) => {
            sfx.playPlanetSwitch();
            if (planetModalTarget === 'left') {
              setCompareLeftPlanet(next);
              setTimeout(() => seedAmbientBodies('compare'), 10);
            } else if (planetModalTarget === 'right') {
              setCompareRightPlanet(next);
              setTimeout(() => seedAmbientBodies('compare'), 10);
            } else {
              setPlanetId(next);
            }
          }}
          onClose={() => setPlanetModalTarget(null)}
        />
      )}

      {/* Challenge Complete Toast/Modal */}
      {mode === 'challenge' && challengeComplete && appState === 'playing' && (
        <div
          className="fixed inset-x-0 top-1/3 z-40 flex justify-center px-4 pointer-events-none"
        >
          <div
            className="pointer-events-auto max-w-xs w-full rounded-2xl border border-emerald-400/60 p-5 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(11, 17, 32, 0.96)' }}
          >
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" aria-hidden="true" />
            <h3 className="font-display font-bold text-xl text-white">Tantangan Selesai!</h3>
            <p className="text-xs text-slate-300 mt-1">{currentChallenge.hintText}</p>
            <div className="mt-4 flex items-center gap-2 justify-center">
              <button
                type="button"
                onClick={() => handleSelectChallenge(challengeIdx)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer min-h-[42px]"
              >
                Ulangi
              </button>
              <button
                type="button"
                onClick={() => handleSelectChallenge((challengeIdx + 1) % CHALLENGES.length)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-xs font-display font-bold text-slate-950 cursor-pointer min-h-[42px]"
              >
                <span>Berikutnya</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {appState === 'paused' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(2, 6, 23, 0.65)' }}
          onClick={() => setAppState('playing')}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Simulasi Dijeda"
            className="w-full max-w-xs rounded-2xl border border-white/15 p-6 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.96)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display font-bold text-2xl text-white">Dijeda</h2>
            <p className="text-xs text-slate-300 mt-1">
              {currentPlanet.name} · g = {currentPlanet.gravity.toFixed(2).replace('.', ',')} m/s²
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setAppState('playing')}
                className="w-full min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 font-display font-bold text-slate-950 cursor-pointer"
              >
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={() => {
                  handleReset();
                  setAppState('playing');
                }}
                className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 font-semibold text-sm text-white cursor-pointer"
              >
                Reset Eksperimen
              </button>
              <button
                type="button"
                onClick={() => setAppState('title')}
                className="w-full min-h-[42px] rounded-xl text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Kembali ke Layar Awal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
