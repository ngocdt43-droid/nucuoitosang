import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Users, Play, X } from 'lucide-react';
import { soundEngine } from '../utils/soundEffects';

interface SetupModalProps {
  leftName: string;
  rightName: string;
  queue: string[];
  canClose: boolean;
  onApply: (nextLeft: string, nextRight: string, nextQueue: string[]) => void;
  onClose: () => void;
}

export function SetupModal({
  leftName,
  rightName,
  queue,
  canClose,
  onApply,
  onClose,
}: SetupModalProps) {
  const [draftLeft, setDraftLeft] = useState(leftName);
  const [draftRight, setDraftRight] = useState(rightName);
  const [draftQueue, setDraftQueue] = useState<string[]>(queue);
  const [newPlayerInput, setNewPlayerInput] = useState('');

  const handleAddToQueue = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const raw = newPlayerInput.trim();
    if (!raw) return;

    // Support comma or newline separated bulk entry for fast classroom setup
    const parsed = raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (parsed.length > 0) {
      soundEngine.playClick();
      setDraftQueue((prev) => [...prev, ...parsed]);
      setNewPlayerInput('');
    }
  };

  const handleRemoveQueueItem = (index: number) => {
    soundEngine.playClick();
    setDraftQueue((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleConfirm = () => {
    soundEngine.playClick();
    const cleanLeft = draftLeft.trim() || 'Bạn Trái';
    const cleanRight = draftRight.trim() || 'Bạn Phải';
    const pendingExtra = newPlayerInput
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    onApply(cleanLeft, cleanRight, [...draftQueue, ...pendingExtra]);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#072e82]/46 p-6 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-modal-title"
    >
      <div className="surface-navy-deep flex max-h-[92vh] w-full max-w-4xl flex-col gap-6 overflow-y-auto rounded-3xl border border-white/30 p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Users className="h-10 w-10 shrink-0 text-orange-500" />
            <h2
              id="setup-modal-title"
              className="font-display text-[34px] font-extrabold text-white"
            >
              Nhập tên người chơi
            </h2>
          </div>
          {canClose && (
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
          )}
        </div>

        {/* Left & Right Active Players */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <label className="flex flex-col gap-2">
            <span className="text-[26px] font-bold text-orange-400">
              Bạn nửa Trái
            </span>
            <input
              type="text"
              value={draftLeft}
              onChange={(e) => setDraftLeft(e.target.value)}
              placeholder="Nhập tên bạn Trái..."
              maxLength={24}
              className="w-full rounded-2xl border-2 border-orange-500/85 bg-[#0c47ba]/48 px-5 py-4 text-[26px] font-semibold text-white placeholder-white/60 focus:border-white focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-2">
            <span className="text-[26px] font-bold text-sky-200">
              Bạn nửa Phải
            </span>
            <input
              type="text"
              value={draftRight}
              onChange={(e) => setDraftRight(e.target.value)}
              placeholder="Nhập tên bạn Phải..."
              maxLength={24}
              className="w-full rounded-2xl border-2 border-sky-300/85 bg-[#0c47ba]/48 px-5 py-4 text-[26px] font-semibold text-white placeholder-white/60 focus:border-white focus:outline-none"
            />
          </label>
        </div>

        {/* Queue input */}
        <div className="flex flex-col gap-4 border-t border-white/15 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[32px] font-bold text-white">
              Hàng chờ lượt tiếp theo ({draftQueue.length})
            </h3>
            <span className="text-[26px] text-white/75">
              Có thể nhập nhiều tên cách nhau dấu phẩy
            </span>
          </div>

          <form onSubmit={handleAddToQueue} className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={newPlayerInput}
              onChange={(e) => setNewPlayerInput(e.target.value)}
              placeholder="Ví dụ: Chi, Dũng, Thảo, Minh..."
              className="flex-1 rounded-2xl border border-white/30 bg-[#0c47ba]/48 px-5 py-4 text-[26px] font-medium text-white placeholder-white/60 focus:border-orange-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[68px] shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-2xl bg-orange-500 px-8 py-4 text-[26px] font-bold text-white transition-colors hover:bg-orange-400"
            >
              <Plus className="h-8 w-8 text-white" />
              <span>Thêm</span>
            </button>
          </form>

          {draftQueue.length > 0 ? (
            <ul className="grid max-h-56 grid-cols-1 gap-3 overflow-y-auto pr-1 md:grid-cols-2">
              {draftQueue.map((person, index) => (
                <li
                  key={`${person}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/25 bg-[#1051cc]/44 px-5 py-3"
                >
                  <span className="truncate text-[26px] font-semibold text-white">
                    {index + 1}. {person}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveQueueItem(index)}
                    aria-label={`Xóa ${person}`}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 text-orange-400 transition-colors hover:bg-orange-500 hover:text-white"
                  >
                    <Trash2 className="h-6 w-6" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[26px] text-white/70">
              Chưa có ai trong hàng chờ — bạn vẫn có thể chơi ngay giữa hai người!
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-4 border-t border-white/15 pt-5">
          {canClose && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="inline-flex min-h-[68px] items-center justify-center whitespace-nowrap rounded-2xl border border-white/30 bg-white/10 px-8 py-4 text-[26px] font-bold text-white transition-colors hover:bg-white/20"
            >
              Hủy
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex min-h-[68px] items-center justify-center gap-3 whitespace-nowrap rounded-2xl bg-orange-500 px-10 py-4 text-[28px] font-extrabold text-white shadow-lg transition-colors hover:bg-orange-400"
          >
            <Play className="h-8 w-8 fill-white text-white" />
            <span>Sẵn sàng chơi ngay</span>
          </button>
        </div>
      </div>
    </div>
  );
}
