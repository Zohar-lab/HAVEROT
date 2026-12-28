import { useEffect, useState } from 'react';
import { BookTemplate, Compass, MessageCircleHeart, Volume2, X } from 'lucide-react';
import { LESSON_TEMPLATE_TOPICS } from '../data/lessonTemplates';
import { SOCIAL_AND_CONTEXT_CATEGORIES } from '../data/socialAndScheduleDefaults';

export interface ExtraTemplatePhrase {
  id: string;
  text: string;
  niqqudText: string;
  emoji: string;
  kind: 'social_script' | 'context_board';
}

interface LessonTemplatesModalProps {
  open: boolean;
  useNiqqud: boolean;
  onClose: () => void;
  onSelectPhrase: (phrase: string, emoji: string) => void;
  onSpeakPhrase: (phrase: string) => void;
  extraPhrases?: ExtraTemplatePhrase[];
}

type ModalSection = 'lessons' | 'social_script' | 'context_board';

export function LessonTemplatesModal({
  open,
  useNiqqud,
  onClose,
  onSelectPhrase,
  onSpeakPhrase,
  extraPhrases = [],
}: LessonTemplatesModalProps) {
  const [section, setSection] = useState<ModalSection>('lessons');
  const [activeTopicId, setActiveTopicId] = useState(LESSON_TEMPLATE_TOPICS[0].id);
  const [activeSocialId, setActiveSocialId] = useState(
    SOCIAL_AND_CONTEXT_CATEGORIES.find((c) => c.kind === 'social_script')?.id || '',
  );
  const [activeContextId, setActiveContextId] = useState(
    SOCIAL_AND_CONTEXT_CATEGORIES.find((c) => c.kind === 'context_board')?.id || '',
  );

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

  const socialCategories = SOCIAL_AND_CONTEXT_CATEGORIES.filter((c) => c.kind === 'social_script');
  const contextCategories = SOCIAL_AND_CONTEXT_CATEGORIES.filter((c) => c.kind === 'context_board');

  const activeSocial =
    socialCategories.find((c) => c.id === activeSocialId) || socialCategories[0];
  const activeContext =
    contextCategories.find((c) => c.id === activeContextId) || contextCategories[0];

  const repoSocialExtras = extraPhrases.filter((p) => p.kind === 'social_script');
  const repoContextExtras = extraPhrases.filter((p) => p.kind === 'context_board');

  const displayedPhrases =
    section === 'lessons'
      ? activeTopic.phrases
      : section === 'social_script'
        ? [...(activeSocial?.phrases || []), ...repoSocialExtras]
        : [...(activeContext?.phrases || []), ...repoContextExtras];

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
                {useNiqqud ? 'תַּבְנִיּוֹת, תַּסְרִיטִים וְלוּחוֹת הֶקְשֵׁר' : 'תבניות שיעור, תסריטים ולוחות הקשר'}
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

        {/* Section Switcher */}
        <div className="px-5 pt-3 pb-1 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSection('lessons')}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                section === 'lessons' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <BookTemplate className="w-3.5 h-3.5" />
              <span>{useNiqqud ? 'לַשִּׁעוּר' : 'תבניות שיעור'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('social_script')}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                section === 'social_script' ? 'bg-white text-sky-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <MessageCircleHeart className="w-3.5 h-3.5" />
              <span>{useNiqqud ? 'תַּסְרִיטִים' : 'תסריטים חברתיים'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('context_board')}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                section === 'context_board' ? 'bg-white text-indigo-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{useNiqqud ? 'לוּחוֹת הֶקְשֵׁר' : 'לוחות הקשר'}</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto workspace-scroll">
          {section === 'lessons' && (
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
          )}

          {section === 'social_script' && (
            <div className="flex flex-wrap gap-1.5">
              {socialCategories.map((cat) => {
                const selected = cat.id === activeSocial?.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveSocialId(cat.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? `${cat.accentClass} shadow-xs`
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {useNiqqud ? cat.niqqudLabel : cat.label}
                  </button>
                );
              })}
            </div>
          )}

          {section === 'context_board' && (
            <div className="flex flex-wrap gap-1.5">
              {contextCategories.map((cat) => {
                const selected = cat.id === activeContext?.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveContextId(cat.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? `${cat.accentClass} shadow-xs`
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {useNiqqud ? cat.niqqudLabel : cat.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-2">
            {displayedPhrases.map((phrase) => {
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
