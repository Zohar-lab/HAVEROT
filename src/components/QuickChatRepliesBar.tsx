import { MessageSquareReply } from 'lucide-react';

interface QuickChatReply {
  word: string;
  niqqud: string;
  emoji: string;
}

const QUICK_CHAT_REPLIES: QuickChatReply[] = [
  { word: 'רגע, אני מקליד', niqqud: 'רֶגַע, אֲנִי מַקְלִיד', emoji: '⌨️' },
  { word: 'כן', niqqud: 'כֵּן', emoji: '👍' },
  { word: 'לא', niqqud: 'לֹא', emoji: '👎' },
  { word: 'לא הבנתי', niqqud: 'לֹא הֵבַנְתִּי', emoji: '❓' },
];

interface QuickChatRepliesBarProps {
  useNiqqud: boolean;
  disabled?: boolean;
  onSelectReply: (phrase: string, emoji: string) => void;
}

export function QuickChatRepliesBar({
  useNiqqud,
  disabled = false,
  onSelectReply,
}: QuickChatRepliesBarProps) {
  return (
    <div
      className="px-3 py-2 bg-slate-50/90 border-t border-slate-100 flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={useNiqqud ? 'תְּגוּבוֹת מְהִירוֹת לַשִּׂיחָה' : 'תגובות מהירות לשיחה'}
    >
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 ml-1 shrink-0">
        <MessageSquareReply className="w-3.5 h-3.5 text-slate-400" />
        <span>{useNiqqud ? 'תְּגוּבוֹת:' : 'מהיר:'}</span>
      </span>
      {QUICK_CHAT_REPLIES.map((reply) => (
        <button
          key={reply.word}
          type="button"
          disabled={disabled}
          onClick={() => onSelectReply(reply.word, reply.emoji)}
          className="inline-flex items-center min-h-[34px] px-2.5 py-1 rounded-xl bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-900 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-45 transition-colors whitespace-nowrap"
        >
          {useNiqqud ? reply.niqqud : reply.word}
        </button>
      ))}
    </div>
  );
}
