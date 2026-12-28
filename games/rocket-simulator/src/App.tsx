import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BuilderOverlay } from './components/BuilderOverlay';
import { FlightHUD } from './components/FlightHUD';
import {
  GuideModal,
  HangarModal,
  MissionsModal,
  PauseModal,
  ResultModal,
  SettingsModal,
} from './components/Modals';
import { OrbitMapModal } from './components/OrbitMapModal';
import { TitleScreen } from './components/TitleScreen';
import { soundManager } from './game/audio';
import { MISSIONS, nextPartUid, PART_MAP } from './game/catalog';
import { analyzeRocket, createInitialFlightState } from './game/physics';
import { SpaceSceneEngine } from './game/sceneEngine';
import {
  loadActiveDesignId,
  loadCompletedMissions,
  loadDesigns,
  loadSettings,
  saveActiveDesignId,
  saveCompletedMissions,
  saveDesigns,
  saveSettings,
} from './game/storage';
import { CameraMode, FlightState, GameScreen, GameSettings, RocketDesign } from './game/types';

type ActiveModal = 'none' | 'hangar' | 'missions' | 'guide' | 'settings' | 'map';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpaceSceneEngine | null>(null);

  const [designs, setDesigns] = useState<RocketDesign[]>(() => loadDesigns());
  const [activeDesignId, setActiveDesignId] = useState<string>(() =>
    loadActiveDesignId(loadDesigns()),
  );
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [completedMissions, setCompletedMissions] = useState<string[]>(() =>
    loadCompletedMissions(),
  );

  const [screen, setScreen] = useState<GameScreen>('title');
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [cameraMode, setCameraMode] = useState<CameraMode>(() => loadSettings().defaultCamera);
  const [hudHidden, setHudHidden] = useState(false);
  const [showMarkers, setShowMarkers] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [missionBanner, setMissionBanner] = useState<string | null>(null);

  const activeDesign = useMemo(
    () => designs.find((d) => d.id === activeDesignId) ?? designs[0],
    [designs, activeDesignId],
  );

  const stats = useMemo(() => analyzeRocket(activeDesign), [activeDesign]);
  const [flight, setFlight] = useState<FlightState>(() =>
    createInitialFlightState(activeDesign, stats),
  );

  // Refs so Three.js engine callbacks stay fresh without recreating WebGLRenderer
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const completedRef = useRef(completedMissions);
  completedRef.current = completedMissions;

  // Sync document.body.dataset.state for accessibility & automation
  useEffect(() => {
    const mapped =
      screen === 'flight'
        ? 'playing'
        : screen === 'result'
          ? 'gameover'
          : screen;
    document.body.dataset.state = mapped;
  }, [screen]);

  // Mount Three.js scene engine once
  useEffect(() => {
    if (!mountRef.current) return;
    let engine: SpaceSceneEngine | null = null;
    try {
      engine = new SpaceSceneEngine(
        mountRef.current,
        activeDesign,
        settings,
        completedMissions,
        {
          onTelemetry: (nextFlight) => {
            setFlight(nextFlight);
          },
          onMissionsUnlocked: (newly, all) => {
            setCompletedMissions(all);
            saveCompletedMissions(all);
            const first = MISSIONS.find((m) => m.id === newly[0]);
            if (first) {
              setMissionBanner(`Misi Selesai: ${first.title}`);
              window.setTimeout(() => {
                setMissionBanner((cur) =>
                  cur === `Misi Selesai: ${first.title}` ? null : cur,
                );
              }, 4200);
            }
          },
          onFlightEnd: (endState) => {
            setFlight(endState);
            window.setTimeout(() => {
              setScreen('result');
            }, 550);
          },
          onRequestPause: () => {
            setScreen((cur) => {
              if (cur === 'flight') {
                engineRef.current?.setScreen('paused');
                return 'paused';
              }
              return cur;
            });
          },
          onCameraChange: (mode) => {
            setCameraMode(mode);
          },
          onWebglError: (msg) => {
            setWebglError(msg);
          },
        },
      );
      engineRef.current = engine;
      soundManager.configure(settings.soundEnabled, settings.volume);

      // Support ?autostart=1 to jump directly into Quick Launch flight
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        engine.setScreen('flight');
        setScreen('flight');
      }
    } catch {
      setWebglError('WebGL tidak tersedia di perangkat atau browser ini.');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push active design changes to Three.js engine
  useEffect(() => {
    engineRef.current?.updateDesign(activeDesign);
    saveActiveDesignId(activeDesign.id);
  }, [activeDesign]);

  // Push settings changes
  useEffect(() => {
    saveSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Title Screen Enter/Space keyboard handshake
  useEffect(() => {
    if (screen !== 'title' || activeModal !== 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startFlight();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const navigateScreen = useCallback((next: GameScreen) => {
    soundManager.unlock();
    soundManager.playClick();
    setActiveModal('none');
    setHudHidden(false);
    setScreen(next);
    engineRef.current?.setScreen(next);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const startFlight = useCallback(() => {
    navigateScreen('flight');
  }, [navigateScreen]);

  const restartFlight = useCallback(() => {
    soundManager.unlock();
    soundManager.playClick();
    setActiveModal('none');
    setHudHidden(false);
    setScreen('flight');
    engineRef.current?.setScreen('flight');
    engineRef.current?.resetFlight();
  }, []);

  const mutateActiveDesign = useCallback(
    (updater: (d: RocketDesign) => RocketDesign) => {
      setDesigns((prev) => {
        const next = prev.map((d) =>
          d.id === activeDesign.id ? { ...updater(d), updatedAt: Date.now() } : d,
        );
        saveDesigns(next);
        return next;
      });
    },
    [activeDesign.id],
  );

  // Smart snap placement so components always attach to physically sensible points
  const handleAddPart = useCallback(
    (partId: string) => {
      const def = PART_MAP[partId];
      if (!def) return;
      soundManager.unlock();
      soundManager.playClick();
      mutateActiveDesign((d) => {
        const parts = [...d.parts];
        const newInst = { uid: nextPartUid(), partId };

        if (def.isRadial) {
          // Replace duplicate radial category of same kind (e.g. one fin size / one landing gear)
          const filtered =
            def.kind === 'fin' || def.kind === 'gear' || def.kind === 'parachute' || def.kind === 'booster'
              ? parts.filter((p) => PART_MAP[p.partId]?.kind !== def.kind)
              : parts;
          return { ...d, parts: [...filtered, newInst] };
        }

        if (def.kind === 'nosecone') {
          const withoutNose = parts.filter((p) => PART_MAP[p.partId]?.kind !== 'nosecone');
          return { ...d, parts: [...withoutNose, newInst] };
        }

        if (def.kind === 'engine') {
          const hasDecoupler = parts.some((p) => PART_MAP[p.partId]?.kind === 'decoupler');
          if (hasDecoupler) {
            const lastDecIdx = parts.reduce(
              (acc, p, i) => (PART_MAP[p.partId]?.kind === 'decoupler' ? i : acc),
              -1,
            );
            parts.splice(lastDecIdx + 1, 0, newInst);
          } else {
            parts.unshift(newInst);
          }
          return { ...d, parts };
        }

        // Tanks, adapters, decouplers, payloads snap cleanly below the nose cone
        const noseIdx = parts.findIndex((p) => PART_MAP[p.partId]?.kind === 'nosecone');
        if (noseIdx >= 0) {
          parts.splice(noseIdx, 0, newInst);
        } else {
          parts.push(newInst);
        }
        return { ...d, parts };
      });
    },
    [mutateActiveDesign],
  );

  const handleRemovePart = useCallback(
    (uid: string) => {
      soundManager.playClick();
      mutateActiveDesign((d) => ({
        ...d,
        parts: d.parts.length > 1 ? d.parts.filter((p) => p.uid !== uid) : d.parts,
      }));
    },
    [mutateActiveDesign],
  );

  const handleDuplicatePart = useCallback(
    (uid: string) => {
      soundManager.playClick();
      mutateActiveDesign((d) => {
        const idx = d.parts.findIndex((p) => p.uid === uid);
        if (idx < 0) return d;
        const copy = { uid: nextPartUid(), partId: d.parts[idx].partId };
        const next = [...d.parts];
        next.splice(idx + 1, 0, copy);
        return { ...d, parts: next };
      });
    },
    [mutateActiveDesign],
  );

  const handleMovePart = useCallback(
    (uid: string, dir: 'up' | 'down') => {
      soundManager.playClick();
      mutateActiveDesign((d) => {
        const idx = d.parts.findIndex((p) => p.uid === uid);
        if (idx < 0) return d;
        const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= d.parts.length) return d;
        const next = [...d.parts];
        const tmp = next[idx];
        next[idx] = next[targetIdx];
        next[targetIdx] = tmp;
        return { ...d, parts: next };
      });
    },
    [mutateActiveDesign],
  );

  const handleReplacePart = useCallback(
    (uid: string, newPartId: string) => {
      soundManager.playClick();
      mutateActiveDesign((d) => ({
        ...d,
        parts: d.parts.map((p) => (p.uid === uid ? { ...p, partId: newPartId } : p)),
      }));
    },
    [mutateActiveDesign],
  );

  const handleSaveNewDesign = useCallback(
    (name: string) => {
      const id = `custom_${Date.now().toString(36)}`;
      const copy: RocketDesign = {
        ...activeDesign,
        id,
        name,
        updatedAt: Date.now(),
        parts: activeDesign.parts.map((p) => ({ ...p, uid: nextPartUid() })),
      };
      setDesigns((prev) => {
        const next = [copy, ...prev];
        saveDesigns(next);
        return next;
      });
      setActiveDesignId(id);
      saveActiveDesignId(id);
      soundManager.playClick();
    },
    [activeDesign],
  );

  const handleDuplicateDesign = useCallback((id: string) => {
    setDesigns((prev) => {
      const src = prev.find((d) => d.id === id);
      if (!src) return prev;
      const copy: RocketDesign = {
        ...src,
        id: `copy_${Date.now().toString(36)}`,
        name: `${src.name} (Salinan)`,
        updatedAt: Date.now(),
        parts: src.parts.map((p) => ({ ...p, uid: nextPartUid() })),
      };
      const next = [copy, ...prev];
      saveDesigns(next);
      return next;
    });
    soundManager.playClick();
  }, []);

  const handleDeleteDesign = useCallback(
    (id: string) => {
      setDesigns((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((d) => d.id !== id);
        saveDesigns(next);
        if (activeDesignId === id && next[0]) {
          setActiveDesignId(next[0].id);
          saveActiveDesignId(next[0].id);
        }
        return next;
      });
      soundManager.playClick();
    },
    [activeDesignId],
  );

  const handleLoadDesign = useCallback((id: string) => {
    setActiveDesignId(id);
    saveActiveDesignId(id);
    setActiveModal('none');
    soundManager.playClick();
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050914]">
      {/* Isolated WebGL canvas mount point */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full z-0" />

      {/* Graceful WebGL fallback */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950 text-center">
          <div className="hud-panel rounded-2xl p-6 max-w-md space-y-3">
            <h1 className="font-display font-bold text-xl text-white">Grafis 3D Tidak Tersedia</h1>
            <p className="text-sm text-slate-300">{webglError}</p>
            <p className="text-xs text-slate-400">
              Pastikan Google Chrome terbaru dan akselerasi perangkat keras (WebGL) dalam kondisi aktif.
            </p>
          </div>
        </div>
      )}

      {/* Mission unlocked subtle banner */}
      {missionBanner && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 hud-panel border-emerald-400/60 px-4 py-2 rounded-lg text-sm font-display font-semibold text-emerald-300 pointer-events-none">
          {missionBanner}
        </div>
      )}

      {/* Screens */}
      {screen === 'title' && (
        <TitleScreen
          onQuickLaunch={startFlight}
          onOpenBuilder={() => navigateScreen('builder')}
          onOpenHangar={() => {
            soundManager.unlock();
            soundManager.playClick();
            setActiveModal('hangar');
          }}
          onOpenMissions={() => {
            soundManager.unlock();
            soundManager.playClick();
            setActiveModal('missions');
          }}
          onOpenGuide={() => {
            soundManager.unlock();
            soundManager.playClick();
            setActiveModal('guide');
          }}
          onOpenSettings={() => {
            soundManager.unlock();
            soundManager.playClick();
            setActiveModal('settings');
          }}
          completedCount={completedMissions.length}
          totalMissions={MISSIONS.length}
        />
      )}

      {screen === 'builder' && (
        <BuilderOverlay
          design={activeDesign}
          stats={stats}
          completedMissions={completedMissions}
          showMarkers={showMarkers}
          onToggleMarkers={() => {
            const next = !showMarkers;
            setShowMarkers(next);
            engineRef.current?.setShowMarkers(next);
          }}
          onBackTitle={() => navigateScreen('title')}
          onLaunch={startFlight}
          onRename={(name) => mutateActiveDesign((d) => ({ ...d, name }))}
          onAddPart={handleAddPart}
          onRemovePart={handleRemovePart}
          onDuplicatePart={handleDuplicatePart}
          onMovePart={handleMovePart}
          onReplacePart={handleReplacePart}
          onSetColors={(primaryColor, accentColor) =>
            mutateActiveDesign((d) => ({ ...d, primaryColor, accentColor }))
          }
          onSaveDesign={() => saveDesigns(designs)}
        />
      )}

      {screen === 'flight' && (
        <FlightHUD
          flight={flight}
          stats={stats}
          cameraMode={cameraMode}
          hudHidden={hudHidden}
          onToggleHud={() => setHudHidden((v) => !v)}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onOpenMap={() => setActiveModal('map')}
          onPause={() => navigateScreen('paused')}
          onIgnite={() => engineRef.current?.triggerIgnite()}
          onStage={() => engineRef.current?.triggerStage()}
          onParachute={() => engineRef.current?.triggerParachute()}
          onThrottleStep={(delta) =>
            engineRef.current?.setThrottleAbsolute(flight.throttle + delta)
          }
          onSteerHold={(v) => engineRef.current?.setTouchSteer(v)}
          onThrottleHold={(v) => engineRef.current?.setTouchThrottleDelta(v)}
          onRestart={restartFlight}
        />
      )}

      {/* Status Modals */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => {
            setScreen('flight');
            engineRef.current?.setScreen('flight');
          }}
          onRestart={restartFlight}
          onBuilder={() => navigateScreen('builder')}
          onTitle={() => navigateScreen('title')}
        />
      )}

      {screen === 'result' && (
        <ResultModal
          flight={flight}
          onRestart={restartFlight}
          onBuilder={() => navigateScreen('builder')}
          onTitle={() => navigateScreen('title')}
        />
      )}

      {/* Utility Modals */}
      {activeModal === 'hangar' && (
        <HangarModal
          designs={designs}
          activeDesignId={activeDesign.id}
          onLoad={handleLoadDesign}
          onDuplicate={handleDuplicateDesign}
          onDelete={handleDeleteDesign}
          onSaveNew={handleSaveNewDesign}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'missions' && (
        <MissionsModal
          completedIds={completedMissions}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'guide' && <GuideModal onClose={() => setActiveModal('none')} />}
      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'map' && (
        <OrbitMapModal flight={flight} onClose={() => setActiveModal('none')} />
      )}
    </div>
  );
}
