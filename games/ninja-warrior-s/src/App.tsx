import { useCallback, useEffect, useRef, useState } from 'react';
import { MobileControls } from './components/MobileControls';
import {
  LevelSelectModal,
  PauseModal,
  SettingsModal,
  SplashModal,
  VictoryModal,
} from './components/Modals';
import { PlayingHud } from './components/PlayingHud';
import { TitleOverlay } from './components/TitleOverlay';
import { NinjaGameEngine } from './game/engine';
import { createDefaultSaveData, loadSaveData } from './game/storage';
import type { GameSettings, HudSnapshot, SaveData } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  levelId: 1,
  elapsed: 0,
  progress: 0,
  checkpointIndex: 0,
  totalCheckpoints: 2,
  canGrabHint: 'none',
  isGrabbing: false,
  isSprinting: false,
  lastObstacleLabel: '',
  bannerText: '',
  bannerId: 0,
  medal: 'none',
  bestTime: null,
  isNewRecord: false,
  falls: 0,
  nextLevelUnlocked: false,
  hasNextLevel: true,
  speed: 0,
};

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NinjaGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [saveData, setSaveData] = useState<SaveData>(() =>
    typeof window !== 'undefined' ? loadSaveData() : createDefaultSaveData()
  );
  const [selectedLevelId, setSelectedLevelId] = useState(1);
  const [openModal, setOpenModal] = useState<'none' | 'levels' | 'settings'>('none');
  const [contextLost, setContextLost] = useState(false);
  const [isTouchLayout, setIsTouchLayout] = useState(false);
  const [visibleBanner, setVisibleBanner] = useState<{ text: string; id: number }>({
    text: '',
    id: 0,
  });

  // Detect touch devices or narrow screens for mobile virtual controls
  useEffect(() => {
    const evaluate = () => {
      const hasTouch =
        'ontouchstart' in window || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0);
      setIsTouchLayout(Boolean(hasTouch || window.innerWidth <= 1024));
    };
    evaluate();
    window.addEventListener('resize', evaluate);
    return () => window.removeEventListener('resize', evaluate);
  }, []);

  // Auto-hide obstacle/checkpoint banner after 1.9 seconds
  useEffect(() => {
    if (!hud.bannerText || hud.bannerId === 0) return;
    setVisibleBanner({ text: hud.bannerText, id: hud.bannerId });
    const t = window.setTimeout(() => {
      setVisibleBanner((prev) => (prev.id === hud.bannerId ? { text: '', id: 0 } : prev));
    }, 1900);
    return () => window.clearTimeout(t);
  }, [hud.bannerId, hud.bannerText]);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setOpenModal('none');
    setHud((cur) => {
      if (cur.phase === 'playing') engine.setPaused(true);
      else if (cur.phase === 'paused') engine.setPaused(false);
      return cur;
    });
  }, []);

  // Mount Three.js engine once in isolated container
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new NinjaGameEngine(host, {
      onHudUpdate: (snap) => setHud(snap),
      onSaveUpdate: (save) => setSaveData(save),
      onTogglePauseKey: () => {
        setOpenModal('none');
        engine.setPaused(true);
      },
      onContextLost: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;

    // Support ?autostart=1 for instant gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const lv = Number(params.get('level')) || 1;
      setSelectedLevelId(lv);
      engine.startGame(lv);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts for Title / Splash / Victory modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (openModal !== 'none') {
        if (e.code === 'Escape') {
          setOpenModal('none');
        }
        return;
      }
      if (hud.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        engineRef.current?.startGame(selectedLevelId);
      } else if (hud.phase === 'splashed' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.restartFromCheckpoint();
      } else if (hud.phase === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        engineRef.current?.setPaused(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase, openModal, selectedLevelId]);

  const handleStart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setOpenModal('none');
    engineRef.current?.startGame(selectedLevelId);
  }, [selectedLevelId]);

  const handleSelectLevel = useCallback((levelId: number) => {
    setSelectedLevelId(levelId);
    setOpenModal('none');
    engineRef.current?.startGame(levelId);
  }, []);

  const handleSettingsChange = useCallback((partial: Partial<GameSettings>) => {
    engineRef.current?.updateSettings(partial);
  }, []);

  const handleResetProgress = useCallback(() => {
    engineRef.current?.resetProgress();
    setSelectedLevelId(1);
  }, []);

  const handleTouchJoystick = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchJoystick(x, y);
  }, []);
  const handleTouchJump = useCallback((down: boolean) => {
    engineRef.current?.setTouchJump(down);
  }, []);
  const handleTouchSprint = useCallback((active: boolean) => {
    engineRef.current?.setTouchSprint(active);
  }, []);
  const handleTouchGrab = useCallback((active: boolean) => {
    engineRef.current?.setTouchGrab(active);
  }, []);
  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCameraMode();
  }, []);

  const muted = !saveData.settings.sfxEnabled && !saveData.settings.musicEnabled;
  const displayHud: HudSnapshot = {
    ...hud,
    bannerText: visibleBanner.text,
    bannerId: visibleBanner.id,
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-sky-900 select-none">
      {/* Dedicated Isolated WebGL Canvas Host */}
      <div
        ref={canvasHostRef}
        data-testid="game-canvas"
        className="absolute inset-0 w-full h-full"
      />

      {/* WebGL Context Lost Safety Notice */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-6 text-center">
          <div className="hud-panel rounded-2xl p-6 max-w-sm">
            <h2 className="font-display text-3xl font-bold text-white">Koneksi Grafis Terputus</h2>
            <p className="text-sm text-slate-300 mt-2">
              Sedang memulihkan tampilan 3D arena...
            </p>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {hud.phase === 'title' && openModal === 'none' && (
        <TitleOverlay
          selectedLevelId={selectedLevelId}
          saveData={saveData}
          onStart={handleStart}
          onOpenLevels={() => setOpenModal('levels')}
          onOpenSettings={() => setOpenModal('settings')}
        />
      )}

      {/* Playing HUD */}
      {hud.phase === 'playing' && (
        <PlayingHud
          hud={displayHud}
          muted={muted}
          onPause={handleTogglePause}
          onToggleMute={() => engineRef.current?.toggleMuteAll()}
          onCycleCamera={() => engineRef.current?.cycleCameraMode()}
        />
      )}

      {/* Mobile / Tablet Virtual Touch Controls */}
      <MobileControls
        visible={hud.phase === 'playing' && isTouchLayout && openModal === 'none'}
        canGrabHint={hud.canGrabHint}
        isGrabbing={hud.isGrabbing}
        onJoystick={handleTouchJoystick}
        onJump={handleTouchJump}
        onSprint={handleTouchSprint}
        onGrab={handleTouchGrab}
        onCycleCamera={handleCycleCamera}
      />

      {/* Paused Modal */}
      {hud.phase === 'paused' && openModal === 'none' && (
        <PauseModal
          hud={hud}
          onResume={() => engineRef.current?.setPaused(false)}
          onRestartCheckpoint={() => engineRef.current?.restartFromCheckpoint()}
          onRestartLevel={() => engineRef.current?.restartLevelFromStart()}
          onOpenLevels={() => setOpenModal('levels')}
          onOpenSettings={() => setOpenModal('settings')}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Water Splash Failure Modal */}
      {hud.phase === 'splashed' && openModal === 'none' && (
        <SplashModal
          hud={hud}
          onRetryCheckpoint={() => engineRef.current?.restartFromCheckpoint()}
          onRestartLevel={() => engineRef.current?.restartLevelFromStart()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Victory Celebration Modal with Confetti */}
      {hud.phase === 'victory' && openModal === 'none' && (
        <VictoryModal
          hud={hud}
          onNextLevel={() => {
            const nextId = Math.min(3, hud.levelId + 1);
            setSelectedLevelId(nextId);
            engineRef.current?.startGame(nextId);
          }}
          onReplay={() => engineRef.current?.restartLevelFromStart()}
          onOpenLevels={() => setOpenModal('levels')}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Level Select Modal */}
      {openModal === 'levels' && (
        <LevelSelectModal
          saveData={saveData}
          selectedLevelId={selectedLevelId}
          onSelect={handleSelectLevel}
          onClose={() => setOpenModal('none')}
        />
      )}

      {/* Settings Modal */}
      {openModal === 'settings' && (
        <SettingsModal
          settings={saveData.settings}
          onChange={handleSettingsChange}
          onResetProgress={handleResetProgress}
          onClose={() => setOpenModal('none')}
        />
      )}
    </main>
  );
}
