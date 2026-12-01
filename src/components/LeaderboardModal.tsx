import { Crown, Trophy, Users, X, Flag } from 'lucide-react';
import type { CrownWinner } from '../types/game';
import { soundEngine } from '../utils/soundEffects';

interface LeaderboardModalProps {
  winners: CrownWinner[];
  queue: string[];
  onClose: () => void;
  onFinishEarly: () => void;
}

export function LeaderboardModal({
  winners,
  queue,
  onClose,
  onFinishEarly,
}: LeaderboardModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#072e82]/46 p-6 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-modal-title"
    >
      <div className="surface-navy-deep flex max-h-[90vh] w-full max-w-5xl flex-col gap-6 overflow-y-auto rounded-3xl border border-white/30 p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Trophy className="h-10 w-10 shrink-0 text-orange-500" />
            <h2
              id="leaderboard-modal-title"
              className="font-display text-[34px] font-extrabold text-white"
            >
              DANH SÁCH NỤ CƯỜI TỎA SÁNG
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            aria-label="Đóng"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-orange-500"
          >
            <X className="h-8 w-8 text-white" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Crowned Winners */}
          <div className="flex flex-col gap-4 rounded-2xl border border-white/25 bg-[#0e4bc2]/42 p-6 lg:col-span-7">
            <h3 className="font-display text-[32px] font-bold text-orange-300">
              Đã nhận Vương miện ({winners.length})
            </h3>

            {winners.length > 0 ? (
              <ul className="flex max-h-[360px] flex-col gap-3 overflow-y-auto pr-1">
                {winners.map((w, idx) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-white/25 bg-[#1255d4]/42 px-5 py-4"
                  >
                    <div className="flex items-center gap-3">
                      <Crown className="h-8 w-8 shrink-0 text-orange-500" />
                      <div className="flex flex-col">
                        <span className="text-[26px] font-bold text-white">
                          {idx + 1}. {w.name}
                        </span>
                        <span className="text-[26px] text-white/75">
                          Vòng {w.roundNumber} · Cao nhất {w.peak} · TB {w.average.toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono-num shrink-0 text-[28px] font-extrabold text-orange-400">
                      {w.score.toFixed(1)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-[26px] text-white/75">
                Chưa có ai nhận Vương miện Thân thiện. Hãy bấm Bắt đầu để thi đấu!
              </p>
            )}
          </div>

          {/* Upcoming Queue */}
          <div className="flex flex-col gap-4 rounded-2xl border border-white/25 bg-[#0e4bc2]/42 p-6 lg:col-span-5">
            <div className="flex items-center gap-3">
              <Users className="h-8 w-8 shrink-0 text-orange-500" />
              <h3 className="font-display text-[32px] font-bold text-white">
                Hàng chờ ({queue.length})
              </h3>
            </div>

            {queue.length > 0 ? (
              <ol className="flex max-h-[360px] flex-col gap-3 overflow-y-auto pr-1">
                {queue.map((name, idx) => (
                  <li
                    key={`${name}-${idx}`}
                    className="flex items-center gap-3 rounded-xl border border-white/25 bg-[#1255d4]/42 px-5 py-3 text-[26px] font-semibold text-white"
                  >
                    <span className="font-mono-num text-orange-400">{idx + 1}.</span>
                    <span className="truncate">{name}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-6 text-[26px] text-white/75">
                Hàng chờ đã hết người. Sau lượt thắng kế tiếp sẽ hiện màn tổng kết!
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-4 border-t border-white/15 pt-5">
          {winners.length > 0 && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onFinishEarly();
              }}
              className="inline-flex min-h-[68px] items-center justify-center gap-3 whitespace-nowrap rounded-2xl border border-orange-500/60 bg-orange-500/20 px-8 py-4 text-[26px] font-bold text-white transition-colors hover:bg-orange-500"
            >
              <Flag className="h-7 w-7 text-white" />
              <span>Xem tổng kết ngay</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="inline-flex min-h-[68px] items-center justify-center whitespace-nowrap rounded-2xl bg-orange-500 px-10 py-4 text-[26px] font-extrabold text-white transition-colors hover:bg-orange-400"
          >
            Quay lại sàn đấu
          </button>
        </div>
      </div>
    </div>
  );
}
