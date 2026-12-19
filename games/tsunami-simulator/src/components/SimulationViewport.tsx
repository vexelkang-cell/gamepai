import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { TsunamiAudio } from '../sim/audio';
import {
  ParticlePool,
  clearParticles,
  computeTelemetry,
  createParticlePool,
  stepEntitiesAndParticles,
} from '../sim/physics';
import {
  CameraState,
  clampCamera,
  createInitialCamera,
  renderScene,
  screenToWorld,
} from '../sim/renderer';
import {
  cloneEntities,
  createDefaultEntities,
  createEntity,
  getTerrainHeight,
} from '../sim/terrain';
import {
  DebrisPiece,
  ENTITY_BLUEPRINTS,
  EditorTool,
  EntityKind,
  SEA_LEVEL,
  SimEntity,
  SimParams,
  SimTelemetry,
  WORLD_WIDTH,
} from '../sim/types';
import {
  WaterState,
  createWaterState,
  resetWaterState,
  stepWater,
  triggerTsunami,
} from '../sim/water';

export interface SimulationHandle {
  startTsunami: (params: SimParams) => void;
  resetSimulation: () => void;
  restoreDefaultTown: () => void;
  deleteSelected: () => void;
  zoomBy: (factor: number) => void;
  fitCamera: () => void;
  setMuted: (muted: boolean) => void;
}

interface SimulationViewportProps {
  isTitle: boolean;
  isPaused: boolean;
  simSpeed: number;
  activeTool: EditorTool;
  onSelectEntity: (info: { id: string; label: string } | null) => void;
  onTelemetry: (t: SimTelemetry) => void;
  onWaveActiveChange: (active: boolean) => void;
  onAutoSelectTool: () => void;
}

interface ActivePointer {
  x: number;
  y: number;
}

const FIXED_DT = 1 / 60;

export const SimulationViewport = React.forwardRef<SimulationHandle, SimulationViewportProps>(
  (
    {
      isTitle,
      isPaused,
      simSpeed,
      activeTool,
      onSelectEntity,
      onTelemetry,
      onWaveActiveChange,
      onAutoSelectTool,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    // Keep latest props in refs so the RAF loop never restarts or tears down the canvas
    const isTitleRef = useRef(isTitle);
    const isPausedRef = useRef(isPaused);
    const simSpeedRef = useRef(simSpeed);
    const activeToolRef = useRef<EditorTool>(activeTool);
    const callbacksRef = useRef({ onSelectEntity, onTelemetry, onWaveActiveChange, onAutoSelectTool });

    isTitleRef.current = isTitle;
    isPausedRef.current = isPaused;
    simSpeedRef.current = simSpeed;
    activeToolRef.current = activeTool;
    callbacksRef.current = { onSelectEntity, onTelemetry, onWaveActiveChange, onAutoSelectTool };

    // Mutable simulation engine state
    const engineRef = useRef<{
      water: WaterState;
      entities: SimEntity[];
      snapshot: SimEntity[];
      debris: DebrisPiece[];
      pool: ParticlePool;
      camera: CameraState;
      audio: TsunamiAudio;
      elapsedSimTime: number;
      waveRunning: boolean;
      selectedId: string | null;
      draggingEntityId: string | null;
      dragOffsetX: number;
      ghost: { kind: EntityKind; x: number; y: number; valid: boolean } | null;
      width: number;
      height: number;
      dpr: number;
      lastTime: number;
      accumulator: number;
      telemetryTimer: number;
      visualTime: number;
    } | null>(null);

    const ensureEngine = () => {
      if (engineRef.current) return engineRef.current;
      const defaultEntities = createDefaultEntities();
      engineRef.current = {
        water: createWaterState(),
        entities: cloneEntities(defaultEntities),
        snapshot: cloneEntities(defaultEntities),
        debris: [],
        pool: createParticlePool(),
        camera: createInitialCamera(window.innerWidth, window.innerHeight),
        audio: new TsunamiAudio(),
        elapsedSimTime: 0,
        waveRunning: false,
        selectedId: null,
        draggingEntityId: null,
        dragOffsetX: 0,
        ghost: null,
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
        lastTime: 0,
        accumulator: 0,
        telemetryTimer: 0,
        visualTime: 0,
      };
      return engineRef.current;
    };

    const emitTelemetry = (eng: NonNullable<typeof engineRef.current>) => {
      const tel = computeTelemetry(eng.water, eng.entities, eng.elapsedSimTime);
      callbacksRef.current.onTelemetry(tel);
    };

    useImperativeHandle(ref, () => ({
      startTsunami(params: SimParams) {
        const eng = ensureEngine();
        eng.audio.unlock();
        if (!eng.waveRunning) {
          // Save current pre-wave layout so Reset restores user's edits!
          eng.snapshot = cloneEntities(eng.entities);
        }
        eng.selectedId = null;
        eng.ghost = null;
        callbacksRef.current.onSelectEntity(null);
        eng.waveRunning = true;
        callbacksRef.current.onWaveActiveChange(true);
        triggerTsunami(eng.water, params);
        emitTelemetry(eng);
      },
      resetSimulation() {
        const eng = ensureEngine();
        resetWaterState(eng.water);
        eng.entities = cloneEntities(eng.snapshot);
        eng.debris = [];
        clearParticles(eng.pool);
        eng.elapsedSimTime = 0;
        eng.waveRunning = false;
        eng.camera.shakeTrauma = 0;
        eng.selectedId = null;
        callbacksRef.current.onSelectEntity(null);
        callbacksRef.current.onWaveActiveChange(false);
        emitTelemetry(eng);
      },
      restoreDefaultTown() {
        const eng = ensureEngine();
        const fresh = createDefaultEntities();
        resetWaterState(eng.water);
        eng.entities = cloneEntities(fresh);
        eng.snapshot = cloneEntities(fresh);
        eng.debris = [];
        clearParticles(eng.pool);
        eng.elapsedSimTime = 0;
        eng.waveRunning = false;
        eng.camera.shakeTrauma = 0;
        eng.selectedId = null;
        callbacksRef.current.onSelectEntity(null);
        callbacksRef.current.onWaveActiveChange(false);
        emitTelemetry(eng);
      },
      deleteSelected() {
        const eng = ensureEngine();
        if (!eng.selectedId) return;
        eng.entities = eng.entities.filter((e) => e.id !== eng.selectedId);
        if (!eng.waveRunning) {
          eng.snapshot = cloneEntities(eng.entities);
        }
        eng.selectedId = null;
        callbacksRef.current.onSelectEntity(null);
        emitTelemetry(eng);
      },
      zoomBy(factor: number) {
        const eng = ensureEngine();
        eng.camera.zoom *= factor;
        clampCamera(eng.camera, eng.width, eng.height);
      },
      fitCamera() {
        const eng = ensureEngine();
        eng.camera = createInitialCamera(eng.width, eng.height);
        clampCamera(eng.camera, eng.width, eng.height);
      },
      setMuted(muted: boolean) {
        const eng = ensureEngine();
        eng.audio.setMuted(muted);
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const eng = ensureEngine();

      const updateSize = () => {
        const rect = canvas.parentElement?.getBoundingClientRect();
        const w = Math.max(300, rect?.width || window.innerWidth);
        const h = Math.max(260, rect?.height || window.innerHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const wasUninitialized = eng.width === 0;
        eng.width = w;
        eng.height = h;
        eng.dpr = dpr;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        if (wasUninitialized) {
          eng.camera = createInitialCamera(w, h);
        }
        clampCamera(eng.camera, w, h);
      };
      updateSize();

      const ro = new ResizeObserver(() => {
        updateSize();
      });
      if (canvas.parentElement) ro.observe(canvas.parentElement);

      // Hit-test entities in world coords with generous touch hitbox
      const hitTestEntity = (wx: number, wy: number): SimEntity | null => {
        const pad = Math.max(14, 24 / eng.camera.zoom);
        for (let i = eng.entities.length - 1; i >= 0; i--) {
          const e = eng.entities[i];
          if (
            wx >= e.x - e.width * 0.5 - pad &&
            wx <= e.x + e.width * 0.5 + pad &&
            wy >= e.y - pad * 0.6 &&
            wy <= e.y + e.height + pad * 0.6
          ) {
            return e;
          }
        }
        return null;
      };

      const computePlacement = (kind: EntityKind, wx: number) => {
        const clampedX = Math.max(90, Math.min(WORLD_WIDTH - 90, wx));
        const gY = getTerrainHeight(clampedX);
        const bp = ENTITY_BLUEPRINTS[kind];
        let y = gY;
        let valid = true;
        if (bp.waterUnit) {
          if (gY > SEA_LEVEL - 4) {
            // Boats can still be placed on dry beach for fun, but prefer water!
            y = gY;
          } else {
            y = SEA_LEVEL - 7;
          }
        } else if (kind === 'bridge') {
          y = Math.max(22, gY);
        } else if (gY < SEA_LEVEL - 12 && kind !== 'seawall') {
          valid = false; // Buildings/trees shouldn't sit deep underwater
        }
        return { x: clampedX, y, valid };
      };

      // Unified Pointer Events for pan, pinch-zoom, drag-and-drop & placement
      const pointers = new Map<number, ActivePointer>();
      let lastPanX = 0;
      let lastPanY = 0;
      let lastPinchDist = 0;
      let movedSinceDown = false;

      const onPointerDown = (ev: PointerEvent) => {
        if (isTitleRef.current) return;
        eng.audio.unlock();
        canvas.setPointerCapture(ev.pointerId);
        const rect = canvas.getBoundingClientRect();
        const sx = ev.clientX - rect.left;
        const sy = ev.clientY - rect.top;
        pointers.set(ev.pointerId, { x: sx, y: sy });
        movedSinceDown = false;

        if (pointers.size === 2) {
          const pts = Array.from(pointers.values());
          lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          eng.draggingEntityId = null;
          return;
        }

        const tool = activeToolRef.current;
        const { x: wx, y: wy } = screenToWorld(sx, sy, eng.camera, eng.width, eng.height);

        if (tool !== 'select') {
          const p = computePlacement(tool, wx);
          eng.ghost = { kind: tool, x: p.x, y: p.y, valid: p.valid };
          lastPanX = sx;
          lastPanY = sy;
          return;
        }

        const hit = hitTestEntity(wx, wy);
        if (hit) {
          eng.selectedId = hit.id;
          eng.draggingEntityId = hit.id;
          eng.dragOffsetX = hit.x - wx;
          callbacksRef.current.onSelectEntity({
            id: hit.id,
            label: ENTITY_BLUEPRINTS[hit.kind].label,
          });
        } else {
          eng.selectedId = null;
          eng.draggingEntityId = null;
          callbacksRef.current.onSelectEntity(null);
          lastPanX = sx;
          lastPanY = sy;
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (isTitleRef.current) return;
        const rect = canvas.getBoundingClientRect();
        const sx = ev.clientX - rect.left;
        const sy = ev.clientY - rect.top;
        const tool = activeToolRef.current;

        if (!pointers.has(ev.pointerId)) {
          // Hover ghost preview for mouse users in placement mode
          if (tool !== 'select') {
            const { x: wx } = screenToWorld(sx, sy, eng.camera, eng.width, eng.height);
            const p = computePlacement(tool, wx);
            eng.ghost = { kind: tool, x: p.x, y: p.y, valid: p.valid };
          } else {
            eng.ghost = null;
          }
          return;
        }

        pointers.set(ev.pointerId, { x: sx, y: sy });

        // Pinch-to-zoom with two touches
        if (pointers.size === 2) {
          const pts = Array.from(pointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (lastPinchDist > 10 && dist > 10) {
            const ratio = dist / lastPinchDist;
            eng.camera.zoom *= ratio;
            clampCamera(eng.camera, eng.width, eng.height);
          }
          lastPinchDist = dist;
          movedSinceDown = true;
          return;
        }

        if (eng.draggingEntityId) {
          const ent = eng.entities.find((item) => item.id === eng.draggingEntityId);
          if (ent) {
            const { x: wx } = screenToWorld(sx, sy, eng.camera, eng.width, eng.height);
            const nextX = Math.max(70, Math.min(WORLD_WIDTH - 70, wx + eng.dragOffsetX));
            ent.x = nextX;
            ent.initialX = nextX;
            const gY = getTerrainHeight(nextX);
            const bp = ENTITY_BLUEPRINTS[ent.kind];
            if (ent.kind === 'bridge') {
              ent.y = Math.max(22, gY);
            } else if (bp.waterUnit && gY < SEA_LEVEL - 4) {
              ent.y = SEA_LEVEL - 7;
            } else {
              ent.y = gY;
            }
            ent.initialY = ent.y;
            ent.vx = 0;
            ent.vy = 0;
            ent.angVel = 0;
            if (!eng.waveRunning) {
              ent.angle = 0;
              eng.snapshot = cloneEntities(eng.entities);
            }
            movedSinceDown = true;
          }
          return;
        }

        const dx = sx - lastPanX;
        const dy = sy - lastPanY;
        if (Math.hypot(dx, dy) > 4) {
          movedSinceDown = true;
        }

        if (tool !== 'select') {
          const { x: wx } = screenToWorld(sx, sy, eng.camera, eng.width, eng.height);
          const p = computePlacement(tool, wx);
          eng.ghost = { kind: tool, x: p.x, y: p.y, valid: p.valid };
        }

        if (movedSinceDown && tool === 'select') {
          eng.camera.centerX -= dx / eng.camera.zoom;
          eng.camera.centerY += dy / eng.camera.zoom;
          clampCamera(eng.camera, eng.width, eng.height);
        }
        lastPanX = sx;
        lastPanY = sy;
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (!pointers.has(ev.pointerId)) return;
        const rect = canvas.getBoundingClientRect();
        const sx = ev.clientX - rect.left;
        const sy = ev.clientY - rect.top;
        pointers.delete(ev.pointerId);

        const tool = activeToolRef.current;
        if (tool !== 'select' && !movedSinceDown && pointers.size === 0 && !isTitleRef.current) {
          const { x: wx } = screenToWorld(sx, sy, eng.camera, eng.width, eng.height);
          const p = computePlacement(tool, wx);
          if (p.valid) {
            const newEnt = createEntity(
              tool,
              p.x,
              Math.floor(eng.entities.length % 4),
              p.y
            );
            eng.entities.push(newEnt);
            if (!eng.waveRunning) {
              eng.snapshot = cloneEntities(eng.entities);
            }
            eng.selectedId = newEnt.id;
            callbacksRef.current.onSelectEntity({
              id: newEnt.id,
              label: ENTITY_BLUEPRINTS[newEnt.kind].label,
            });
            emitTelemetry(eng);
          }
        }

        if (pointers.size === 0) {
          eng.draggingEntityId = null;
        }
      };

      const onWheel = (ev: WheelEvent) => {
        if (isTitleRef.current) return;
        ev.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = ev.clientX - rect.left;
        const sy = ev.clientY - rect.top;
        const before = screenToWorld(sx, sy, eng.camera, eng.width, eng.height);
        const factor = ev.deltaY < 0 ? 1.12 : 0.89;
        eng.camera.zoom *= factor;
        clampCamera(eng.camera, eng.width, eng.height);
        const after = screenToWorld(sx, sy, eng.camera, eng.width, eng.height);
        eng.camera.centerX += before.x - after.x;
        eng.camera.centerY += before.y - after.y;
        clampCamera(eng.camera, eng.width, eng.height);
      };

      const onKeyDown = (ev: KeyboardEvent) => {
        if (isTitleRef.current) return;
        if (ev.key === 'Delete' || ev.key === 'Backspace') {
          if (eng.selectedId) {
            eng.entities = eng.entities.filter((e) => e.id !== eng.selectedId);
            if (!eng.waveRunning) eng.snapshot = cloneEntities(eng.entities);
            eng.selectedId = null;
            callbacksRef.current.onSelectEntity(null);
            emitTelemetry(eng);
          }
        } else if (ev.key === 'Escape' && activeToolRef.current !== 'select') {
          callbacksRef.current.onAutoSelectTool();
          eng.ghost = null;
        }
      };

      const onClearFocus = () => {
        pointers.clear();
        eng.draggingEntityId = null;
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('blur', onClearFocus);

      let unmounted = false;
      // Clear ghost when returning to select tool
      const loop = (now: number) => {
        if (unmounted) return;
        if (eng.lastTime === 0) {
          eng.lastTime = now;
        }
        const rawDt = Math.min(0.05, Math.max(0, (now - eng.lastTime) / 1000));
        eng.lastTime = now;

        const paused = isPausedRef.current && !isTitleRef.current;
        if (!paused) {
          eng.visualTime += rawDt;
          const speed = isTitleRef.current ? 1 : simSpeedRef.current;
          eng.accumulator += rawDt * speed;

          // Cap sub-steps per animation frame for smooth Android performance
          let steps = 0;
          while (eng.accumulator >= FIXED_DT && steps < 4) {
            stepWater(eng.water, FIXED_DT);
            const physOut = stepEntitiesAndParticles(
              eng.water,
              eng.entities,
              eng.debris,
              eng.pool,
              FIXED_DT
            );
            if (physOut.cameraShakeAdd > 0) {
              eng.camera.shakeTrauma = Math.min(
                0.85,
                Math.max(eng.camera.shakeTrauma, physOut.cameraShakeAdd)
              );
            }
            for (const sev of physOut.soundEvents) {
              eng.audio.playEvent(sev);
            }
            if (eng.waveRunning) {
              eng.elapsedSimTime += FIXED_DT;
            }
            eng.accumulator -= FIXED_DT;
            steps++;
          }
          if (steps >= 4) eng.accumulator = 0;
        }

        // Smoothly decay camera shake
        eng.camera.shakeTrauma = Math.max(0, eng.camera.shakeTrauma - rawDt * 1.1);

        // Update ghost preview visibility cleanly
        if (activeToolRef.current === 'select') {
          eng.ghost = null;
        }

        // Render frame
        renderScene(ctx, {
          water: eng.water,
          entities: eng.entities,
          debris: eng.debris,
          pool: eng.pool,
          camera: eng.camera,
          width: eng.width,
          height: eng.height,
          dpr: eng.dpr,
          time: eng.visualTime,
          selectedId: eng.selectedId,
          ghostPreview: eng.ghost,
          isTitle: isTitleRef.current,
        });

        // Throttled telemetry & ambience update (~8-10 Hz)
        eng.telemetryTimer += rawDt;
        if (eng.telemetryTimer >= 0.12) {
          eng.telemetryTimer = 0;
          const tel = computeTelemetry(eng.water, eng.entities, eng.elapsedSimTime);
          eng.audio.updateAmbience(
            tel.phase,
            tel.waveHeightM,
            !isTitleRef.current && !paused
          );
          if (!isTitleRef.current) {
            callbacksRef.current.onTelemetry(tel);
          }
        }

        if (!unmounted) {
          rafId = requestAnimationFrame(loop);
        }
      };

      emitTelemetry(eng);
      let rafId = requestAnimationFrame(loop);

      return () => {
        unmounted = true;
        cancelAnimationFrame(rafId);
        ro.disconnect();
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('wheel', onWheel);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('blur', onClearFocus);
        eng.audio.dispose();
      };
    }, []);

    return (
      <div className="relative w-full h-full overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          data-testid="tsunami-canvas"
          className={`block w-full h-full ${
            activeTool !== 'select' && !isTitle ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
          }`}
        />
      </div>
    );
  }
);

SimulationViewport.displayName = 'SimulationViewport';
