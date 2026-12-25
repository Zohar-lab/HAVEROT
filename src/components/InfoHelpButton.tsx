import { Info } from 'lucide-react';
import type { HelpTopicId } from '../data/helpContent';

interface InfoHelpButtonProps {
  topicId: HelpTopicId;
  onOpenHelp: (topicId: HelpTopicId) => void;
  label?: string;
  size?: 'xs' | 'sm';
  className?: string;
}

/**
 * Subtle, calm circular (i) button placed beside UI objects to open the
 * Help Guide directly at the matching topic.
 */
export function InfoHelpButton({
  topicId,
  onOpenHelp,
  label = 'עזרה והסבר',
  size = 'xs',
  className = '',
}: InfoHelpButtonProps) {
  const dims = size === 'sm' ? 'w-6 h-6' : 'w-5 h-5';
  const iconDims = size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpenHelp(topicId);
      }}
      aria-label={label}
      title={label}
      className={`${dims} rounded-full inline-flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 border border-transparent hover:border-blue-200/80 transition-colors cursor-pointer shrink-0 touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${className}`}
    >
      <Info className={iconDims} strokeWidth={2.2} />
    </button>
  );
}
