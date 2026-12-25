import { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Lock,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DualJoysticks } from './components/DualJoysticks';
import { ExportAndroidModal } from './components/ExportAndroidModal';
import { GameHud } from './components/GameHud';
import { GameMenuModal } from './components/GameMenuModal';
import { StiltwoodEngine } from './game/engine';
import { STAGE_META } from './game/stages';
import { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  stageIndex: 0,
  stageName: STAGE_META[0].name,
  stageSubtitle: STAGE_META[0].subtitle,
  isEndless: false,
  isMoon: false,
  isJungle: false,
  distance: 0,
  bestDistance: 0,
  acorns: 0,
  totalAcorns: 0,
  progress: 0,
  checkpointReached: false,
  hasCheckpoint: false,
  muted: false,
  stepCount: 0,
  wipeoutReason: null,
  toastText: null,
  toastKey: 0,
  skinId: 'goat',
  musicTrack: 'auto',
  controlMode: 'sticks',
  moonUnlocked: false,
  leftStickActive: false,
  rightStickActive: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StiltwoodEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [androidModalOpen, setAndroidModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuInitialTab, setMenuInitialTab] = useState<'worlds' | 'skins' | 'music' | 'moon'>('worlds');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new StiltwoodEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const openMenu = (tab: 'worlds' | 'skins' | 'music' | 'moon' = 'worlds') => {
    setMenuInitialTab(tab);
    setMenuOpen(true);
    if (hud.phase === 'playing') {
      engineRef.current?.togglePause();
    }
  };

  const wipeoutLabel =
    hud.wipeoutReason === 'croc'
      ? 'Chomped!'
      : hud.wipeoutReason === 'water'
      ? 'Splash'
      : hud.wipeoutReason === 'bonk'
      ? 'Bonked'
      : hud.wipeoutReason === 'fall'
      ? 'Dropped'
      : 'Tumbled';

  const collectibleName = hud.isMoon ? 'stars' : hud.isJungle ? 'mangos' : 'acorns';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#1E352F] select-none touch-none">
      {/* Isolated 60fps simulation canvas */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="Stiltwood game canvas"
      />

      {/* ---- TITLE SCREEN OVERLAY ---- */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-9">
          {/* Top-right Menu, Android APK, and Audio buttons */}
          <div className="pointer-events-auto flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => openMenu('skins')}
              className="flex h-11 items-center gap-2 rounded-full border border-[#3B2C20]/25 bg-[#FAF3E6]/95 px-4 text-xs font-semibold text-[#1E352F] shadow-[0_3px_10px_rgba(18,28,24,0.2)] transition-transform duration-150 hover:scale-105 hover:bg-white active:scale-95 whitespace-nowrap shrink-0"
            >
              <Menu className="h-4 w-4 text-[#B84A27]" />
              <span>Menu &amp; Skins</span>
            </button>
            <button
              type="button"
              onClick={() => setAndroidModalOpen(true)}
              aria-label="Android APK and install options"
              className="flex h-11 items-center gap-1.5 rounded-full border border-[#3B2C20]/25 bg-[#FAF3E6]/95 px-3.5 text-xs font-semibold text-[#1E352F] shadow-[0_3px_10px_rgba(18,28,24,0.2)] transition-transform duration-150 hover:scale-105 hover:bg-white active:scale-95 whitespace-nowrap shrink-0"
            >
              <Smartphone className="h-4 w-4 text-[#B84A27]" />
              <span className="hidden sm:inline">Android APK</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#3B2C20]/25 bg-[#FAF3E6]/95 text-[#2B221B] shadow-[0_3px_10px_rgba(18,28,24,0.2)] transition-transform duration-150 hover:scale-105 hover:bg-white active:scale-95"
            >
              {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          {/* Center-upper bespoke title lockup over calm negative space */}
          <div className="flex flex-col items-center text-center -mt-10 sm:-mt-16">
            <svg
              viewBox="0 0 460 112"
              className="w-[280px] sm:w-[440px] max-w-[90vw] drop-shadow-[0_6px_22px_rgba(24,38,32,0.34)]"
              role="img"
              aria-label="Stiltwood"
            >
              <rect
                x="64"
                y="92"
                width="332"
                height="5"
                rx="2.5"
                fill={hud.isMoon ? '#57D6CE' : '#B84A27'}
                opacity="0.92"
              />
              <text
                x="230"
                y="74"
                textAnchor="middle"
                fill="#FAF3E6"
                stroke="#2C3D35"
                strokeWidth="3.5"
                paintOrder="stroke fill"
                style={{
                  fontFamily: 'Fraunces, Georgia, serif',
                  fontSize: '74px',
                  fontWeight: 700,
                  letterSpacing: '0.015em',
                }}
              >
                Stiltwood
              </text>
            </svg>

            <div className="pointer-events-auto mt-6 flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className={`inline-flex h-13 items-center justify-center gap-2.5 rounded-full px-10 text-base font-semibold shadow-[0_8px_22px_rgba(18,28,24,0.42)] transition-transform duration-150 hover:scale-105 active:scale-95 whitespace-nowrap ${
                  hud.isMoon
                    ? 'bg-[#57D6CE] text-[#0E1A2A] hover:bg-[#7FF2F5]'
                    : 'bg-[#B84A27] text-[#FAF3E6] hover:bg-[#A6401F]'
                }`}
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Play</span>
              </button>

              {/* Compact world switcher including Jungle & locked Moon */}
              <div
                className="flex flex-wrap items-center justify-center gap-1 rounded-2xl sm:rounded-full bg-[#1E2B26]/62 p-1 max-w-[94vw]"
                role="tablist"
                aria-label="Select world"
              >
                {STAGE_META.map((st) => {
                  const locked = !!st.isMoon && !hud.moonUnlocked;
                  const active = hud.stageIndex === st.index;
                  return (
                    <button
                      key={st.index}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        if (locked) {
                          openMenu('moon');
                        } else {
                          engineRef.current?.selectStage(st.index);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                        active
                          ? st.isMoon
                            ? 'bg-[#57D6CE] text-[#0E1A2A] shadow-sm'
                            : 'bg-[#FAF3E6] text-[#1E352F] shadow-sm'
                          : st.isMoon
                          ? 'text-[#8EF4F7] hover:text-white'
                          : 'text-[#FAF3E6]/85 hover:text-white'
                      }`}
                    >
                      {locked && <Lock className="h-3 w-3 text-[#F2C14E]" />}
                      <span>{st.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quiet single-line control hint */}
          <div className="flex flex-col items-center gap-1 text-center text-xs font-medium text-[#FAF3E6]/92 drop-shadow-[0_1px_5px_rgba(18,28,24,0.65)]">
            <span>
              {hud.stageName} · {hud.stageSubtitle}
              {hud.bestDistance > 0 ? ` · Best ${hud.bestDistance}m` : ''}
            </span>
            <span className="text-[#FAF3E6]/75">
              {hud.controlMode === 'sticks' ? 'Dual Joysticks (L/R)' : 'Drag to step'} · A/D + Space · R Restart · Created by k@ushal
            </span>
          </div>
        </div>
      )}

      {/* ---- ACTIVE PLAYING HUD ---- */}
      {(hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'wipeout') && (
        <GameHud
          hud={hud}
          onRestart={() => engineRef.current?.restartFull()}
          onPause={() => engineRef.current?.togglePause()}
          onOpenMenu={() => openMenu('worlds')}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* ---- DUAL JOYSTICKS (LEFT CONTROLS LEFT STILT, RIGHT CONTROLS RIGHT STILT) ---- */}
      <DualJoysticks
        visible={hud.phase === 'playing' && hud.controlMode === 'sticks'}
        isMoon={hud.isMoon}
        onStick={(side, active, x, y) => {
          engineRef.current?.setJoystickInput(side, active, x, y);
        }}
      />

      {/* ---- PAUSE OVERLAY ---- */}
      {hud.phase === 'paused' && !menuOpen && !androidModalOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#14201C]/48 p-4">
          <div className="animate-modal-in w-full max-w-xs rounded-2xl border border-[#3B2C20]/20 bg-[#FAF3E6] p-6 text-center text-[#23201C] shadow-[0_18px_46px_rgba(12,20,17,0.34)]">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#1E352F]/10 text-[#1E352F]">
              <Pause className="h-5 w-5" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#1E352F]">Paused</h2>
            <p className="mt-1 text-xs text-[#5E554A] tabular-nums">
              {hud.stageName} · {hud.distance} m
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#B84A27] text-sm font-semibold text-[#FAF3E6] transition-transform hover:scale-[1.01] active:scale-[0.99]"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => openMenu('skins')}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#3B2C20]/20 bg-white/80 text-sm font-semibold text-[#1E352F] hover:bg-white"
              >
                <Menu className="h-4 w-4" />
                Menu · Skins &amp; Music
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartFull()}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#3B2C20]/15 bg-white/60 text-xs font-semibold text-[#1E352F] hover:bg-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart Stage
              </button>
              <button
                type="button"
                onClick={() => setAndroidModalOpen(true)}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-xs font-semibold text-[#1E352F]/80 hover:bg-[#1E352F]/8"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Android APK Setup
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="mt-1 text-xs font-medium text-[#5E554A] underline-offset-4 hover:text-[#1E352F] hover:underline"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---- WIPEOUT OVERLAY ---- */}
      {hud.phase === 'wipeout' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-end justify-center pb-12 sm:items-center sm:pb-0 p-4">
          <div className="pointer-events-auto animate-modal-in w-full max-w-xs rounded-2xl border border-[#3B2C20]/20 bg-[#FAF3E6]/96 p-6 text-center text-[#23201C] shadow-[0_18px_46px_rgba(12,20,17,0.34)]">
            <h2 className="font-display text-2xl font-bold text-[#1E352F]">{wipeoutLabel}</h2>
            <p className="mt-1.5 text-sm font-semibold text-[#3D3730] tabular-nums">
              {hud.distance} m
              {hud.bestDistance > 0 && (
                <span className="font-normal text-[#6B6155]"> · Best {hud.bestDistance} m</span>
              )}
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.retryCheckpoint()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#B84A27] text-sm font-semibold text-[#FAF3E6] transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <RotateCcw className="h-4 w-4" />
                {hud.hasCheckpoint ? 'Retry Checkpoint' : 'Try Again'}
              </button>
              {hud.hasCheckpoint && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartFull()}
                  className="text-xs font-medium text-[#5E554A] underline-offset-4 hover:text-[#1E352F] hover:underline"
                >
                  Restart from Start
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---- STAGE CLEAR OVERLAY ---- */}
      {hud.phase === 'clear' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#14201C]/42 p-4">
          <div className="animate-modal-in w-full max-w-xs rounded-2xl border border-[#3B2C20]/20 bg-[#FAF3E6] p-6 text-center text-[#23201C] shadow-[0_18px_46px_rgba(12,20,17,0.34)]">
            <p className="text-xs font-semibold text-[#B84A27]">{hud.stageName}</p>
            <h2 className="mt-1 font-display text-3xl font-bold text-[#1E352F]">Reached the Bell</h2>
            <div className="mt-3 flex items-center justify-center gap-3 text-sm font-semibold text-[#3D3730] tabular-nums">
              <span>{hud.distance} m</span>
              <span aria-hidden="true" className="text-[#B8AB98]">·</span>
              <span>
                {hud.acorns}/{hud.totalAcorns} {collectibleName}
              </span>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.nextStage()}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#B84A27] text-sm font-semibold text-[#FAF3E6] transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Next Stage</span>
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartFull()}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#3B2C20]/20 bg-white/75 text-sm font-semibold text-[#1E352F] hover:bg-white"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="mt-1 text-xs font-medium text-[#5E554A] underline-offset-4 hover:text-[#1E352F] hover:underline"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---- MENU MODAL (WORLDS, SKINS, MUSIC, CONTROLS & MOON UNLOCK) ---- */}
      <GameMenuModal
        open={menuOpen}
        initialTab={menuInitialTab}
        hud={hud}
        onClose={() => setMenuOpen(false)}
        onSelectStage={(idx, startNow) => {
          if (startNow) engineRef.current?.startGame(idx);
          else engineRef.current?.selectStage(idx);
        }}
        onSelectSkin={(skinId) => engineRef.current?.setSkin(skinId)}
        onSelectMusic={(track) => engineRef.current?.setMusicTrack(track)}
        onSelectControlMode={(mode) => engineRef.current?.setControlMode(mode)}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onUnlockMoon={(code) => engineRef.current?.tryUnlockMoon(code) ?? false}
      />

      <ExportAndroidModal open={androidModalOpen} onClose={() => setAndroidModalOpen(false)} />
    </main>
  );
}
