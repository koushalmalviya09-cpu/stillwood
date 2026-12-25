import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Gamepad2,
  KeyRound,
  Lock,
  Music,
  Palette,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MUSIC_TRACK_META } from '../game/audio';
import { MOON_UPI_ID, SKINS } from '../game/skins';
import { STAGE_META } from '../game/stages';
import { ControlMode, HudSnapshot, MusicTrackId, SkinId } from '../game/types';

type MenuTab = 'worlds' | 'skins' | 'music' | 'moon';

interface GameMenuModalProps {
  open: boolean;
  initialTab?: MenuTab;
  hud: HudSnapshot;
  onClose: () => void;
  onSelectStage: (stageIdx: number, startImmediately: boolean) => void;
  onSelectSkin: (skinId: SkinId) => void;
  onSelectMusic: (track: MusicTrackId) => void;
  onSelectControlMode: (mode: ControlMode) => void;
  onToggleMute: () => void;
  onUnlockMoon: (code: string) => boolean;
}

export const GameMenuModal: React.FC<GameMenuModalProps> = ({
  open,
  initialTab = 'worlds',
  hud,
  onClose,
  onSelectStage,
  onSelectSkin,
  onSelectMusic,
  onSelectControlMode,
  onToggleMute,
  onUnlockMoon,
}) => {
  const [tab, setTab] = useState<MenuTab>(initialTab);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Sync tab when opened directly onto Moon unlock screen
  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setCodeError('');
    }
  }, [open, initialTab]);

  if (!open) return null;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(MOON_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handleSubmitCode = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onUnlockMoon(code);
    if (ok) {
      setCode('');
      setCodeError('');
    } else {
      setCodeError('Invalid unlock code. Double-check characters and try again.');
    }
  };

  const upiLink = `upi://pay?pa=${encodeURIComponent(MOON_UPI_ID)}&pn=Stiltwood&tn=Unlock%20Moon%20Mode&cu=INR`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B18]/68 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Game Menu"
      onClick={onClose}
    >
      <div
        className="animate-modal-in flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#3B2C20]/25 bg-[#FAF3E6] text-[#23201C] shadow-[0_24px_60px_rgba(8,14,12,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#3B2C20]/12 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1E352F]">Menu</h2>
            <p className="text-xs text-[#645B50]">Worlds, wooden skins, music &amp; controls</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#3D3730] transition-colors hover:bg-[#1E352F]/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Tab Strip */}
        <div className="flex items-center gap-1 border-b border-[#3B2C20]/12 bg-[#F1E7D5]/65 px-4 py-2 sm:px-6 overflow-x-auto">
          {[
            { id: 'worlds' as const, label: 'Worlds', icon: Gamepad2 },
            { id: 'skins' as const, label: 'Skins', icon: Palette },
            { id: 'music' as const, label: 'Music & Controls', icon: Music },
            { id: 'moon' as const, label: hud.moonUnlocked ? 'Moon Mode' : 'Unlock Moon', icon: hud.moonUnlocked ? Sparkles : Lock },
          ].map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1E352F] text-[#FAF3E6] shadow-sm'
                    : 'text-[#4A4239] hover:bg-[#1E352F]/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* ---- WORLDS ---- */}
          {tab === 'worlds' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {STAGE_META.map((st) => {
                const locked = !!st.isMoon && !hud.moonUnlocked;
                const active = hud.stageIndex === st.index;
                return (
                  <button
                    key={st.index}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        setTab('moon');
                      } else {
                        onSelectStage(st.index, true);
                        onClose();
                      }
                    }}
                    className={`group flex flex-col items-start justify-between rounded-xl border p-4 text-left transition-transform duration-150 hover:scale-[1.01] active:scale-[0.99] ${
                      st.isMoon
                        ? 'border-[#39B8B0]/45 bg-[#122233] text-[#EEF7FA]'
                        : st.isJungle
                        ? 'border-[#3B6E41]/35 bg-[#E7F0E4] text-[#1C3321]'
                        : active
                        ? 'border-[#B84A27] bg-white text-[#1E352F]'
                        : 'border-[#3B2C20]/15 bg-white/75 text-[#1E352F] hover:bg-white'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div>
                        <span className={`font-display text-lg font-bold ${st.isMoon ? 'text-[#8EF4F7]' : ''}`}>
                          {st.name}
                        </span>
                        <p className={`mt-0.5 text-xs ${st.isMoon ? 'text-[#B9D5E0]' : 'text-[#5A5247]'}`}>
                          {st.subtitle}
                        </p>
                      </div>
                      {locked ? (
                        <Lock className="h-4 w-4 shrink-0 text-[#F2C14E]" />
                      ) : active ? (
                        <span className={`text-xs font-semibold ${st.isMoon ? 'text-[#8EF4F7]' : 'text-[#B84A27]'}`}>
                          Active
                        </span>
                      ) : null}
                    </div>
                    <div className={`mt-3 text-[11px] font-semibold ${st.isMoon ? 'text-[#8EF4F7]/90' : 'text-[#6A5F52]'}`}>
                      {locked
                        ? 'Locked · Pay or enter code to unlock'
                        : st.isMoon
                        ? 'Low gravity · Star geysers · Earthrise'
                        : st.isJungle
                        ? 'Toucans · Monkeys · River crocs'
                        : st.endless
                        ? 'Endless run'
                        : 'Play stage'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* ---- SKINS ---- */}
          {tab === 'skins' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SKINS.map((sk) => {
                const locked = !!sk.moonExclusive && !hud.moonUnlocked;
                const active = hud.skinId === sk.id;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        setTab('moon');
                      } else {
                        onSelectSkin(sk.id);
                      }
                    }}
                    className={`flex items-center gap-3.5 rounded-xl border p-3.5 text-left transition-transform duration-150 hover:scale-[1.01] ${
                      active
                        ? 'border-[#B84A27] bg-white shadow-sm'
                        : 'border-[#3B2C20]/15 bg-white/75 hover:bg-white'
                    }`}
                  >
                    {/* Hand-crafted geometric color preview swatch */}
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#2B221B]/20"
                      style={{ backgroundColor: sk.bodyMain }}
                    >
                      <div
                        className="h-5 w-8 rounded-md border border-[#2B221B]/25"
                        style={{ backgroundColor: sk.scarf }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-bold text-[#1E352F] truncate">
                          {sk.name}
                        </span>
                        {locked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[#B84A27]" />
                        ) : active ? (
                          <Check className="h-4 w-4 shrink-0 text-[#B84A27]" />
                        ) : null}
                      </div>
                      <p className="text-xs text-[#645B50] truncate">
                        {locked ? 'Unlock with Moon Mode' : sk.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* ---- MUSIC & CONTROLS ---- */}
          {tab === 'music' && (
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-[#1E352F]">Soundtrack</h3>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B2C20]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#1E352F] hover:bg-[#F3EBD8]"
                  >
                    {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    {hud.muted ? 'Muted' : 'Sound On'}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MUSIC_TRACK_META.map((tr) => {
                    const active = hud.musicTrack === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => onSelectMusic(tr.id)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                          active
                            ? 'border-[#B84A27] bg-white text-[#1E352F]'
                            : 'border-[#3B2C20]/15 bg-white/70 text-[#3D3730] hover:bg-white'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold">{tr.name}</div>
                          <div className="text-xs text-[#6B6155]">{tr.mood}</div>
                        </div>
                        {active && <Check className="h-4 w-4 text-[#B84A27]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#3B2C20]/12 pt-5">
                <h3 className="font-display text-lg font-bold text-[#1E352F]">Touch Controls</h3>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onSelectControlMode('sticks')}
                    className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                      hud.controlMode === 'sticks'
                        ? 'border-[#B84A27] bg-white text-[#1E352F]'
                        : 'border-[#3B2C20]/15 bg-white/70 text-[#3D3730] hover:bg-white'
                    }`}
                  >
                    <div className="text-sm font-semibold">Dual Joysticks (L / R)</div>
                    <div className="text-xs text-[#6B6155]">Left stick moves left stilt, right stick moves right</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectControlMode('drag')}
                    className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                      hud.controlMode === 'drag'
                        ? 'border-[#B84A27] bg-white text-[#1E352F]'
                        : 'border-[#3B2C20]/15 bg-white/70 text-[#3D3730] hover:bg-white'
                    }`}
                  >
                    <div className="text-sm font-semibold">Drag Anywhere</div>
                    <div className="text-xs text-[#6B6155]">Single-finger sweep &amp; release to plant</div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ---- MOON MODE UNLOCK ---- */}
          {tab === 'moon' && (
            <div className="space-y-5">
              <div className="overflow-hidden rounded-xl border border-[#39B8B0]/40 bg-[#0E1A2A] p-5 text-[#EEF7FA]">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display text-2xl font-bold text-[#8EF4F7]">Lunar Horizon</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#C2DCE6]">
                      Float in 0.34× low gravity beneath a giant glowing Earthrise with anti-gravity crystal geysers, zero-G monoliths, orbital ring pendulums, star shards, Lunar Music Box audio, and the exclusive Lunar Kid skin.
                    </p>
                  </div>
                  {hud.moonUnlocked ? (
                    <Sparkles className="h-6 w-6 shrink-0 text-[#8EF4F7]" />
                  ) : (
                    <Lock className="h-6 w-6 shrink-0 text-[#F2C14E]" />
                  )}
                </div>

                {hud.moonUnlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStage(6, true);
                      onClose();
                    }}
                    className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#57D6CE] text-sm font-bold text-[#0E1A2A] transition-transform hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <Sparkles className="h-4 w-4" />
                    Launch Lunar Horizon
                  </button>
                ) : (
                  <div className="mt-5 space-y-4">
                    {/* UPI Payment box */}
                    <div className="rounded-lg border border-[#8EF4F7]/25 bg-[#15283E] p-3.5">
                      <p className="text-xs font-semibold text-[#8EF4F7]">Step 1 · Pay via UPI to get the unlock code</p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold text-white select-all">
                          {MOON_UPI_ID}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCopyUpi}
                            className="inline-flex items-center gap-1 rounded-md bg-white/12 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                          >
                            {copiedUpi ? <Check className="h-3.5 w-3.5 text-[#8EF4F7]" /> : <Copy className="h-3.5 w-3.5" />}
                            {copiedUpi ? 'Copied' : 'Copy UPI'}
                          </button>
                          <a
                            href={upiLink}
                            className="inline-flex items-center gap-1 rounded-md bg-[#57D6CE] px-2.5 py-1.5 text-xs font-bold text-[#0E1A2A] hover:bg-[#7FF2F5]"
                          >
                            <span>Pay App</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* Unlock Code Form */}
                    <form onSubmit={handleSubmitCode} className="space-y-2">
                      <label htmlFor="moon-code" className="flex items-center gap-1.5 text-xs font-semibold text-[#D6E9F0]">
                        <KeyRound className="h-3.5 w-3.5 text-[#8EF4F7]" />
                        <span>Step 2 · Enter Unlock Code</span>
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="moon-code"
                          type="text"
                          value={code}
                          onChange={(e) => {
                            setCode(e.target.value);
                            setCodeError('');
                          }}
                          placeholder="Paste unlock code"
                          autoComplete="off"
                          spellCheck={false}
                          className="h-11 flex-1 rounded-lg border border-[#8EF4F7]/35 bg-[#09131F] px-3.5 font-mono text-sm text-white placeholder-[#7B97A8] focus:border-[#7FF2F5] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="h-11 rounded-lg bg-[#B84A27] px-5 text-sm font-semibold text-[#FAF3E6] transition-transform hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
                        >
                          Unlock Moon
                        </button>
                      </div>
                      {codeError && (
                        <p className="text-xs font-medium text-[#FF9E8A]">{codeError}</p>
                      )}
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-[#3B2C20]/10 px-5 py-2.5 text-center text-[11px] font-medium text-[#7A6F62]">
          Stiltwood · Made by k@ushal
        </div>
      </div>
    </div>
  );
};
