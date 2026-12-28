import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Camera, Hand, Zap } from 'lucide-react';
import { clampJoystickAnchor, computeJoystickVector } from '../game/joystick';

interface MobileControlsProps {
  visible: boolean;
  canGrabHint: 'none' | 'bar' | 'wall';
  isGrabbing: boolean;
  onJoystick: (x: number, y: number) => void;
  onJump: (down: boolean) => void;
  onSprint: (active: boolean) => void;
  onGrab: (active: boolean) => void;
  onCycleCamera: () => void;
}

const JOY_MAX_RADIUS = 48;
const JOY_RING_RADIUS = 56;
const JOY_DEADZONE = 0.08;

export function MobileControls({
  visible,
  canGrabHint,
  isGrabbing,
  onJoystick,
  onJump,
  onSprint,
  onGrab,
  onCycleCamera,
}: MobileControlsProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);

  // Per-control pointer IDs so joystick & buttons work simultaneously without conflicts
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const jumpPointerId = useRef<number | null>(null);
  const sprintPointerId = useRef<number | null>(null);
  const grabPointerId = useRef<number | null>(null);

  const [joyActive, setJoyActive] = useState(false);
  const [joyBasePos, setJoyBasePos] = useState<{ x: number; y: number }>({ x: 84, y: 180 });
  const [jumpDown, setJumpDown] = useState(false);
  const [sprintDown, setSprintDown] = useState(false);
  const [grabDown, setGrabDown] = useState(false);

  // Always keep latest callbacks in refs so window listeners never go stale
  const cbRef = useRef({ onJoystick, onJump, onSprint, onGrab });
  cbRef.current = { onJoystick, onJump, onSprint, onGrab };

  const resetJoystick = useCallback(() => {
    joyPointerId.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (zoneRef.current) {
      zoneRef.current.dataset.joyActive = 'false';
      zoneRef.current.dataset.joyX = '0';
      zoneRef.current.dataset.joyY = '0';
    }
    setJoyActive(false);
    cbRef.current.onJoystick(0, 0);
  }, []);

  const resetAllControls = useCallback(() => {
    resetJoystick();
    if (jumpPointerId.current !== null) {
      jumpPointerId.current = null;
    }
    if (sprintPointerId.current !== null) {
      sprintPointerId.current = null;
    }
    if (grabPointerId.current !== null) {
      grabPointerId.current = null;
    }
    setJumpDown(false);
    setSprintDown(false);
    setGrabDown(false);
    cbRef.current.onJump(false);
    cbRef.current.onSprint(false);
    cbRef.current.onGrab(false);
  }, [resetJoystick]);

  // Reset every active pointer immediately when controls hide (pause/splash/victory/modal)
  useEffect(() => {
    if (!visible) {
      resetAllControls();
    }
  }, [visible, resetAllControls]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      resetAllControls();
    };
  }, [resetAllControls]);

  // Window-level pointer tracking guarantees smooth dragging outside the zone
  // and bulletproof release even on multi-touch, OS interruptions, or lost capture.
  useEffect(() => {
    if (!visible) return;

    const handleWindowMove = (e: PointerEvent) => {
      if (joyPointerId.current !== e.pointerId) return;
      const dx = e.clientX - joyOrigin.current.x;
      const dy = e.clientY - joyOrigin.current.y;
      const vec = computeJoystickVector(dx, dy, JOY_MAX_RADIUS, JOY_DEADZONE);

      if (knobRef.current) {
        knobRef.current.style.transform = `translate3d(${vec.knobX.toFixed(1)}px, ${vec.knobY.toFixed(1)}px, 0px)`;
      }
      if (zoneRef.current) {
        zoneRef.current.dataset.joyX = vec.x.toFixed(2);
        zoneRef.current.dataset.joyY = vec.y.toFixed(2);
      }
      cbRef.current.onJoystick(vec.x, vec.y);
    };

    const handleWindowEnd = (e: PointerEvent) => {
      if (joyPointerId.current === e.pointerId) {
        resetJoystick();
      }
      if (jumpPointerId.current === e.pointerId) {
        jumpPointerId.current = null;
        setJumpDown(false);
        cbRef.current.onJump(false);
      }
      if (sprintPointerId.current === e.pointerId) {
        sprintPointerId.current = null;
        setSprintDown(false);
        cbRef.current.onSprint(false);
      }
      if (grabPointerId.current === e.pointerId) {
        grabPointerId.current = null;
        setGrabDown(false);
        cbRef.current.onGrab(false);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) resetAllControls();
    };

    window.addEventListener('pointermove', handleWindowMove, { passive: true });
    window.addEventListener('pointerup', handleWindowEnd);
    window.addEventListener('pointercancel', handleWindowEnd);
    window.addEventListener('blur', resetAllControls);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowEnd);
      window.removeEventListener('pointercancel', handleWindowEnd);
      window.removeEventListener('blur', resetAllControls);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [visible, resetJoystick, resetAllControls]);

  if (!visible) return null;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    // Ignore right-click on desktop mouse
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    const zone = zoneRef.current;
    const rect = zone?.getBoundingClientRect();
    const localX = rect ? e.clientX - rect.left : 84;
    const localY = rect ? e.clientY - rect.top : 160;
    const anchored = rect
      ? clampJoystickAnchor(localX, localY, rect.width, rect.height, JOY_RING_RADIUS)
      : { x: localX, y: localY };

    joyPointerId.current = e.pointerId;
    // Keep logical origin at the exact initial touch point so joystick feels responsive immediately
    joyOrigin.current = { x: e.clientX, y: e.clientY };

    setJoyBasePos(anchored);
    setJoyActive(true);
    if (baseRef.current) {
      baseRef.current.style.left = `${anchored.x}px`;
      baseRef.current.style.top = `${anchored.y}px`;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (zone) {
      zone.dataset.joyActive = 'true';
      zone.dataset.joyX = '0';
      zone.dataset.joyY = '0';
    }
    cbRef.current.onJoystick(0, 0);
  };

  const grabHighlight = canGrabHint !== 'none' || isGrabbing;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 select-none touch-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left-Bottom Floating Flexible Virtual Joystick Zone */}
      <div
        ref={zoneRef}
        data-testid="virtual-joystick"
        data-joy-active="false"
        data-joy-x="0"
        data-joy-y="0"
        onPointerDown={handleJoyDown}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Joystick Gerak"
        role="application"
        className="pointer-events-auto absolute bottom-0 left-0 w-[46vw] max-w-[320px] h-[52vh] max-h-[280px] touch-none"
        style={{ WebkitTapHighlightColor: 'transparent' }}
      >
        {/* Subtle rest guide ring when idle */}
        {!joyActive && (
          <div
            className="pointer-events-none absolute left-6 bottom-8 w-24 h-24 rounded-full border-2 border-white/40 flex items-center justify-center"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.24)' }}
          >
            <div className="w-10 h-10 rounded-full border border-white/50 bg-white/30" />
          </div>
        )}

        {/* Active dynamic joystick anchored cleanly at initial touch */}
        <div
          ref={baseRef}
          aria-hidden="true"
          className="pointer-events-none absolute w-28 h-28 -ml-14 -mt-14 rounded-full border-2 border-white/70 flex items-center justify-center transition-opacity duration-75"
          style={{
            left: joyBasePos.x,
            top: joyBasePos.y,
            opacity: joyActive ? 1 : 0,
            backgroundColor: 'rgba(15, 23, 42, 0.34)',
          }}
        >
          <div
            ref={knobRef}
            className="w-12 h-12 rounded-full bg-white/85 border-2 border-sky-300 shadow-lg will-change-transform"
            style={{ transform: 'translate3d(0px, 0px, 0px)' }}
          />
        </div>
      </div>

      {/* Right-Bottom Action Cluster: Jump (Big), Sprint, Grab, Optional Camera */}
      <div className="pointer-events-none absolute right-4 bottom-5 sm:right-6 sm:bottom-6 flex flex-col items-end gap-2.5">
        {/* Camera switch button */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Ganti Sudut Kamera"
          onClick={(e) => {
            e.currentTarget.blur();
            onCycleCamera();
          }}
          className="pointer-events-auto btn-athletic w-11 h-11 rounded-full flex items-center justify-center border border-white/35 text-white cursor-pointer"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.56)' }}
        >
          <Camera className="w-5 h-5" />
        </button>

        {/* Secondary row: Sprint & Grab */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Berlari Cepat"
            onPointerDown={(e) => {
              if (sprintPointerId.current !== null) return;
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              sprintPointerId.current = e.pointerId;
              setSprintDown(true);
              cbRef.current.onSprint(true);
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full flex flex-col items-center justify-center border-2 text-white font-display font-bold text-xs tracking-wide transition-transform touch-none cursor-pointer"
            style={{
              backgroundColor: sprintDown
                ? 'rgba(245, 158, 11, 0.92)'
                : 'rgba(15, 23, 42, 0.58)',
              borderColor: sprintDown ? '#fef08a' : 'rgba(255,255,255,0.4)',
              transform: sprintDown ? 'scale(0.92)' : 'scale(1)',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            <Zap className="w-5 h-5" />
            <span>LARI</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Berpegangan"
            onPointerDown={(e) => {
              if (grabPointerId.current !== null) return;
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              grabPointerId.current = e.pointerId;
              setGrabDown(true);
              cbRef.current.onGrab(true);
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="pointer-events-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full flex flex-col items-center justify-center border-2 text-white font-display font-bold text-xs tracking-wide transition-transform touch-none cursor-pointer"
            style={{
              backgroundColor: grabDown
                ? 'rgba(16, 185, 129, 0.92)'
                : grabHighlight
                ? 'rgba(234, 179, 8, 0.85)'
                : 'rgba(15, 23, 42, 0.58)',
              borderColor: grabHighlight ? '#fef08a' : 'rgba(255,255,255,0.4)',
              transform: grabDown ? 'scale(0.92)' : 'scale(1)',
              WebkitTapHighlightColor: 'transparent',
            }}
          >
            <Hand className="w-5 h-5" />
            <span>PEGANG</span>
          </button>
        </div>

        {/* Large primary JUMP button */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Melompat"
          onPointerDown={(e) => {
            if (jumpPointerId.current !== null) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            jumpPointerId.current = e.pointerId;
            setJumpDown(true);
            cbRef.current.onJump(true);
          }}
          onContextMenu={(e) => e.preventDefault()}
          className="pointer-events-auto w-20 h-20 sm:w-24 sm:h-24 rounded-full flex flex-col items-center justify-center border-3 text-white font-display font-extrabold text-sm sm:text-base tracking-wide shadow-[0_6px_20px_rgba(220,38,38,0.45)] transition-transform touch-none cursor-pointer"
          style={{
            backgroundColor: jumpDown
              ? 'rgba(185, 28, 28, 0.95)'
              : 'rgba(220, 38, 38, 0.84)',
            borderColor: jumpDown ? '#ffffff' : '#fde047',
            transform: jumpDown ? 'scale(0.91)' : 'scale(1)',
            WebkitTapHighlightColor: 'transparent',
          }}
        >
          <ArrowUp className="w-8 h-8 stroke-[3]" />
          <span>LOMPAT</span>
        </button>
      </div>
    </div>
  );
}
