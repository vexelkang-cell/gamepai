import { useEffect, useRef, useState } from 'react';
import { VexelPingPongEngine } from './game/engine';
import {
  AI_NAMES,
  Difficulty,
  GameSnapshot,
  MatchFormat,
} from './game/types';
import { createInitialMatchScore } from './game/scoring';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHUD } from './components/GameHUD';
import { MatchOverModal, PauseModal, SettingsModal } from './components/GameModals';

const INITIAL_SNAPSHOT: GameSnapshot = {
  screen: 'title',
  phase: 'serve_wait_player',
  difficulty: 'medium',
  bestOf: 3,
  score: createInitialMatchScore(3),
  soundEnabled: true,
  showGuides: true,
  shotCallout: null,
  pointBanner: null,
  aiName: AI_NAMES.medium,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<VexelPingPongEngine | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new VexelPingPongEngine(canvas, (nextSnap) => {
      setSnapshot(nextSnap);
    });
    engineRef.current = engine;
    engine.start();

    // Allow ?autostart=1 to jump directly into active gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewMatch(undefined, undefined, false);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    setSettingsOpen(false);
    engineRef.current?.startNewMatch(snapshot.difficulty, snapshot.bestOf);
  };

  const handleSelectDifficulty = (d: Difficulty) => {
    engineRef.current?.setDifficulty(d);
  };

  const handleSelectBestOf = (f: MatchFormat) => {
    engineRef.current?.setBestOf(f);
  };

  const handlePause = () => {
    setSettingsOpen(false);
    engineRef.current?.pause();
  };

  const handleResume = () => {
    setSettingsOpen(false);
    engineRef.current?.resume();
  };

  const handleOpenSettings = () => {
    if (snapshot.screen === 'playing') {
      engineRef.current?.pause();
    }
    setSettingsOpen(true);
  };

  const handleCloseSettings = () => {
    setSettingsOpen(false);
    if (snapshot.screen === 'paused') {
      engineRef.current?.resume();
    }
  };

  const handleRestart = () => {
    setSettingsOpen(false);
    engineRef.current?.startNewMatch(snapshot.difficulty, snapshot.bestOf);
  };

  const handleReturnTitle = () => {
    setSettingsOpen(false);
    engineRef.current?.returnToTitle();
  };

  const handleToggleSound = () => {
    engineRef.current?.toggleSound();
  };

  const handleToggleGuides = () => {
    engineRef.current?.setShowGuides(!snapshot.showGuides);
  };

  const handleQuickServe = () => {
    engineRef.current?.triggerQuickServe();
  };

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#08111E] select-none">
      {/* Full-viewport isolated Canvas2D simulation */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className="w-full h-full block"
      />

      {/* Title Screen */}
      {snapshot.screen === 'title' && (
        <TitleOverlay
          difficulty={snapshot.difficulty}
          bestOf={snapshot.bestOf}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectBestOf={handleSelectBestOf}
          onStart={handleStart}
        />
      )}

      {/* Active Gameplay HUD */}
      {(snapshot.screen === 'playing' || snapshot.screen === 'paused') && (
        <GameHUD
          snapshot={snapshot}
          onPause={handlePause}
          onOpenSettings={handleOpenSettings}
          onToggleSound={handleToggleSound}
          onQuickServe={handleQuickServe}
        />
      )}

      {/* Pause Modal */}
      {snapshot.screen === 'paused' && !settingsOpen && (
        <PauseModal
          onResume={handleResume}
          onRestart={handleRestart}
          onOpenSettings={() => setSettingsOpen(true)}
          onTitle={handleReturnTitle}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          snapshot={snapshot}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectBestOf={handleSelectBestOf}
          onToggleSound={handleToggleSound}
          onToggleGuides={handleToggleGuides}
          onClose={handleCloseSettings}
          onRestartWithSettings={handleRestart}
        />
      )}

      {/* Match Over Modal */}
      {snapshot.screen === 'gameover' && (
        <MatchOverModal
          snapshot={snapshot}
          onPlayAgain={handleRestart}
          onTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}
