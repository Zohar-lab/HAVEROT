interface LicenseBadgesProps {
  compact?: boolean;
  isStudent?: boolean;
}

/**
 * Standard internationally recognized copyright & license symbols:
 * ©  (Copyright — All Rights Reserved)
 * ↗  (Educational / Free Use — open check mark)
 * NC (Non-Commercial — crossed currency circle)
 * ND (No Derivatives — equals sign in circle, Creative Commons standard)
 * NT (No Transfer / Redistribution — crossed transfer arrows)
 */
const LICENSE_SYMBOLS = [
  {
    key: 'copyright',
    ariaLabel: '© כל הזכויות שמורות',
    title: '© כל הזכויות שמורות ליוצר',
    color: 'text-slate-700 border-slate-300 bg-slate-50',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M15 9.2a4.1 4.1 0 1 0 0 5.6" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'non-commercial',
    ariaLabel: 'NC שימוש לא מסחרי',
    title: 'NC — שימוש לא מסחרי (אסור למכירה או להפקת רווח)',
    color: 'text-[#5C1F2F] border-[#EBC0CA] bg-[#FDF2F4]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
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
    key: 'no-derivatives',
    ariaLabel: 'ND ללא נגזרות',
    title: 'ND — ללא נגזרות או שינויים (=)',
    color: 'text-[#3B266B] border-[#D3C4EE] bg-[#F5F1FC]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" strokeWidth="1.9" />
        <path d="M8 10h8M8 14h8" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'no-transfer',
    ariaLabel: 'ללא העברה או הפצה מחדש',
    title: 'ללא העברת זכויות או הפצה מחדש',
    color: 'text-[#5E2F12] border-[#EFC9AB] bg-[#FEF5EE]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M8 10h7l-2-2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M16 14H9l2 2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5.4 5.4l13.2 13.2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'free-educational',
    ariaLabel: 'שימוש חינוכי חופשי',
    title: 'חופשי לשימוש חינוכי ואישי',
    color: 'text-[#18442D] border-[#B7DFC9] bg-[#EFF8F3]',
    icon: (
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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
        className="inline-flex flex-wrap items-center gap-1.5"
        dir="ltr"
        aria-label={
          isStudent ? 'סִמְלֵי זְכוּיוֹת יוֹצְרִים' : 'סימני זכויות יוצרים ורישיון (CC BY-NC-ND)'
        }
      >
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-300 bg-slate-50 text-[11px] font-bold text-slate-700 leading-none"
          title={`© ${year} · כל הזכויות שמורות ליוצר`}
        >
          © {year}
        </span>
        {LICENSE_SYMBOLS.slice(1).map((item) => (
          <span
            key={item.key}
            title={item.title}
            aria-label={item.ariaLabel}
            className={`w-6 h-6 rounded-full border inline-flex items-center justify-center shrink-0 ${item.color}`}
          >
            {item.icon}
          </span>
        ))}
      </div>
    );
  }

  return (
    <section
      className="rounded-2xl bg-[#FAFBFD] border border-slate-200/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
      aria-label="סימני זכויות יוצרים ורישיון"
    >
      <div className="flex items-center gap-2 flex-wrap" dir="ltr">
        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-800"
          title={`© ${year} ZOHARRB@Gmail.com`}
        >
          © {year}
        </span>
        {LICENSE_SYMBOLS.map((item) => (
          <span
            key={item.key}
            title={item.title}
            aria-label={item.ariaLabel}
            className={`w-8 h-8 rounded-full border inline-flex items-center justify-center shrink-0 shadow-2xs ${item.color}`}
          >
            {item.icon}
          </span>
        ))}
        <span
          className="px-2 py-0.5 rounded-md border border-slate-200 bg-white text-[11px] font-mono font-semibold text-slate-600"
          title="Creative Commons — Attribution-NonCommercial-NoDerivatives"
        >
          CC · BY-NC-ND
        </span>
      </div>

      <span className="text-[11px] font-mono text-slate-500" dir="ltr">
        © {year} ZOHARRB@Gmail.com
      </span>
    </section>
  );
}
