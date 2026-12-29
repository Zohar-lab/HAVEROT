import {
  Apple,
  ArrowRight,
  Ban,
  BookOpen,
  CheckCircle2,
  Clock,
  Coffee,
  Cookie,
  CupSoda,
  DoorOpen,
  Droplets,
  Ear,
  Footprints,
  Gamepad2,
  GraduationCap,
  Hand,
  HandHeart,
  Heart,
  HeartHandshake,
  HelpCircle,
  Lamp,
  Laptop,
  Lightbulb,
  MapPin,
  MessageCircle,
  Milk,
  NotebookPen,
  PauseCircle,
  Pencil,
  Plus,
  Repeat,
  Sandwich,
  School,
  Shuffle,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  User,
  UserCheck,
  UserCircle,
  Users,
  Utensils,
  VolumeX,
  Zap,
  AlertCircle,
  FastForward,
  Banana,
} from 'lucide-react';

interface AacPictogramProps {
  iconId: string;
  className?: string;
}

/**
 * Unified, contemporary vector AAC pictograms inspired by Mulberry Symbols and ARASAAC.
 * Combines custom rounded geometric face/gesture SVGs with uniform-stroke Lucide icons
 * for zero external breakage and visual consistency across all classroom devices.
 */
export function AacPictogram({ iconId, className = 'w-8 h-8' }: AacPictogramProps) {
  // Custom Mulberry/ARASAAC-style soft duotone emotion faces
  switch (iconId) {
    case 'face_happy':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="13" cy="14.8" r="2.1" fill="currentColor" />
          <circle cx="23" cy="14.8" r="2.1" fill="currentColor" />
          <path d="M11.5 21.2c1.8 3 4 4.3 6.5 4.3s4.7-1.3 6.5-4.3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'face_proud':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="19.2" r="12.8" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <path d="M12.5 7.5l2.5 2.4L18 6l3 3.9 2.5-2.4-.8 4.2h-9.4l-.8-4.2Z" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
          <path d="M11.2 17.5c1.1-1.3 2.8-1.3 3.9 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M20.9 17.5c1.1-1.3 2.8-1.3 3.9 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12.8 23c1.6 2 3.3 2.9 5.2 2.9s3.6-.9 5.2-2.9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'face_sad':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="13" cy="14.8" r="2" fill="currentColor" />
          <circle cx="23" cy="14.8" r="2" fill="currentColor" />
          <path d="M12 25.4c1.6-2.5 3.7-3.6 6-3.6s4.4 1.1 6 3.6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M24.5 18.2c0 0 2.3 2.5 2.3 3.8a2.3 2.3 0 1 1-4.6 0c0-1.3 2.3-3.8 2.3-3.8Z" fill="currentColor" fillOpacity="0.65" />
        </svg>
      );
    case 'face_angry':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <path d="M9.8 12.2l5.2 2.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M26.2 12.2l-5.2 2.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="13" cy="17.2" r="1.9" fill="currentColor" />
          <circle cx="23" cy="17.2" r="1.9" fill="currentColor" />
          <path d="M12.5 25c1.8-2 3.6-2.8 5.5-2.8s3.7.8 5.5 2.8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'face_tired':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <path d="M10.2 15.6c1.3 1.3 3.4 1.3 4.7 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M21.1 15.6c1.3 1.3 3.4 1.3 4.7 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="18" cy="23.6" rx="3.4" ry="2.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2.3" />
          <path d="M26.8 6.5h4.8l-4.8 5h4.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'face_bored':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <line x1="10.2" y1="15.2" x2="15.4" y2="15.2" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="20.6" y1="15.2" x2="25.8" y2="15.2" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="12.8" cy="17.3" r="1.4" fill="currentColor" />
          <circle cx="23.2" cy="17.3" r="1.4" fill="currentColor" />
          <line x1="12.2" y1="23.8" x2="23.8" y2="23.8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'face_scared':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <path d="M10.2 11.8c1.5-1.1 3.2-1.1 4.7 0" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M21.1 11.8c1.5-1.1 3.2-1.1 4.7 0" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="13" cy="16.6" r="2.2" fill="currentColor" />
          <circle cx="23" cy="16.6" r="2.2" fill="currentColor" />
          <path d="M12 24.2c1.3-1.8 2.6-1.8 4 0 1.3 1.8 2.7 1.8 4 0 1.3-1.8 2.7-1.8 4 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'face_excited':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <path d="M12.8 11.8l1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.2-2.2 1.2.4-2.4-1.7-1.7 2.4-.3 1.1-2.2Z" fill="currentColor" />
          <path d="M23.2 11.8l1.1 2.2 2.4.3-1.7 1.7.4 2.4-2.2-1.2-2.2 1.2.4-2.4-1.7-1.7 2.4-.3 1.1-2.2Z" fill="currentColor" />
          <path d="M11.6 21.4h12.8c-.6 3.5-3.2 5.4-6.4 5.4s-5.8-1.9-6.4-5.4Z" fill="currentColor" fillOpacity="0.34" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
        </svg>
      );
    case 'face_confused':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="12.8" cy="16.2" r="2.1" fill="currentColor" />
          <circle cx="23.2" cy="14.8" r="2.1" fill="currentColor" />
          <path d="M20 10.6l5.4 1.3" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M10.4 12.2l4.6-1.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M12.2 24.4c2.8-2.2 7.2-1.4 10.6.6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <text x="27.5" y="10.5" fontSize="9" fontWeight="800" fill="currentColor">?</text>
        </svg>
      );
    case 'face_calm':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.5" />
          <path d="M10 16.5c1.3-1.7 3.7-1.7 5 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M21 16.5c1.3-1.7 3.7-1.7 5 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="9.6" cy="20.6" r="2" fill="currentColor" fillOpacity="0.28" />
          <circle cx="26.4" cy="20.6" r="2" fill="currentColor" fillOpacity="0.28" />
          <path d="M13 22.8c1.5 1.7 3.1 2.4 5 2.4s3.5-.7 5-2.4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'gesture_wave':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M13 18.5V10a1.9 1.9 0 1 1 3.8 0v6.5M16.8 16V8.5a1.9 1.9 0 1 1 3.8 0V16M20.6 16.5v-6a1.9 1.9 0 1 1 3.8 0v9.5c0 5-3.4 9-8.4 9-3.9 0-6.8-2.3-8.1-5.8l-1.5-4.2a1.8 1.8 0 0 1 3.3-1.4l1.5 3.1V13a1.8 1.8 0 0 1 1.8-1.8" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M27.5 10.5c1.5 1.4 2.3 3.2 2.5 5.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M7.5 7.8C6 9.3 5 11.2 4.8 13.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'point_self':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="11.5" r="4.8" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.1" />
          <path d="M9.5 28.5c0-5 3.8-8.5 8.5-8.5s8.5 3.5 8.5 8.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M18 19.5v4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'point_you':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="14" cy="11.5" r="4.2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" />
          <path d="M7 27.5c0-4.2 3.1-7.2 7-7.2s7 3 7 7.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M22.5 17.5h7.5m0 0-3-3m3 3-3 3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'point_you_f':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="14" cy="11.5" r="4.2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" />
          <path d="M14 20.3l-5.5 7.5h11L14 20.3Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M22.5 17.5h7.5m0 0-3-3m3 3-3 3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'person_mom':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="12" r="4.5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2" />
          <path d="M12.5 12c0-4.2 2.4-6.5 5.5-6.5s5.5 2.3 5.5 6.5c0 2.2.7 3.8 1.5 4.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M18 19.5l-7 9h14l-7-9Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'person_dad':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="11.5" r="4.8" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2" />
          <path d="M10 28.5c0-4.8 3.6-8.3 8-8.3s8 3.5 8 8.3" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M15.5 20.5L18 25l2.5-4.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'restroom':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="11.5" cy="10" r="2.6" fill="currentColor" />
          <path d="M11.5 14v8m-3.2-5h6.4M9.5 28l2-6 2 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="18" y1="7" x2="18" y2="29" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="24.5" cy="10" r="2.6" fill="currentColor" />
          <path d="M24.5 14l-4 9h8l-4-9Zm-1.7 9v5m3.4-5v5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'help_hand':
      return <HandHeart className={className} strokeWidth={2.25} />;
    case 'pause':
      return <PauseCircle className={className} strokeWidth={2.25} />;
    case 'water':
      return <Droplets className={className} strokeWidth={2.25} />;
    case 'apple':
      return <Apple className={className} strokeWidth={2.25} />;
    case 'quiet':
      return <VolumeX className={className} strokeWidth={2.25} />;
    case 'hug':
      return <HeartHandshake className={className} strokeWidth={2.25} />;
    case 'stop':
      return <Hand className={className} strokeWidth={2.25} />;
    case 'want':
      return <ArrowRight className={className} strokeWidth={2.1} />;
    case 'dont_want':
      return <Ban className={className} strokeWidth={2.25} />;
    case 'play':
      return <Gamepad2 className={className} strokeWidth={2.25} />;
    case 'read':
      return <BookOpen className={className} strokeWidth={2.25} />;
    case 'write':
      return <Pencil className={className} strokeWidth={2.25} />;
    case 'listen':
      return <Ear className={className} strokeWidth={2.25} />;
    case 'walk':
      return <Footprints className={className} strokeWidth={2.25} />;
    case 'finish':
      return <CheckCircle2 className={className} strokeWidth={2.25} />;
    case 'teacher':
      return <GraduationCap className={className} strokeWidth={2.25} />;
    case 'classroom':
      return <School className={className} strokeWidth={2.25} />;
    case 'notebook':
      return <NotebookPen className={className} strokeWidth={2.25} />;
    case 'computer':
      return <Laptop className={className} strokeWidth={2.25} />;
    case 'task':
      return <Lamp className={className} strokeWidth={2.25} />;
    case 'hard':
      return <AlertCircle className={className} strokeWidth={2.25} />;
    case 'understood':
      return <Lightbulb className={className} strokeWidth={2.25} />;
    case 'what':
      return <HelpCircle className={className} strokeWidth={2.25} />;
    case 'who':
      return <UserCircle className={className} strokeWidth={2.25} />;
    case 'where':
      return <MapPin className={className} strokeWidth={2.25} />;
    case 'when':
      return <Clock className={className} strokeWidth={2.25} />;
    case 'why':
      return <Sparkles className={className} strokeWidth={2.25} />;
    case 'please':
      return <Heart className={className} strokeWidth={2.25} />;
    case 'yes':
      return <ThumbsUp className={className} strokeWidth={2.25} />;
    case 'no':
      return <ThumbsDown className={className} strokeWidth={2.25} />;
    case 'and':
      return <Plus className={className} strokeWidth={2.2} />;
    case 'but':
      return <Shuffle className={className} strokeWidth={2.25} />;
    case 'now':
      return <Zap className={className} strokeWidth={2.25} />;
    case 'later':
      return <FastForward className={className} strokeWidth={2.25} />;
    case 'more':
      return <Repeat className={className} strokeWidth={2.25} />;
    case 'sandwich':
      return <Sandwich className={className} strokeWidth={2.25} />;
    case 'fruit':
      return <Banana className={className} strokeWidth={2.25} />;
    case 'snack':
      return <Cookie className={className} strokeWidth={2.25} />;
    case 'milk':
      return <Milk className={className} strokeWidth={2.25} />;
    case 'juice':
      return <CupSoda className={className} strokeWidth={2.25} />;
    case 'hungry':
      return <Utensils className={className} strokeWidth={2.25} />;
    case 'thirsty':
      return <Coffee className={className} strokeWidth={2.25} />;
    case 'tasty':
      return <Sparkles className={className} strokeWidth={2.25} />;
    case 'friend':
      return <Users className={className} strokeWidth={2.25} />;
    case 'friend_f':
      return <UserCheck className={className} strokeWidth={2.25} />;
    case 'counselor':
      return <MessageCircle className={className} strokeWidth={2.25} />;
    case 'assistant':
      return <User className={className} strokeWidth={2.25} />;
    case 'exit':
      return <DoorOpen className={className} strokeWidth={1.9} />;
    case 'punct_period':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="currentColor" fillOpacity="0.09" />
          <circle cx="18" cy="24.5" r="4.2" fill="currentColor" />
        </svg>
      );
    case 'punct_comma':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="currentColor" fillOpacity="0.09" />
          <circle cx="18.5" cy="18.5" r="3.4" fill="currentColor" />
          <path
            d="M21 19.5c0 4.5-2.2 7.8-5.5 9.5"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'punct_question':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="currentColor" fillOpacity="0.09" />
          <path
            d="M13.5 13.3c0-2.6 2-4.6 4.7-4.6 2.6 0 4.6 1.8 4.6 4.3 0 2.1-1.3 3.2-3 4.2-1.4.8-2 1.7-2 3.1v.9"
            stroke="currentColor"
            strokeWidth="3.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17.8" cy="26.5" r="2.2" fill="currentColor" />
        </svg>
      );
    case 'punct_exclamation':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="currentColor" fillOpacity="0.09" />
          <path
            d="M18 8.5v12.5"
            stroke="currentColor"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <circle cx="18" cy="26.5" r="2.3" fill="currentColor" />
        </svg>
      );
    case 'punct_colon':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="currentColor" fillOpacity="0.09" />
          <circle cx="18" cy="13" r="2.7" fill="currentColor" />
          <circle cx="18" cy="23.5" r="2.7" fill="currentColor" />
        </svg>
      );
    case 'punct_ellipsis':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="13" fill="currentColor" fillOpacity="0.09" />
          <circle cx="10.5" cy="22" r="2.5" fill="currentColor" />
          <circle cx="18" cy="22" r="2.5" fill="currentColor" />
          <circle cx="25.5" cy="22" r="2.5" fill="currentColor" />
        </svg>
      );
    default:
      return <MessageCircle className={className} strokeWidth={1.9} />;
  }
}
