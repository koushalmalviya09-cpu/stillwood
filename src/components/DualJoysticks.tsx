import React, { useRef, useState } from 'react';

interface StickProps {
  label: string;
  accentMoon?: boolean;
  onChange: (active: boolean, nx: number, ny: number) => void;
}

const STICK_RADIUS = 44;

const VirtualStick: React.FC<StickProps> = ({ label, accentMoon, onChange }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    setKnob({ x: dx, y: dy, active: true });
    onChange(true, dx / STICK_RADIUS, dy / STICK_RADIUS);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(false, 0, 0);
  };

  const ringBorder = accentMoon
    ? knob.active
      ? 'border-[#7FF2F5]'
      : 'border-[#B8DCE6]/45'
    : knob.active
    ? 'border-[#B84A27]'
    : 'border-[#FAF3E6]/50';

  const thumbBg = accentMoon
    ? knob.active
      ? 'bg-[#7FF2F5] text-[#112433]'
      : 'bg-[#E6F4F7]/90 text-[#183142]'
    : knob.active
    ? 'bg-[#B84A27] text-[#FAF3E6]'
    : 'bg-[#FAF3E6]/88 text-[#2B221B]';

  return (
    <div
      ref={baseRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="application"
      aria-label={`${label === 'L' ? 'Left' : 'Right'} stilt joystick`}
      className={`pointer-events-auto relative flex h-28 w-28 sm:h-30 sm:w-30 touch-none select-none items-center justify-center rounded-full border-2 bg-[#16221E]/28 transition-colors duration-150 ${ringBorder}`}
    >
      {/* Subtle cross directional guide ticks */}
      <div className="pointer-events-none absolute inset-4 rounded-full border border-dashed border-[#FAF3E6]/22" />
      <div
        className={`pointer-events-none flex h-13 w-13 items-center justify-center rounded-full border border-[#2B221B]/25 text-sm font-bold shadow-[0_4px_14px_rgba(12,20,17,0.35)] transition-transform duration-75 ${thumbBg}`}
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0) scale(${knob.active ? 1.08 : 1})`,
        }}
      >
        {label}
      </div>
    </div>
  );
};

interface DualJoysticksProps {
  visible: boolean;
  isMoon: boolean;
  onStick: (side: 'left' | 'right', active: boolean, nx: number, ny: number) => void;
}

export const DualJoysticks: React.FC<DualJoysticksProps> = ({ visible, isMoon, onStick }) => {
  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-5 pb-5 sm:px-9 sm:pb-7">
      <div className="flex flex-col items-center gap-1.5">
        <VirtualStick
          label="L"
          accentMoon={isMoon}
          onChange={(active, x, y) => onStick('left', active, x, y)}
        />
        <span className="text-[11px] font-semibold text-[#FAF3E6]/85 drop-shadow-[0_1px_3px_rgba(12,20,17,0.65)]">
          Left Stilt
        </span>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <VirtualStick
          label="R"
          accentMoon={isMoon}
          onChange={(active, x, y) => onStick('right', active, x, y)}
        />
        <span className="text-[11px] font-semibold text-[#FAF3E6]/85 drop-shadow-[0_1px_3px_rgba(12,20,17,0.65)]">
          Right Stilt
        </span>
      </div>
    </div>
  );
};
