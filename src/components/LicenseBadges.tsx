interface LicenseBadgesProps {
  compact?: boolean;
  isStudent?: boolean;
}

/**
 * Standard internationally recognized copyright & license symbols:
 * ©  (Copyright — All Rights Reserved)
 * No-copy (crossed overlapping pages — ללא העתקה)
 * ND (No Derivatives — equals sign in circle, Creative Commons standard — ללא נגזרות)
 * NC (Non-Commercial — crossed currency circle)
 * ✓  (Free Educational/Personal Use — בשימוש חופשי)
 */
const LICENSE_SYMBOLS = [
  {
    key: 'no-copy',
    ariaLabel: 'ללא העתקה',
    title: 'ללא העתקה או הפצה מחדש',
    color: 'text-[#5E2F12] border-[#EFC9AB]/80 bg-[#FEF5EE]/85',
    icon: (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <rect x="9" y="9" width="10" height="10" rx="2" />
        <path d="M5 15V7a2 2 0 0 1 2-2h8" strokeLinecap="round" />
        <path d="M4.5 4.5l15 15" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'no-derivatives',
    ariaLabel: 'ND ללא נגזרות',
    title: 'ND — ללא נגזרות או שינויים (=)',
    color: 'text-[#3B266B] border-[#D3C4EE]/80 bg-[#F5F1FC]/85',
    icon: (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" strokeWidth="1.9" />
        <path d="M8 10h8M8 14h8" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'non-commercial',
    ariaLabel: 'NC שימוש לא מסחרי',
    title: 'NC — שימוש לא מסחרי',
    color: 'text-[#5C1F2F] border-[#EBC0CA]/80 bg-[#FDF2F4]/85',
    icon: (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 6.6v10.8" strokeLinecap="round" />
        <path
          d="M14.4 9.2c0-1-1-1.7-2.4-1.7s-2.4.7-2.4 1.7c0 2.4 4.8 1.5 4.8 3.9 0 1-1 1.7-2.4 1.7s-2.4-.7-2.4-1.7"
          strokeLinecap="round"
        />
        <path d="M5.4 5.4l13.2 13.2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'free-educational',
    ariaLabel: 'בשימוש חופשי',
    title: 'בשימוש חופשי וחינוכי',
    color: 'text-[#18442D] border-[#B7DFC9]/80 bg-[#EFF8F3]/85',
    icon: (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" strokeWidth="1.9" />
        <path d="M8.5 12.3l2.4 2.4 4.7-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
] as const;

export function LicenseBadges({ compact = false, isStudent = false }: LicenseBadgesProps) {
  const year = new Date().getFullYear();

  if (compact) {
    return (
      <div
        dir="rtl"
        aria-label={
          isStudent
            ? 'זְכוּיוֹת יוֹצְרִים'
            : 'זכויות יוצרים: ללא העתקה, ללא נגזרות, בשימוש חופשי — מפתח zoharrb@gmail.com'
        }
        className="inline-flex items-center flex-nowrap gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-xl border border-slate-300/75 bg-white/55 backdrop-blur-sm text-[11px] text-slate-700 whitespace-nowrap overflow-x-auto max-w-full shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <span
          className="inline-flex items-center gap-0.5 font-bold text-slate-800 shrink-0"
          dir="ltr"
          title={`© ${year} כל הזכויות שמורות`}
        >
          © {year}
        </span>

        <span className="inline-flex items-center gap-1 shrink-0" dir="ltr">
          {LICENSE_SYMBOLS.map((item) => (
            <span
              key={item.key}
              title={item.title}
              aria-label={item.ariaLabel}
              className={`w-5 h-5 rounded-full border inline-flex items-center justify-center shrink-0 ${item.color}`}
            >
              {item.icon}
            </span>
          ))}
        </span>

        <span className="text-slate-300 shrink-0" aria-hidden="true">
          |
        </span>

        <span className="font-medium text-slate-700 shrink-0">
          {isStudent
            ? 'לְלֹא הַעְתָּקָה · לְלֹא נִגְזָרוֹת · בְּשִׁמּוּשׁ חָפְשִׁי'
            : 'ללא העתקה · ללא נגזרות · בשימוש חופשי'}
        </span>

        <span className="text-slate-300 shrink-0" aria-hidden="true">
          ·
        </span>

        <span className="inline-flex items-center gap-1 shrink-0">
          <span className="text-slate-500">{isStudent ? 'מְפַתֵּחַ:' : 'מפתח:'}</span>
          <a
            href="mailto:zoharrb@gmail.com"
            dir="ltr"
            className="font-mono font-semibold text-blue-700 hover:underline"
          >
            zoharrb@gmail.com
          </a>
        </span>
      </div>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-xl bg-white/60 backdrop-blur-sm border border-slate-300/75 px-3.5 py-2 flex items-center flex-nowrap justify-between gap-3 whitespace-nowrap overflow-x-auto max-w-full shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      aria-label="זכויות יוצרים ורישיון"
    >
      <div className="inline-flex items-center gap-2 shrink-0">
        <span
          className="font-bold text-xs text-slate-800 shrink-0"
          dir="ltr"
          title={`© ${year} zoharrb@gmail.com`}
        >
          © {year}
        </span>
        <span className="inline-flex items-center gap-1 shrink-0" dir="ltr">
          {LICENSE_SYMBOLS.map((item) => (
            <span
              key={item.key}
              title={item.title}
              aria-label={item.ariaLabel}
              className={`w-6 h-6 rounded-full border inline-flex items-center justify-center shrink-0 ${item.color}`}
            >
              {item.icon}
            </span>
          ))}
        </span>
        <span className="text-xs font-medium text-slate-700 shrink-0">
          ללא העתקה · ללא נגזרות · בשימוש חופשי
        </span>
        <span
          className="px-1.5 py-0.5 rounded-md border border-slate-200 bg-white/80 text-[10px] font-mono font-semibold text-slate-600 shrink-0"
          dir="ltr"
        >
          CC · BY-NC-ND
        </span>
      </div>

      <span className="inline-flex items-center gap-1 text-xs shrink-0">
        <span className="text-slate-500">מפתח:</span>
        <a
          href="mailto:zoharrb@gmail.com"
          dir="ltr"
          className="font-mono font-semibold text-blue-700 hover:underline"
        >
          zoharrb@gmail.com
        </a>
      </span>
    </section>
  );
}
