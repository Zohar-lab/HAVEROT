import { useEffect, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { SYMBOL_FAMILIES } from '../data/symbols';
import { LIMITS } from '../lib/validation';
import { createCustomSymbol } from '../lib/workspaceService';
import type { UserProfile } from '../types';

interface CustomSymbolModalProps {
  open: boolean;
  me: UserProfile;
  onClose: () => void;
  onCreated?: (word: string) => void;
}

const EMOJI_PRESETS = [
  '⭐', '🌟', '🎉', '🎨', '🎵', '⚽', '🎲', '📚',
  '🧪', '🌱', '🐶', '🐱', '🍎', '🍕', '🍦', '🚌',
  '🏠', '🏫', '💻', '🎧', '🧩', '🧸', '❤️', '🙏',
  '👏', '👍', '😊', '🤝', '⏰', '🔔', '🌞', '🌈',
];

export function CustomSymbolModal({
  open,
  me,
  onClose,
  onCreated,
}: CustomSymbolModalProps) {
  const [word, setWord] = useState('');
  const [niqqudWord, setNiqqudWord] = useState('');
  const [emoji, setEmoji] = useState('⭐');
  const [familyId, setFamilyId] = useState('custom');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setWord('');
    setNiqqudWord('');
    setEmoji('⭐');
    setFamilyId('custom');
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = word.trim();
    if (!trimmed) {
      setError('יש להזין מילה או ביטוי קצר לסמל.');
      return;
    }
    setSaving(true);
    try {
      await createCustomSymbol(me, {
        word: trimmed,
        niqqudWord: niqqudWord.trim(),
        emoji: emoji.trim() || '⭐',
        familyId,
      });
      onCreated?.(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'לא ניתן היה לשמור את הסמל.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-symbol-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h3 id="custom-symbol-title" className="text-base font-bold text-slate-900">
              הוספת סמל אישי לכיתה
            </h3>
            <p className="text-xs text-slate-500">
              הסמל יהיה זמין למורים ולתלמידים בדומיין שלך בלבד
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="custom-sym-word" className="text-xs font-semibold text-slate-700 block">
              מילה או ביטוי קצר *
            </label>
            <input
              id="custom-sym-word"
              type="text"
              maxLength={LIMITS.CUSTOM_SYMBOL_WORD_MAX}
              value={word}
              onChange={(e) => setWord(e.target.value)}
              placeholder="למשל: שיעור רובוטיקה"
              autoFocus
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-sym-niqqud" className="text-xs font-semibold text-slate-700 block">
              גרסה מנוקדת לתלמידים (אופציונלי)
            </label>
            <input
              id="custom-sym-niqqud"
              type="text"
              maxLength={LIMITS.CUSTOM_SYMBOL_NIQQUD_MAX}
              value={niqqudWord}
              onChange={(e) => setNiqqudWord(e.target.value)}
              placeholder="למשל: שִׁעוּר רוֹבּוֹטִיקָה"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-sym-family" className="text-xs font-semibold text-slate-700 block">
              קטגוריה בלוח
            </label>
            <select
              id="custom-sym-family"
              value={familyId}
              onChange={(e) => setFamilyId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-blue-500"
            >
              <option value="custom">סמלים אישיים של בית הספר</option>
              {SYMBOL_FAMILIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-700 block">בחירת סמלון</span>
            <div className="grid grid-cols-8 gap-1.5">
              {EMOJI_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setEmoji(preset)}
                  className={`h-9 rounded-lg border text-lg flex items-center justify-center cursor-pointer transition-colors ${
                    emoji === preset
                      ? 'bg-blue-50 border-blue-500 shadow-xs'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'שומר...' : 'הוסף ללוח'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
