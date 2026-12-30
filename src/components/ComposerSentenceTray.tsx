import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import { GripVertical, Keyboard, Volume2, X } from 'lucide-react';
import { PREFIX_TO_PREPOSITION } from '../data/prepositions';
import { getPunctuationDisplayLabel, isPunctuationWord } from '../data/punctuation';
import { resolveChipStyle, resolveIconId } from '../data/symbols';
import { getDisplayWord } from '../data/symbolNiqqud';
import {
  extractPrefixLetter,
  joinSentenceWithPrepositions,
} from '../lib/hebrewSentenceJoiner';
import { useDeviceProfile } from '../hooks/useDeviceProfile';
import type { SymbolToken } from '../types';
import { AacPictogram } from './AacPictogram';

interface ComposerSentenceTrayProps {
  tokens: ReadonlyArray<SymbolToken>;
  useNiqqud: boolean;
  niqqudLookup?: ReadonlyMap<string, string>;
  disabled?: boolean;
  compact?: boolean;
  emptyPlaceholder?: string;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onRemove: (index: number) => void;
  onSpeakToken?: (word: string) => void;
  /** Optional unified hybrid inline text input (CHG-002) */
  inlineInput?: {
    id?: string;
    value: string;
    inputRef?: RefObject<HTMLInputElement | null>;
    placeholder?: string;
    ariaLabel?: string;
    disabled?: boolean;
    maxLength?: number;
    onChange: (nextVal: string) => void;
    onKeyDown?: (e: ReactKeyboardEvent<HTMLInputElement>) => void;
  };
}

interface ChipRect {
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

interface DragSnapshot {
  idx: number;
  startX: number;
  startY: number;
  active: boolean;
  rects: ChipRect[];
}

interface DragVisualState {
  draggingIdx: number;
  dropTargetIdx: number;
  dx: number;
  dy: number;
  originRect: ChipRect;
  rects: ChipRect[];
}

function measureChipRects(container: HTMLDivElement | null, count: number): ChipRect[] {
  if (!container) return [];
  const results: ChipRect[] = [];
  for (let i = 0; i < count; i++) {
    const el = container.querySelector<HTMLElement>(`[data-composer-token-idx="${i}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      results.push({
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
      });
    }
  }
  return results;
}

function computeDropTargetFromPointer(
  cx: number,
  cy: number,
  rects: ChipRect[],
  fallbackIdx: number,
): number {
  if (rects.length === 0) return fallbackIdx;

  // Group into visual rows using vertical overlap tolerance
  let bestIdx = fallbackIdx;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    // Weight vertical distance slightly higher so dragging within a row feels stable
    const dx = cx - r.cx;
    const dy = (cy - r.cy) * 1.65;
    const dist = Math.hypot(dx, dy);
    if (dist < bestScore) {
      bestScore = dist;
      bestIdx = i;
    }
  }

  return bestIdx;
}

function computeShiftedSlot(itemIdx: number, fromIdx: number, toIdx: number): number {
  if (fromIdx === toIdx || itemIdx === fromIdx) return itemIdx;
  if (fromIdx < toIdx) {
    if (itemIdx > fromIdx && itemIdx <= toIdx) return itemIdx - 1;
  } else if (itemIdx >= toIdx && itemIdx < fromIdx) {
    return itemIdx + 1;
  }
  return itemIdx;
}

export function ComposerSentenceTray({
  tokens,
  useNiqqud,
  niqqudLookup,
  disabled = false,
  compact = false,
  emptyPlaceholder,
  onReorder,
  onRemove,
  onSpeakToken,
  inlineInput,
}: ComposerSentenceTrayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const activeInputRef = inlineInput?.inputRef ?? localInputRef;
  const { isEssential, isTouch, isKeyboard } = useDeviceProfile();

  const [dragVisual, setDragVisual] = useState<DragVisualState | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const dragSnapRef = useRef<DragSnapshot | null>(null);
  const currentTargetRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const snap = dragSnapRef.current;
      if (!snap) return;

      const rawDx = e.clientX - snap.startX;
      const rawDy = e.clientY - snap.startY;

      if (!snap.active) {
        if (Math.hypot(rawDx, rawDy) < 6) return;
        const freshRects = measureChipRects(containerRef.current, snap.rects.length || 0);
        if (freshRects.length > snap.idx) {
          snap.rects = freshRects;
        }
        snap.active = true;
        suppressClickRef.current = true;
        currentTargetRef.current = snap.idx;
      }

      const originRect = snap.rects[snap.idx];
      if (!originRect) return;

      const floatingCx = originRect.cx + rawDx;
      const floatingCy = originRect.cy + rawDy;
      const nextTarget = computeDropTargetFromPointer(
        floatingCx,
        floatingCy,
        snap.rects,
        snap.idx,
      );
      currentTargetRef.current = nextTarget;

      setDragVisual({
        draggingIdx: snap.idx,
        dropTargetIdx: nextTarget,
        dx: rawDx,
        dy: rawDy,
        originRect,
        rects: snap.rects,
      });
    };

    const finishDrag = () => {
      const snap = dragSnapRef.current;
      if (!snap) return;

      const from = snap.idx;
      const wasActive = snap.active;
      const finalTarget = currentTargetRef.current;

      dragSnapRef.current = null;
      currentTargetRef.current = null;
      setDragVisual(null);

      if (wasActive && finalTarget !== null && finalTarget !== from) {
        onReorderRef.current(from, finalTarget);
      }

      if (wasActive) {
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 90);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, []);

  const placeholderText =
    emptyPlaceholder ||
    (useNiqqud
      ? 'בָּחֲרוּ סְמָלִים מֵהַלּוּחַ אוֹ הַקְלִידוּ מִלָּה...'
      : 'בחרו סמלים מהלוח או הקלידו כאן...');

  const draggedToken =
    dragVisual !== null ? tokens[dragVisual.draggingIdx] ?? null : null;
  const draggedStyle = draggedToken ? resolveChipStyle(draggedToken.word) : null;

  const isInlineDisabled = Boolean(inlineInput?.disabled ?? disabled);

  const resolveChipLabel = (word: string): string => {
    const trimmed = word.trim();
    const punctLabel = getPunctuationDisplayLabel(trimmed, useNiqqud);
    if (punctLabel) return punctLabel;
    if (useNiqqud) {
      const prep = PREFIX_TO_PREPOSITION.get(trimmed);
      if (prep?.niqqud) return prep.niqqud;
    }
    return getDisplayWord(word, useNiqqud, niqqudLookup);
  };

  const simpleTokens = tokens.map((tok) => ({
    word: tok.word,
    niqqudWord: getDisplayWord(tok.word, true, niqqudLookup),
  }));
  const hasPrefixClitic = tokens.some((tok) => extractPrefixLetter(tok.word) !== null);
  const joinedSentence = joinSentenceWithPrepositions(simpleTokens, useNiqqud);
  const joinedPlainSentence = joinSentenceWithPrepositions(simpleTokens, false);

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        role="list"
        aria-label={useNiqqud ? 'סִדּוּר סְמָלִים בַּמִּשְׁפָּט' : 'סידור סמלים במשפט'}
        onClick={(e) => {
          if (
            inlineInput &&
            !isInlineDisabled &&
            e.target === e.currentTarget
          ) {
            activeInputRef.current?.focus();
          }
        }}
        className={`relative ${
          isEssential
            ? 'min-h-[42px] p-1 rounded-xl gap-1'
            : compact
              ? 'min-h-[46px] p-1.5 rounded-xl gap-1.5'
              : 'min-h-[60px] p-2 rounded-2xl gap-1.5'
        } bg-slate-50/90 border border-slate-300/90 flex flex-wrap items-center transition-colors ${
          dragVisual ? 'border-blue-400 bg-blue-50/25' : 'focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/15'
        } ${inlineInput && !isInlineDisabled ? 'cursor-text' : ''}`}
      >
        {tokens.length === 0 && !inlineInput && (
          <span className="text-xs sm:text-sm text-slate-400 px-2 leading-relaxed">
            {placeholderText}
          </span>
        )}

        {tokens.map((tok, idx) => {
          const style = resolveChipStyle(tok.word);
          const isDragging = dragVisual?.draggingIdx === idx;
          const isTarget =
            dragVisual !== null &&
            dragVisual.dropTargetIdx === idx &&
            dragVisual.draggingIdx !== idx;

          let shiftTransform: string | undefined;
          if (dragVisual && !isDragging) {
            const shiftedSlot = computeShiftedSlot(
              idx,
              dragVisual.draggingIdx,
              dragVisual.dropTargetIdx,
            );
            const fromRect = dragVisual.rects[idx];
            const toRect = dragVisual.rects[shiftedSlot];
            if (fromRect && toRect && shiftedSlot !== idx) {
              const tx = toRect.left - fromRect.left;
              const ty = toRect.top - fromRect.top;
              shiftTransform = `translate3d(${tx}px, ${ty}px, 0)`;
            } else {
              shiftTransform = 'translate3d(0, 0, 0)';
            }
          }

          return (
            <div
              key={`comp-${idx}-${tok.word}`}
              role="listitem"
              data-composer-token-idx={idx}
              tabIndex={disabled ? -1 : 0}
              aria-label={`${resolveChipLabel(tok.word)} (${idx + 1} מתוך ${tokens.length}). גררו לסידור רציף או השתמשו בחיצים`}
              style={
                dragVisual && !isDragging
                  ? {
                      transform: shiftTransform,
                      transition: prefersReducedMotion
                        ? 'none'
                        : 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)',
                      willChange: 'transform',
                    }
                  : undefined
              }
              onPointerDown={(e) => {
                if (disabled || tokens.length < 2) return;
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                if ((e.target as HTMLElement).closest('[data-composer-remove]')) return;
                e.preventDefault();
                const rects = measureChipRects(containerRef.current, tokens.length);
                dragSnapRef.current = {
                  idx,
                  startX: e.clientX,
                  startY: e.clientY,
                  active: false,
                  rects,
                };
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (disabled || suppressClickRef.current) return;
                onSpeakToken?.(tok.word);
              }}
              onKeyDown={(e) => {
                if (disabled) return;
                // In RTL layout: ArrowRight moves earlier (idx - 1), ArrowLeft moves later (idx + 1)
                if (e.key === 'ArrowRight' && idx > 0) {
                  e.preventDefault();
                  onReorder(idx, idx - 1);
                } else if (e.key === 'ArrowLeft' && idx < tokens.length - 1) {
                  e.preventDefault();
                  onReorder(idx, idx + 1);
                } else if (e.key === 'Delete' || e.key === 'Backspace') {
                  e.preventDefault();
                  onRemove(idx);
                } else if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSpeakToken?.(tok.word);
                }
              }}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-2 py-1.5 rounded-xl border text-xs sm:text-sm font-bold leading-normal select-none touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${style.chipClass} ${
                disabled
                  ? 'opacity-65 cursor-default'
                  : tokens.length > 1
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-pointer'
              } ${
                isDragging
                  ? 'opacity-25 border-dashed border-blue-500 bg-blue-50/40 shadow-none'
                  : isTarget
                    ? 'ring-2 ring-blue-500/50'
                    : 'hover:brightness-[0.98]'
              }`}
            >
              {tokens.length > 1 && !disabled && (
                <GripVertical
                  className="w-3.5 h-3.5 opacity-45 shrink-0 pointer-events-none"
                  aria-hidden="true"
                />
              )}
              <span className={style.iconTintClass} aria-hidden="true">
                <AacPictogram
                  iconId={resolveIconId(tok.word)}
                  className={isPunctuationWord(tok.word) ? 'w-5 h-5' : 'w-4 h-4'}
                />
              </span>
              {!isPunctuationWord(tok.word) && <span>{resolveChipLabel(tok.word)}</span>}
              {!disabled && (
                <button
                  type="button"
                  data-composer-remove="true"
                  aria-label={
                    useNiqqud
                      ? `הָסֵר ${resolveChipLabel(tok.word)}`
                      : `הסר ${resolveChipLabel(tok.word)}`
                  }
                  title={useNiqqud ? 'הָסֵר מִלָּה' : 'הסר מילה'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(idx);
                  }}
                  className="w-6 h-6 rounded-md inline-flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {/* Unified Hybrid Free-Typing Input inside the exact same bar (CHG-002) */}
        {inlineInput && (
          <div className={`flex-1 flex items-center gap-1 px-1 py-0.5 ${isEssential ? 'min-w-[96px]' : 'min-w-[160px]'}`}>
            {!isEssential && (
              <button
                type="button"
                disabled={isInlineDisabled}
                onClick={() => activeInputRef.current?.focus()}
                aria-label={useNiqqud ? 'הַקְלָדָה חָפְשִׁית' : 'הקלדה חופשית במקלדת'}
                title={useNiqqud ? 'הַקְלֵד מִלָּה' : 'הקלד מילה'}
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
              >
                <Keyboard className="w-4 h-4" />
              </button>
            )}
            <input
              ref={activeInputRef}
              id={inlineInput.id}
              type="text"
              value={inlineInput.value}
              disabled={isInlineDisabled}
              maxLength={inlineInput.maxLength}
              onChange={(e) => inlineInput.onChange(e.target.value)}
              onKeyDown={inlineInput.onKeyDown}
              placeholder={inlineInput.placeholder || placeholderText}
              aria-label={
                inlineInput.ariaLabel ||
                (useNiqqud
                  ? 'שׁוּרַת הַמִּשְׁפָּט וְהַקְלָדָה חָפְשִׁית'
                  : 'שורת המשפט והקלדה חופשית')
              }
              className="w-full min-h-[38px] bg-transparent border-0 text-sm sm:text-base font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-default disabled:text-slate-500"
            />
          </div>
        )}
      </div>

      {/* Continuous Floating Ghost Chip that smoothly follows the pointer */}
      {dragVisual && draggedToken && draggedStyle && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: dragVisual.originRect.left,
            top: dragVisual.originRect.top,
            minWidth: dragVisual.originRect.width,
            height: dragVisual.originRect.height,
            transform: `translate3d(${dragVisual.dx}px, ${dragVisual.dy}px, 0) scale(1.06)`,
            transition: prefersReducedMotion ? 'none' : 'box-shadow 120ms ease',
            zIndex: 80,
            pointerEvents: 'none',
            willChange: 'transform',
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-bold leading-normal select-none shadow-2xl ring-2 ring-blue-500/70 ${draggedStyle.chipClass}`}
        >
          <GripVertical className="w-3.5 h-3.5 opacity-60 shrink-0" />
          <span className={draggedStyle.iconTintClass}>
            <AacPictogram
              iconId={resolveIconId(draggedToken.word)}
              className={isPunctuationWord(draggedToken.word) ? 'w-5 h-5' : 'w-4 h-4'}
            />
          </span>
          {!isPunctuationWord(draggedToken.word) && (
            <span>{resolveChipLabel(draggedToken.word)}</span>
          )}
        </div>
      )}

      {/* Live Hebrew-joined preview when prefix clitics (ב-, ל-, מ-, כ-) are used */}
      {hasPrefixClitic && joinedSentence && (
        <div
          dir="rtl"
          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#F0F7FC] border border-[#CFE3F3] text-[#173D5C]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-[#2571AD] shrink-0">
              {useNiqqud ? 'כָּךְ זֶה נִקְרָא:' : 'כך זה נקרא:'}
            </span>
            <span className="text-sm sm:text-base font-bold truncate leading-normal">
              {joinedSentence}
            </span>
          </div>
          {onSpeakToken && !disabled && (
            <button
              type="button"
              onClick={() => onSpeakToken(joinedPlainSentence)}
              aria-label={useNiqqud ? 'הַקְרֵא מִשְׁפָּט מְחֻבָּר' : 'הקרא משפט מחובר'}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#2571AD] hover:bg-white/80 cursor-pointer shrink-0 transition-colors"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {tokens.length > 1 && !disabled && !compact && !isEssential && (
        <p className="text-[11px] text-slate-400 px-1">
          {useNiqqud
            ? 'גִּרְרוּ סֵמֶל בְּחָפְשִׁיּוּת לְסִדּוּר רָצִיף שֶׁל סֵדֶר הַמִּלִּים בַּמִּשְׁפָּט'
            : isTouch
              ? 'טיפ: גררו כל סמל ברציפות לסידור סדר המילים במשפט'
              : isKeyboard
                ? 'טיפ: מקשי החיצים (← / →) מזיזים סמל, Delete מסיר, או גררו בעכבר'
                : 'טיפ: גררו כל סמל ברציפות (או השתמשו בחיצים) לסידור סדר המילים במשפט'}
        </p>
      )}
    </div>
  );
}
