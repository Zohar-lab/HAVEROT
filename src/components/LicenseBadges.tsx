interface LicenseBadgesProps {
  compact?: boolean;
  isStudent?: boolean;
}

const LICENSE_ITEMS = [
  {
    key: 'copyright',
    label: 'זכויות יוצרים שמורות',
    studentLabel: 'זְכוּיוֹת יוֹצְרִים שְׁמוּרוֹת',
    note: '© כל הזכויות שמורות ליוצר',
    color: 'bg-slate-100 border-slate-300 text-slate-800',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M14.8 9.2a4 4 0 1 0 0 5.6" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'free-use',
    label: 'שימוש חופשי',
    studentLabel: 'שִׁמּוּשׁ חָפְשִׁי',
    note: 'חופשי לשימוש חינוכי ואישי',
    color: 'bg-[#EFF8F3] border-[#B7DFC9] text-[#18442D]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M8.5 12.4l2.4 2.4 4.8-5.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'non-commercial',
    label: 'לא מסחרי',
    studentLabel: 'לֹא מִסְחָרִי',
    note: 'אסור למכירה או הפקת רווח',
    color: 'bg-[#FDF2F4] border-[#EBC0CA] text-[#5C1F2F]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 6.8v10.4" strokeLinecap="round" />
        <path
          d="M14.3 9.2c0-1-1-1.7-2.3-1.7s-2.3.7-2.3 1.7c0 2.4 4.6 1.5 4.6 3.9 0 1-1 1.7-2.3 1.7s-2.3-.7-2.3-1.7"
          strokeLinecap="round"
        />
        <path d="M5.5 5.5l13 13" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'no-transfer',
    label: 'ללא העברה',
    studentLabel: 'לְלֹא הַעֲבָרָה',
    note: 'ללא העברת זכויות או הפצה מחדש',
    color: 'bg-[#FEF5EE] border-[#EFC9AB] text-[#5E2F12]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M8 10h7l-2-2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M16 14H9l2 2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5.5 5.5l13 13" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'no-derivatives',
    label: 'ללא נגזרות',
    studentLabel: 'לְלֹא נִגְזָרוֹת',
    note: 'ללא שינוי, עריכה או יצירת גרסאות נגזרות',
    color: 'bg-[#F5F1FC] border-[#D3C4EE] text-[#3B266B]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M8 10.2h8M8 13.8h8" strokeLinecap="round" />
      </svg>
    ),
  },
];

export function LicenseBadges({ compact = false, isStudent = false }: LicenseBadgesProps) {
  const year = new Date().getFullYear();

  if (compact) {
    return (
      <div
        className="flex flex-wrap items-center gap-1.5"
        aria-label="זכויות יוצרים ותנאי שימוש"
      >
        {LICENSE_ITEMS.map((item) => (
          <span
            key={item.key}
            title={item.note}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ${item.color}`}
          >
            <span className="shrink-0" aria-hidden="true">
              {item.icon}
            </span>
            <span>{isStudent ? item.studentLabel : item.label}</span>
          </span>
        ))}
        <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap">
          © {year}
        </span>
      </div>
    );
  }

  return (
    <section className="rounded-2xl bg-[#FAFBFD] border border-slate-200/90 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs sm:text-sm font-bold text-slate-900">
          {isStudent
            ? 'זְכוּיוֹת יוֹצְרִים וּתְנָאֵי שִׁמּוּשׁ'
            : `זכויות יוצרים ורישיון שימוש · © ${year}`}
        </div>
        <span className="text-[11px] font-medium text-slate-500" dir="ltr">
          © {year} ZOHARRB@Gmail.com
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {LICENSE_ITEMS.map((item) => (
          <div
            key={item.key}
            className={`rounded-xl border px-3 py-2.5 flex items-start gap-2 ${item.color}`}
          >
            <span className="shrink-0 mt-0.5" aria-hidden="true">
              {item.icon}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold leading-snug">
                {isStudent ? item.studentLabel : item.label}
              </div>
              {!isStudent && (
                <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                  {item.note}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">
        {isStudent
          ? 'הָאֲפְּלִיקַצְיָה חָפְשִׁית לְשִׁמּוּשׁ בְּבֵית הַסֵּפֶר. לֹא מוֹכְרִים, לֹא מַעֲבִירִים וְלֹא מְשַׁנִּים אוֹתָהּ.'
          : 'כל הזכויות שמורות למפתח. מותר להשתמש באפליקציה באופן חופשי למטרות חינוכיות ולא מסחריות בלבד, ללא זכות העברה או הפצה מחדש וללא יצירת גרסאות נגזרות או שינויים.'}
      </p>
    </section>
  );
}
