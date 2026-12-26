import { useEffect, useState } from 'react';
import { BookTemplate, Volume2, X } from 'lucide-react';
import { LESSON_TEMPLATE_TOPICS } from '../data/lessonTemplates';

interface LessonTemplatesModalProps {
  open: boolean;
  useNiqqud: boolean;
  onClose: () => void;
  onSelectPhrase: (phrase: string, emoji: string) => void;
  onSpeakPhrase: (phrase: string) => void;
}

export function LessonTemplatesModal({
  open,
  useNiqqud,
  onClose,
  onSelectPhrase,
  onSpeakPhrase,
}: LessonTemplatesModalProps) {
  const [activeTopicId, setActiveTopicId] = useState(LESSON_TEMPLATE_TOPICS[0].id);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeTopic =
    LESSON_TEMPLATE_TOPICS.find((t) => t.id === activeTopicId) || LESSON_TEMPLATE_TOPICS[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-templates-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#EFF8F3] border border-[#C5E4D3] text-[#2B8255] flex items-center justify-center">
              <BookTemplate className="w-4 h-4" />
            </span>
            <div>
              <h3 id="lesson-templates-title" className="text-base font-bold text-slate-900">
                {useNiqqud ? 'תַּבְנִיּוֹת מִשְׁפָּטִים לַשִּׁעוּר' : 'תבניות משפטים לפי נושא שיעור'}
              </h3>
              <p className="text-xs text-slate-500">
                {useNiqqud
                  ? 'לַחֲצוּ עַל מִשְׁפָּט כְּדֵי לְהַכְנִיסוֹ לַשִּׂיחָה'
                  : 'לחצו להוספה ישירה לשורת הכתיבה או להקראה מהירה'}
              </p>
            </div>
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

        <div className="p-5 space-y-4 overflow-y-auto workspace-scroll">
          <div className="flex flex-wrap gap-1.5">
            {LESSON_TEMPLATE_TOPICS.map((topic) => {
              const selected = topic.id === activeTopic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setActiveTopicId(topic.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? `${topic.accentClass} shadow-xs`
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {useNiqqud ? topic.niqqudLabel : topic.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            {activeTopic.phrases.map((phrase) => {
              const display = useNiqqud ? phrase.niqqudText : phrase.text;
              return (
                <div
                  key={phrase.id}
                  className="flex items-center gap-2 bg-slate-50 border border-slate-200/80 hover:border-blue-300 rounded-xl p-2 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPhrase(phrase.text, phrase.emoji);
                      onClose();
                    }}
                    className="flex-1 flex items-center gap-3 text-right px-2 py-1.5 rounded-lg hover:bg-white cursor-pointer transition-colors min-w-0"
                  >
                    <span className="text-xl shrink-0" aria-hidden="true">
                      {phrase.emoji}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 leading-snug">
                      {display}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpeakPhrase(phrase.text)}
                    aria-label={`הקרא: ${phrase.text}`}
                    title="הקרא"
                    className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
