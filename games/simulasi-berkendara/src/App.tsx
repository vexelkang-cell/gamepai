import { useEffect, useRef, useState } from 'react';
import { DrivingGameEngine } from './game/engine';
import { getNextLessonId, loadProgress } from './game/lessons';
import type { HudSnapshot, LessonId, LessonProgressRecord, UserSettings } from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { DrivingHUD } from './components/DrivingHUD';
import { LessonDrawer } from './components/LessonDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { EvaluationModal, PauseModal } from './components/EvaluationModal';

const DEFAULT_SETTINGS: UserSettings = {
  audioEnabled: true,
  buttonScale: 'medium',
  mirrorsVisible: true,
  steerSensitivity: 1.0,
  autoReverseCam: true,
};

const SETTINGS_KEY = 'vexel_drive_school_settings_v1';

function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DrivingGameEngine | null>(null);

  const [snap, setSnap] = useState<HudSnapshot>({
    screen: 'title',
    lessonId: 'free',
    lessonTitle: 'Jelajah Bebas',
    speedKmh: 0,
    rpm: 0,
    fuel: 86,
    gear: 'P',
    engineOn: false,
    handbrake: true,
    signal: 'off',
    blinkOn: false,
    headlights: false,
    braking: false,
    cameraMode: 'cockpit',
    speedLimitKmh: 40,
    rearDistanceM: 10,
    frontDistanceM: 10,
    collisions: 0,
    elapsedSec: 0,
    objectives: [],
    instructorMessage: 'Selamat datang di Vexel Drive School 3D.',
    instructorTone: 'info',
    parkingPreview: null,
    targetDistanceM: null,
    targetDirectionDeg: null,
    redLightAhead: false,
    evaluation: null,
  });

  const [lessonsOpen, setLessonsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [progress, setProgress] = useState<Partial<Record<LessonId, LessonProgressRecord>>>(() =>
    loadProgress()
  );

  // Mount Three.js engine ONCE in isolated container div
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new DrivingGameEngine(container, (next) => {
      setSnap(next);
      if (next.screen === 'gameover') {
        setProgress(loadProgress());
      }
    });
    engine.setSettings(loadSettings());
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = (next: UserSettings) => {
    setSettings(next);
    engineRef.current?.setSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleSelectLesson = (id: LessonId) => {
    setLessonsOpen(false);
    setSettingsOpen(false);
    engineRef.current?.startLesson(id);
  };

  const nextLessonId = snap.evaluation ? getNextLessonId(snap.evaluation.lessonId) : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Title Screen */}
      {snap.screen === 'title' && (
        <TitleScreen
          onStart={() => engineRef.current?.startLesson('free')}
          onOpenLessons={() => setLessonsOpen(true)}
        />
      )}

      {/* Active First-Person Driving HUD */}
      {snap.screen === 'playing' && (
        <DrivingHUD
          snap={snap}
          buttonScale={settings.buttonScale}
          audioEnabled={settings.audioEnabled}
          onSetTouch={(field, val) => engineRef.current?.setTouchInput(field, val)}
          onToggleEngine={() => engineRef.current?.toggleEngine()}
          onSetGear={(g) => engineRef.current?.setGear(g)}
          onToggleHandbrake={() => engineRef.current?.toggleHandbrake()}
          onSetSignal={(m) => engineRef.current?.setSignal(m)}
          onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
          onCycleCamera={() => engineRef.current?.cycleCameraMode()}
          onToggleAudio={() =>
            handleUpdateSettings({ ...settings, audioEnabled: !settings.audioEnabled })
          }
          onOpenLessons={() => setLessonsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onPause={() => engineRef.current?.setScreen('paused')}
          onHornPulse={(down) => engineRef.current?.triggerHornPulse(down)}
        />
      )}

      {/* Pause Modal */}
      {snap.screen === 'paused' && (
        <PauseModal
          lessonTitle={snap.lessonTitle}
          onResume={() => engineRef.current?.setScreen('playing')}
          onRestart={() => engineRef.current?.restartLesson()}
          onOpenLessons={() => {
            engineRef.current?.setScreen('playing');
            setLessonsOpen(true);
          }}
          onReturnTitle={() => engineRef.current?.setScreen('title')}
        />
      )}

      {/* Lesson Result / Evaluation Modal */}
      {snap.screen === 'gameover' && snap.evaluation && (
        <EvaluationModal
          evaluation={snap.evaluation}
          hasNext={Boolean(nextLessonId)}
          onRetry={() => engineRef.current?.restartLesson()}
          onNext={() => {
            if (nextLessonId) handleSelectLesson(nextLessonId);
          }}
          onFreeDrive={() => handleSelectLesson('free')}
        />
      )}

      {/* Collapsible Lesson Selector Drawer */}
      <LessonDrawer
        open={lessonsOpen}
        currentLessonId={snap.lessonId}
        progress={progress}
        onSelect={handleSelectLesson}
        onClose={() => setLessonsOpen(false)}
      />

      {/* Collapsible Settings Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        cameraMode={snap.cameraMode}
        onUpdateSettings={handleUpdateSettings}
        onSetCamera={(m) => engineRef.current?.setCameraMode(m)}
        onResetCar={() => engineRef.current?.restartLesson()}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
