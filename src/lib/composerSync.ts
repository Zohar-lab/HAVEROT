import { HEBREW_DICTIONARY_NIQQUD } from '../data/hebrewDictionary';
import { getDisplayWord, stripNiqqud, SYMBOL_NIQQUD_MAP } from '../data/symbolNiqqud';
import { joinSentenceWithPrepositions } from './hebrewSentenceJoiner';
import { LIMITS } from './validation';
import type { CustomSymbolDoc, SymbolToken } from '../types';

/**
 * Builds a combined lookup map (unvocalized Hebrew word -> Niqqud form) from
 * the Hebrew dictionary and any custom/repository symbols.
 */
export function buildNiqqudLookup(
  customSymbols: ReadonlyArray<Pick<CustomSymbolDoc, 'word' | 'niqqudWord'>> = [],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(HEBREW_DICTIONARY_NIQQUD)) {
    if (k && v) map.set(k, v);
  }
  for (const sym of customSymbols) {
    const clean = stripNiqqud(sym.word).trim();
    const niqqud = sym.niqqudWord?.trim();
    if (clean && niqqud) {
      map.set(clean, niqqud);
    }
  }
  return map;
}

/**
 * Moves a symbol token from `fromIndex` to `toIndex`, preserving array immutability.
 */
export function reorderComposerTokens(
  tokens: ReadonlyArray<SymbolToken>,
  fromIndex: number,
  toIndex: number,
): SymbolToken[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= tokens.length ||
    toIndex >= tokens.length ||
    fromIndex === toIndex
  ) {
    return [...tokens];
  }
  const next = [...tokens];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Formats the ordered symbol tokens as a single sentence string, vocalized or
 * unvocalized according to `useNiqqud`.
 */
export function formatComposerTokensLine(
  tokens: ReadonlyArray<SymbolToken>,
  useNiqqud: boolean,
  extraMap?: ReadonlyMap<string, string>,
): string {
  const simpleTokens = tokens.map((tok) => ({
    word: tok.word,
    niqqudWord: getDisplayWord(tok.word, true, extraMap).trim(),
  }));
  return joinSentenceWithPrepositions(simpleTokens, useNiqqud);
}

function formatManualSegmentForDisplay(
  manualText: string,
  useNiqqud: boolean,
  extraMap?: ReadonlyMap<string, string>,
): string {
  if (!manualText) return '';
  if (!useNiqqud) return stripNiqqud(manualText);

  // Preserve leading/trailing whitespace while keeping the actively-typed trailing
  // partial word unvocalized until a trailing space or suggestion commit confirms it.
  const endsWithSpace = /\s$/.test(manualText);
  const parts = manualText.split(/(\s+)/);
  let lastNonSpaceIdx = -1;
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (parts[i] && !/^\s+$/.test(parts[i])) {
      lastNonSpaceIdx = i;
      break;
    }
  }

  return parts
    .map((part, idx) => {
      if (!part || /^\s+$/.test(part)) return part;
      if (!endsWithSpace && idx === lastNonSpaceIdx) {
        return stripNiqqud(part);
      }
      const clean = stripNiqqud(part);
      const match = clean.match(/^([.,!?;:()\[\]"'״׳…]*)(.+?)([.,!?;:()\[\]"'״׳…]*)$/);
      if (!match) {
        return SYMBOL_NIQQUD_MAP[clean] || extraMap?.get(clean) || clean;
      }
      const [, lead, core, trail] = match;
      const vocalizedCore = SYMBOL_NIQQUD_MAP[core] || extraMap?.get(core) || core;
      return `${lead}${vocalizedCore}${trail}`;
    })
    .join('');
}

/**
 * Produces the synchronized text line shown in the free-text input box:
 * always starts with the symbol tokens in their current tray order (vocalized or
 * unvocalized per `useNiqqud`), followed by any manually typed text.
 */
export function formatSyncedTextInputValue(
  tokens: ReadonlyArray<SymbolToken>,
  manualText: string,
  useNiqqud: boolean,
  extraMap?: ReadonlyMap<string, string>,
): string {
  const tokensLine = formatComposerTokensLine(tokens, useNiqqud, extraMap);
  const manualLine = formatManualSegmentForDisplay(manualText, useNiqqud, extraMap);

  if (!tokensLine) {
    return manualLine;
  }
  if (!manualLine) {
    return tokensLine;
  }
  // Single space sentinel lets users press Space after symbols before typing
  if (/^\s+$/.test(manualLine)) {
    return `${tokensLine} `;
  }
  const trimmedManual = manualLine.replace(/^\s+/, '');
  if (/^(?:\.{3}|[.,?!:])/.test(manualLine)) {
    return `${tokensLine}${trimmedManual}`;
  }
  return `${tokensLine} ${trimmedManual}`;
}

/**
 * Reconciles user edits inside the synchronized text line back into canonical
 * `(tokens, manualText)` state so dragging symbols, typing free text, and pressing
 * Backspace/Delete all behave intuitively.
 */
export function reconcileSyncedTextEdit(
  newValue: string,
  currentTokens: ReadonlyArray<SymbolToken>,
  useNiqqud: boolean,
  extraMap?: ReadonlyMap<string, string>,
): { tokens: SymbolToken[]; manualText: string } {
  const capped = newValue.slice(0, LIMITS.MESSAGE_TEXT_MAX);

  if (currentTokens.length === 0) {
    return {
      tokens: [],
      manualText: stripNiqqud(capped),
    };
  }

  const fullPrefix = formatComposerTokensLine(currentTokens, useNiqqud, extraMap);

  // Normal case: user is typing or editing after the existing symbol tokens
  if (
    capped === fullPrefix ||
    capped.startsWith(`${fullPrefix} `) ||
    (fullPrefix && capped.startsWith(fullPrefix))
  ) {
    const remainder = capped.slice(fullPrefix.length);
    if (!remainder) {
      return { tokens: [...currentTokens], manualText: '' };
    }
    if (/^\s+$/.test(remainder)) {
      return { tokens: [...currentTokens], manualText: ' ' };
    }
    return {
      tokens: [...currentTokens],
      manualText: stripNiqqud(remainder.replace(/^\s+/, '')),
    };
  }

  // User cleared the entire line
  if (!capped.trim()) {
    return { tokens: [], manualText: '' };
  }

  // User backspaced at the end of the symbol sequence -> drop trailing symbol tokens smoothly
  if (fullPrefix.startsWith(capped) && capped.length < fullPrefix.length) {
    let keepCount = currentTokens.length - 1;
    while (keepCount > 0) {
      const candidate = formatComposerTokensLine(
        currentTokens.slice(0, keepCount),
        useNiqqud,
        extraMap,
      );
      if (capped.length >= candidate.length && capped.startsWith(candidate)) {
        break;
      }
      keepCount -= 1;
    }
    return {
      tokens: currentTokens.slice(0, Math.max(0, keepCount)),
      manualText: '',
    };
  }

  // General case (e.g. partial replacement/paste): keep as many leading symbol tokens as still match
  let matchedCount = 0;
  for (let count = currentTokens.length - 1; count >= 1; count -= 1) {
    const candidate = formatComposerTokensLine(
      currentTokens.slice(0, count),
      useNiqqud,
      extraMap,
    );
    if (capped === candidate || capped.startsWith(`${candidate} `)) {
      matchedCount = count;
      break;
    }
  }

  const keptTokens = currentTokens.slice(0, matchedCount);
  const keptPrefix = formatComposerTokensLine(keptTokens, useNiqqud, extraMap);
  const tail = keptPrefix ? capped.slice(keptPrefix.length) : capped;

  return {
    tokens: keptTokens,
    manualText: /^\s+$/.test(tail) ? ' ' : stripNiqqud(tail.replace(/^\s+/, '')),
  };
}

/**
 * Removes the last word/unit cleanly (manual trailing word first if present,
 * otherwise the last symbol token in the composer).
 */
export function removeLastSyncedUnit(
  currentTokens: ReadonlyArray<SymbolToken>,
  manualText: string,
): { tokens: SymbolToken[]; manualText: string } {
  const trimmedManual = manualText.trim();
  if (trimmedManual) {
    const words = trimmedManual.split(/\s+/).filter(Boolean);
    words.pop();
    return {
      tokens: [...currentTokens],
      manualText: words.join(' '),
    };
  }
  return {
    tokens: currentTokens.slice(0, -1),
    manualText: '',
  };
}
