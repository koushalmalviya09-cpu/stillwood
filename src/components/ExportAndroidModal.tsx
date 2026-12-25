import React, { useEffect, useState } from 'react';
import { Download, Github, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface ExportAndroidModalProps {
  open: boolean;
  onClose: () => void;
}

export const ExportAndroidModal: React.FC<ExportAndroidModalProps> = ({ open, onClose }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(isStandalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!open) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstalled(true);
      setDeferredPrompt(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14201C]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-export-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-md rounded-2xl border border-[#3B2C20]/20 bg-[#FAF3E6] p-6 text-[#23201C] shadow-[0_20px_50px_rgba(12,20,17,0.38)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/icons/pwa-192x192.png"
              alt="Stiltwood app icon"
              className="h-12 w-12 rounded-xl object-cover shadow-sm"
            />
            <div>
              <h2 id="android-export-title" className="font-display text-xl font-bold text-[#1E352F]">
                Android Package
              </h2>
              <p className="text-xs text-[#595147]">Install directly or build an APK via GitHub</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#4D463D] transition-colors hover:bg-[#1E352F]/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-[#3D3730]">
          {/* Option 1: Direct Install */}
          <div className="border-t border-[#3B2C20]/12 pt-4">
            <div className="flex items-center gap-2 font-semibold text-[#1E352F]">
              <Smartphone className="h-4 w-4 text-[#B84A27]" />
              <span>1. Play Fullscreen on Android</span>
            </div>
            <p className="mt-1 text-xs text-[#595147]">
              Stiltwood is bundled with a fullscreen manifest, offline cache, and adaptive app icon for instant home-screen install.
            </p>
            {deferredPrompt && !installed && (
              <button
                type="button"
                onClick={handleInstall}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E352F] px-4 py-2.5 text-sm font-semibold text-[#FAF3E6] transition-transform hover:scale-[1.01] active:scale-[0.99]"
              >
                <Download className="h-4 w-4" />
                Install App Now
              </button>
            )}
            {installed && (
              <p className="mt-2 text-xs font-semibold text-[#2E5E4E]">Already installed on this device.</p>
            )}
          </div>

          {/* Option 2: Automated GitHub Actions APK */}
          <div className="border-t border-[#3B2C20]/12 pt-4">
            <div className="flex items-center gap-2 font-semibold text-[#1E352F]">
              <Github className="h-4 w-4 text-[#B84A27]" />
              <span>2. Build APK via GitHub Actions</span>
            </div>
            <p className="mt-1 text-xs text-[#595147]">
              The project includes Capacitor config and a ready-to-run workflow at{' '}
              <span className="font-mono text-[11px] text-[#1E352F]">.github/workflows/build-android-apk.yml</span>.
            </p>
            <ol className="mt-2.5 space-y-1.5 text-xs text-[#3D3730]">
              <li>1. Export this app to a GitHub repository.</li>
              <li>2. Open the repository’s Actions tab and wait for Build Android APK.</li>
              <li>3. Download the <span className="font-semibold">Stiltwood-debug-apk</span> artifact and install on Android.</li>
            </ol>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-lg bg-[#B84A27] px-4 py-2.5 text-sm font-semibold text-[#FAF3E6] transition-transform duration-150 hover:scale-[1.01] hover:bg-[#A03E1F] active:scale-[0.99]"
        >
          Back to Game
        </button>

        <p className="mt-3 text-center text-[11px] font-medium text-[#7A6F62]">
          Created by k@ushal
        </p>
      </div>
    </div>
  );
};
