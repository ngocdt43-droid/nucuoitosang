import { Crown, Heart, RotateCcw, Sparkles, ArrowLeft } from 'lucide-react';
import type { CrownWinner } from '../types/game';
import { soundEngine } from '../utils/soundEffects';

interface SummaryScreenProps {
  winners: CrownWinner[];
  persistentPlayerName: string;
  totalRounds: number;
  onPlayNewSession: () => void;
  onBackToArena: () => void;
}

export function SummaryScreen({
  winners,
  persistentPlayerName,
  totalRounds,
  onPlayNewSession,
  onBackToArena,
}: SummaryScreenProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-6 py-10 text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 scale-105 bg-cover bg-center opacity-20 blur-xl"
        style={{ backgroundImage: "url('/assets/aistudio/image_619b88a0.png')" }}
      />
      <div
        aria-hidden="true"
        className="bg-smile-glass-overlay pointer-events-none absolute inset-0"
      />
      <div className="surface-navy-glass relative z-10 flex w-full max-w-6xl flex-col gap-8 rounded-3xl border border-white/30 p-8 shadow-2xl md:p-10">
        {/* Header */}
        <header className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center justify-center gap-4">
            <Crown className="h-12 w-12 text-orange-500" />
            <h1 className="font-display text-balance text-[38px] font-extrabold text-white md:text-[48px]">
              TỔNG KẾT <span className="text-orange-500">SMILE BATTLE</span>
            </h1>
          </div>
          <p className="text-[26px] text-white/85">
            Đã hoàn thành {totalRounds} lượt thi đấu nụ cười tỏa sáng
          </p>
        </header>

        {/* Main 2-column summary content */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Crowned Winners List */}
          <section className="flex flex-col gap-4 rounded-2xl border border-white/25 bg-[#0e4bc2]/42 p-6 lg:col-span-7">
            <div className="flex items-center gap-3">
              <Sparkles className="h-9 w-9 shrink-0 text-orange-500" />
              <h2 className="font-display text-[32px] font-extrabold text-white">
                DANH SÁCH NỤ CƯỜI TỎA SÁNG
              </h2>
            </div>

            {winners.length > 0 ? (
              <ul className="flex max-h-[380px] flex-col gap-3 overflow-y-auto pr-1">
                {winners.map((w, idx) => (
                  <li
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/25 bg-[#1255d4]/42 px-5 py-4"
                  >
                    <div className="flex items-center gap-4">
                      <Crown className="h-8 w-8 shrink-0 text-orange-500" />
                      <div className="flex flex-col">
                        <span className="text-[28px] font-extrabold text-white">
                          {idx + 1}. {w.name}
                        </span>
                        <span className="text-[26px] text-white/75">
                          Vòng {w.roundNumber} · Thắng {w.defeatedName}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-mono-num text-[32px] font-extrabold text-orange-400">
                        {w.score.toFixed(1)} điểm
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-[26px] text-white/75">
                Chưa có lượt thắng nào được ghi nhận trong phiên này.
              </p>
            )}
          </section>

          {/* Praise for the Persistent Player until the last turn */}
          <section className="flex flex-col justify-between gap-6 rounded-2xl border-2 border-orange-500/80 bg-[#0d46b8]/48 p-6 lg:col-span-5">
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <Heart className="h-10 w-10 shrink-0 fill-orange-500 text-orange-500" />
                <h2 className="font-display text-[32px] font-extrabold text-orange-300">
                  LỜI KHEN KIÊN TRÌ
                </h2>
              </div>

              <div className="rounded-2xl border border-white/25 bg-[#0a3c9e]/50 p-5">
                <p className="text-[26px] text-white/90">Bạn kiên trì đến lượt cuối:</p>
                <p className="font-display mt-1 text-[38px] font-extrabold text-white">
                  {persistentPlayerName}
                </p>
              </div>

              <p className="text-[26px] leading-relaxed text-white/95">
                Tuyệt vời lắm <span className="font-bold text-orange-400">{persistentPlayerName}</span>!{' '}
                Bạn đã bền bỉ giữ vững tinh thần vui vẻ, truyền năng lượng tích cực và nở nụ cười rạng rỡ cho đến tận lượt đấu cuối cùng!
              </p>
            </div>

            <div className="flex items-center gap-3 border-t border-white/15 pt-4 text-[26px] font-semibold text-white/90">
              <Sparkles className="h-8 w-8 shrink-0 text-orange-500" />
              <span>Học sâu sắc để yêu thương!</span>
            </div>
          </section>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-center gap-5 pt-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBackToArena();
            }}
            className="inline-flex min-h-[70px] items-center justify-center gap-3 whitespace-nowrap rounded-2xl border-2 border-white/30 bg-white/10 px-8 py-4 text-[26px] font-bold text-white transition-colors hover:bg-white/20"
          >
            <ArrowLeft className="h-8 w-8 text-white" />
            <span>Thêm người & Đấu tiếp</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onPlayNewSession();
            }}
            className="inline-flex min-h-[70px] items-center justify-center gap-3 whitespace-nowrap rounded-2xl bg-orange-500 px-10 py-4 text-[28px] font-extrabold text-white shadow-[0_12px_32px_rgba(249,115,22,0.4)] transition-colors hover:bg-orange-400"
          >
            <RotateCcw className="h-8 w-8 text-white" />
            <span>Chơi phiên mới</span>
          </button>
        </div>
      </div>
    </div>
  );
}
