import { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { soundEngine } from '../utils/soundEffects';

interface WelcomeScreenProps {
  onStart: () => void;
}

export function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const handleStartClick = () => {
    soundEngine.playClick();
    onStart();
  };

  return (
    <div className="relative flex h-screen w-full items-center justify-center overflow-hidden p-6 text-white md:p-10">
      {/* Subtle atmospheric backdrop behind translucent blue glass */}
      {!imageFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity-25 blur-xl"
          style={{
            backgroundImage: "url('/assets/aistudio/image_619b88a0.png')",
          }}
        />
      )}

      {/* Rich translucent blue frosted glass gradient overlay */}
      <div
        aria-hidden="true"
        className="bg-smile-glass-overlay pointer-events-none absolute inset-0 backdrop-blur-md"
      />

      {/* Scaled-down poster locked to 1656:950 so CTA aligns cleanly inside the orange bar */}
      <main className="relative z-10 flex items-center justify-center">
        {!imageFailed ? (
          <div className="relative aspect-[1656/950] w-[min(88vw,calc(84vh*1656/950))] overflow-hidden rounded-3xl border-2 border-white/40 shadow-[0_24px_70px_rgba(6,35,105,0.45)]">
            <img
              src="/assets/aistudio/image_619b88a0.png"
              alt="SMILE BATTLE – Nụ cười tỏa sáng: Hướng dẫn chơi 6 bước"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-fill select-none"
            />

            {/* Clickable CTA placed directly inside the orange button region at the bottom center of the poster */}
            <button
              type="button"
              onClick={handleStartClick}
              className="group absolute bottom-[1.4%] left-[21.5%] right-[21.5%] top-[88.5%] flex cursor-pointer items-center justify-center gap-3 whitespace-nowrap rounded-full bg-transparent px-6 text-[clamp(26px,2.4vw,36px)] font-extrabold text-white transition-all duration-150 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white active:scale-[0.985]"
            >
              <Sparkles className="h-7 w-7 shrink-0 text-white drop-shadow-[0_2px_6px_rgba(124,45,18,0.75)] md:h-8 md:w-8" />
              <span className="drop-shadow-[0_2px_8px_rgba(124,45,18,0.85)]">
                Bắt đầu trải nghiệm
              </span>
              <ArrowRight className="h-7 w-7 shrink-0 text-white drop-shadow-[0_2px_6px_rgba(124,45,18,0.75)] transition-transform duration-150 group-hover:translate-x-1 md:h-8 md:w-8" />
            </button>
          </div>
        ) : (
          <div className="surface-navy-glass flex flex-col items-center gap-6 rounded-3xl border border-white/30 p-12 text-center shadow-2xl">
            <Sparkles className="h-16 w-16 text-orange-500" />
            <h1 className="font-display text-[44px] font-extrabold text-white">
              <span className="text-orange-400">SMILE BATTLE</span> – Nụ cười tỏa sáng
            </h1>
            <button
              type="button"
              onClick={handleStartClick}
              className="inline-flex min-h-[72px] items-center justify-center gap-4 whitespace-nowrap rounded-2xl bg-orange-500 px-12 py-4 text-[30px] font-extrabold text-white shadow-xl transition-colors hover:bg-orange-400"
            >
              <Sparkles className="h-8 w-8 text-white" />
              <span>Bắt đầu trải nghiệm</span>
              <ArrowRight className="h-8 w-8 text-white" />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
