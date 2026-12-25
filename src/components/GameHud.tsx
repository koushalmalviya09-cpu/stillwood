import React from 'react';
import { Menu, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onPause: () => void;
  onOpenMenu: () => void;
  onToggleMute: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onRestart,
  onPause,
  onOpenMenu,
  onToggleMute,
}) => {
  const showDragHint = hud.controlMode === 'drag' && hud.stepCount < 2 && hud.phase === 'playing';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Row: Minimal Score Counter & Floating Restart / Menu / Mute / Pause */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1 select-none">
          <div className="flex items-baseline gap-2.5 drop-shadow-[0_2px_6px_rgba(18,28,24,0.35)]">
            <span className="font-display text-4xl sm:text-5xl font-bold leading-none text-[#FAF3E6] tabular-nums">
              {hud.distance}
            </span>
            <span className="text-sm font-semibold text-[#FAF3E6]/90">m</span>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-[#FAF3E6]/90 drop-shadow-[0_1px_4px_rgba(18,28,24,0.45)] tabular-nums">
            <span>{hud.stageName}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              {hud.isMoon ? (
                <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
                  <polygon points="8,1 10,6 15,8 10,10 8,15 6,10 1,8 6,6" fill="#8CF5F7" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
                  <ellipse cx="8" cy="10" rx="4.5" ry="5" fill={hud.isJungle ? '#F5A623' : '#E9AE3B'} stroke="#5A3908" strokeWidth="1.2" />
                  <path d="M2.5 7.5a5.5 4 0 0 1 11 0z" fill={hud.isJungle ? '#3C8C40' : '#7A4F2B'} stroke="#3E2613" strokeWidth="1" />
                </svg>
              )}
              {hud.acorns}
              {!hud.isEndless && hud.totalAcorns > 0 ? `/${hud.totalAcorns}` : ''}
            </span>
            {hud.bestDistance > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Best {hud.bestDistance}m</span>
              </>
            )}
          </div>

          {!hud.isEndless && (
            <div className="mt-1.5 h-1 w-36 sm:w-44 overflow-hidden rounded-full bg-[#1E2B26]/35">
              <div
                className={`h-full rounded-full transition-transform duration-150 origin-left ${
                  hud.isMoon ? 'bg-[#7FF2F5]' : 'bg-[#F4C14E]'
                }`}
                style={{ transform: `scaleX(${Math.max(0.02, hud.progress)})` }}
              />
            </div>
          )}
        </div>

        {/* Floating >= 44px touch buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart level"
            title="Restart (R)"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#3B2C20]/25 bg-[#FAF3E6]/95 text-[#2B221B] shadow-[0_3px_10px_rgba(18,28,24,0.22)] transition-transform duration-150 hover:scale-105 hover:bg-white active:scale-95"
          >
            <RotateCcw className="h-5 w-5" strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            title="Menu (Skins & Worlds)"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#3B2C20]/25 bg-[#FAF3E6]/95 text-[#2B221B] shadow-[0_3px_10px_rgba(18,28,24,0.22)] transition-transform duration-150 hover:scale-105 hover:bg-white active:scale-95"
          >
            <Menu className="h-5 w-5" strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#3B2C20]/25 bg-[#FAF3E6]/95 text-[#2B221B] shadow-[0_3px_10px_rgba(18,28,24,0.22)] transition-transform duration-150 hover:scale-105 hover:bg-white active:scale-95"
          >
            {hud.muted ? <VolumeX className="h-5 w-5" strokeWidth={2.2} /> : <Volume2 className="h-5 w-5" strokeWidth={2.2} />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            title="Pause (Esc)"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#3B2C20]/25 bg-[#FAF3E6]/95 text-[#2B221B] shadow-[0_3px_10px_rgba(18,28,24,0.22)] transition-transform duration-150 hover:scale-105 hover:bg-white active:scale-95"
          >
            <Pause className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
      </div>

      {hud.toastText && (
        <div
          key={hud.toastKey}
          className="self-center animate-modal-in text-sm font-semibold text-[#FAF3E6] drop-shadow-[0_2px_6px_rgba(18,28,24,0.55)]"
        >
          {hud.toastText}
        </div>
      )}

      <div
        className={`self-center pb-2 text-center transition-opacity duration-300 ${
          showDragHint ? 'opacity-90' : 'opacity-0'
        }`}
      >
        <p className="text-xs sm:text-sm font-medium text-[#FAF3E6] drop-shadow-[0_1px_5px_rgba(18,28,24,0.65)]">
          Drag anywhere to lift &amp; swing · Release to plant
        </p>
      </div>
    </div>
  );
};
