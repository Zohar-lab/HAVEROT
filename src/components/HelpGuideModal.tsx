import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  HeartHandshake,
  MessageSquarePlus,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  HELP_SECTIONS,
  resolveTopicAudience,
  type HelpAudience,
  type HelpSection,
  type HelpTopicId,
} from '../data/helpContent';
import { stripNiqqud } from '../data/symbolNiqqud';
import { stopSpeech, useHebrewSpeech } from '../hooks/useHebrewSpeech';
import { LicenseBadges } from './LicenseBadges';

interface HelpGuideModalProps {
  open: boolean;
  defaultAudience: HelpAudience;
  initialTopicId?: HelpTopicId | null;
  conversationEnabled?: boolean;
  onClose: () => void;
  onOpenAbout: () => void;
  onOpenFeedback?: () => void;
}

export function HelpGuideModal({
  open,
  defaultAudience,
  initialTopicId = null,
  conversationEnabled = false,
  onClose,
  onOpenAbout,
  onOpenFeedback,
}: HelpGuideModalProps) {
  const [audience, setAudience] = useState<HelpAudience>(defaultAudience);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTopicId, setActiveTopicId] = useState<HelpTopicId | null>(initialTopicId);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const { speak } = useHebrewSpeech();

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        stopSpeech();
      }
      return;
    }
    wasOpenRef.current = true;
    if (initialTopicId) {
      const targetAud = resolveTopicAudience(initialTopicId, defaultAudience);
      setAudience(targetAud);
      setActiveTopicId(initialTopicId);
    } else {
      setAudience(defaultAudience);
      setActiveTopicId(null);
    }
    setSearchQuery('');
  }, [open, initialTopicId, defaultAudience]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        stopSpeech();
      }
    };
  }, []);

  // Smoothly scroll focused topic into view when opened via (i) or index click
  useEffect(() => {
    if (!open || !activeTopicId) return;
    const timer = window.setTimeout(() => {
      const el = contentRef.current?.querySelector(
        `[data-help-topic="${activeTopicId}"]`,
      ) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, activeTopicId, audience]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const audienceSections = useMemo(
    () => HELP_SECTIONS.filter((sec) => sec.audience === audience),
    [audience],
  );

  const normalizedQuery = stripNiqqud(searchQuery.trim().toLowerCase());

  const filteredSections = useMemo(() => {
    if (!normalizedQuery) return audienceSections;
    return audienceSections.filter((sec) => {
      const haystack = stripNiqqud(
        [
          sec.indexLabel,
          sec.title,
          sec.summary,
          ...sec.paragraphs,
          ...(sec.bullets || []),
          sec.callout || '',
          ...sec.keywords,
        ]
          .join(' ')
          .toLowerCase(),
      );
      return haystack.includes(normalizedQuery);
    });
  }, [audienceSections, normalizedQuery]);

  if (!open) return null;

  const isStudentTab = audience === 'student';

  const handleReadSection = (sec: HelpSection) => {
    const plainText = stripNiqqud(
      [sec.title, sec.summary, ...sec.paragraphs, ...(sec.bullets || [])].join('. '),
    );
    speak(plainText, true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-title"
    >
      <div
        dir="rtl"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] text-[#2571AD] flex items-center justify-center shrink-0">
              <BookOpen className="w-[18px] h-[18px]" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h2
                id="help-guide-title"
                className="text-base sm:text-lg font-bold text-slate-900 leading-tight truncate"
              >
                {isStudentTab ? 'מַדְרִיךְ לַתַּלְמִיד — עֶזְרָה פְּשׁוּטָה' : 'מדריך למורים וצוות חינוכי'}
              </h2>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {isStudentTab
                  ? 'הֶסְבֵּרִים קְצָרִים וּמְנֻקָּדִים עִם אֶפְשָׁרוּת הַקְרָאָה'
                  : 'תיווך שיחה, קישור סמלים וחיבור יחס/ו׳, כלי מורה ב-PIN ובטיחות'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isStudentTab && onOpenFeedback && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFeedback();
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF8F3] hover:bg-[#dff1e7] border border-[#C5E4D3] text-xs font-semibold text-[#18442D] cursor-pointer transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#2B8255]" />
                שליחת משוב
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAbout();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-blue-600" />
              {isStudentTab ? 'אוֹדוֹת' : 'אודות ומפתח'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור מדריך"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Audience Switcher + Live Search */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center gap-3">
          <div
            className="grid grid-cols-2 p-1 bg-slate-200/70 rounded-xl shrink-0 sm:w-[290px]"
            role="tablist"
            aria-label="בחר קהל יעד למדריך"
          >
            <button
              type="button"
              role="tab"
              aria-selected={audience === 'student'}
              onClick={() => {
                stopSpeech();
                setAudience('student');
                setActiveTopicId(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                audience === 'student'
                  ? 'bg-white text-[#173D5C] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2571AD]" />
              מַדְרִיךְ לַתַּלְמִיד
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={audience === 'teacher'}
              onClick={() => {
                stopSpeech();
                setAudience('teacher');
                setActiveTopicId(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                audience === 'teacher'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 text-[#2B8255]" />
              מדריך למורה
            </button>
          </div>

          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isStudentTab
                  ? 'חִפּוּשׂ בַּמַּדְרִיךְ (לְמָשָׁל: ו-, גְּרִירָה, הֲרָמַת יָד, קוֹל, כְּתִיבָה)...'
                  : 'חיפוש במדריך (למשל: PIN, יחס, גרירה, למידה, מארח, הצפנה)...'
              }
              className="w-full pr-9 pl-3 py-2 text-base sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
            />
          </div>
        </div>

        {/* Two-Column Body: Index + Content */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Index Sidebar */}
          <nav
            aria-label="אינדקס נושאים"
            className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-l border-slate-100 bg-[#FAFBFD] p-3 overflow-x-auto md:overflow-y-auto workspace-scroll"
          >
            <div className="text-[11px] font-bold text-slate-500 px-2 pb-2 hidden md:block">
              {isStudentTab ? 'אִינְדֶּקְס נוֹשְׂאִים' : 'אינדקס נושאים'}
            </div>
            <div className="flex md:flex-col gap-1 min-w-max md:min-w-0">
              {filteredSections.map((sec) => {
                const isActive = activeTopicId === sec.id;
                return (
                  <button
                    key={`${sec.audience}-${sec.id}`}
                    type="button"
                    onClick={() => setActiveTopicId(sec.id)}
                    className={`text-right px-3 py-2 rounded-xl text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap md:whitespace-normal leading-snug ${
                      isActive
                        ? 'bg-[#F0F7FC] text-[#173D5C] border border-[#CFE3F3]'
                        : 'text-slate-700 hover:bg-slate-100/90 border border-transparent'
                    }`}
                  >
                    {sec.indexLabel}
                  </button>
                );
              })}
              {filteredSections.length === 0 && (
                <div className="text-xs text-slate-400 px-2 py-2">
                  {isStudentTab ? 'לֹא נִמְצְאוּ תּוֹצָאוֹת' : 'לא נמצאו נושאים תואמים'}
                </div>
              )}
            </div>
          </nav>

          {/* Content Stream */}
          <div
            ref={contentRef}
            className="md:col-span-8 lg:col-span-9 p-4 sm:p-6 overflow-y-auto workspace-scroll space-y-4 bg-white"
          >
            {filteredSections.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700">
                  {isStudentTab
                    ? 'לֹא מָצָאנוּ הֶסְבֵּר לַחִפּוּשׂ הַזֶּה.'
                    : 'לא נמצאו סעיפים התואמים לחיפוש.'}
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  {isStudentTab ? 'הַצֵּג אֶת כָּל הַמַּדְרִיךְ' : 'נקה חיפוש'}
                </button>
              </div>
            ) : (
              filteredSections.map((sec) => {
                const isHighlighted = activeTopicId === sec.id;
                return (
                  <article
                    key={`${sec.audience}-${sec.id}`}
                    data-help-topic={sec.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition-colors scroll-mt-4 ${
                      isHighlighted
                        ? 'bg-[#F6FAFE] border-[#9EC5E6] shadow-[0_1px_4px_rgba(37,113,173,0.1)]'
                        : 'bg-white border-slate-200/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-blue-700 mb-1">
                          {sec.indexLabel}
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                          {sec.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleReadSection(sec)}
                        aria-label={`הקרא את הסעיף ${stripNiqqud(sec.title)}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#EFF8F3] hover:bg-[#e1f1e8] border border-[#C5E4D3] text-[#18442D] text-[11px] font-semibold shrink-0 cursor-pointer transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {isStudentTab ? 'הַקְרֵא לִי' : 'הקרא'}
                        </span>
                      </button>
                    </div>

                    <p
                      className={`text-slate-700 font-medium leading-relaxed ${
                        isStudentTab ? 'text-[15px] sm:text-base' : 'text-sm'
                      }`}
                    >
                      {sec.summary}
                    </p>

                    {sec.paragraphs.map((p, idx) => (
                      <p
                        key={idx}
                        className={`text-slate-600 leading-relaxed ${
                          isStudentTab ? 'text-[15px]' : 'text-sm'
                        }`}
                      >
                        {p}
                      </p>
                    ))}

                    {sec.bullets && sec.bullets.length > 0 && (
                      <ul
                        className={`space-y-1.5 pr-4 list-disc text-slate-700 leading-relaxed ${
                          isStudentTab ? 'text-[15px]' : 'text-sm'
                        }`}
                      >
                        {sec.bullets.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}

                    {sec.callout && (
                      <div className="rounded-xl bg-[#FEFAEB] border border-[#F0E1AE] px-3.5 py-2.5 text-[#55420E] text-xs sm:text-sm font-medium leading-relaxed">
                        {sec.callout}
                      </div>
                    )}
                  </article>
                );
              })
            )}

            <div className="pt-2 space-y-3 border-t border-slate-100">
              <div className="flex justify-center sm:justify-start">
                <LicenseBadges compact isStudent={isStudentTab} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAbout();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  <HeartHandshake className="w-4 h-4" />
                  {isStudentTab
                    ? 'אוֹדוֹת הָאֲפְּלִיקַצְיָה וּפְרָטֵי הַמְּפַתֵּחַ'
                    : 'אודות האפליקציה ופרטי המפתח (zoharrb@gmail.com)'}
                </button>
                {!isStudentTab && onOpenFeedback && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFeedback();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2B8255] hover:underline cursor-pointer"
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                    שליחת משוב למנהל העל
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                {isStudentTab
                  ? conversationEnabled
                    ? 'חֲזָרָה לַשִּׂיחָה'
                    : 'חֲזָרָה לָאִמּוּן'
                  : 'סגור מדריך'}
              </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
