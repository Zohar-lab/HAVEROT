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
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <circle cx="13" cy="15" r="1.7" fill="currentColor" />
          <circle cx="23" cy="15" r="1.7" fill="currentColor" />
          <path d="M12.5 21.5c1.5 2.4 3.4 3.5 5.5 3.5s4-1.1 5.5-3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'face_sad':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <circle cx="13" cy="15" r="1.7" fill="currentColor" />
          <circle cx="23" cy="15" r="1.7" fill="currentColor" />
          <path d="M12.5 25c1.5-2.2 3.4-3.2 5.5-3.2s4 1 5.5 3.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M24 18.5c0 0 2 2.2 2 3.3a2 2 0 1 1-4 0c0-1.1 2-3.3 2-3.3Z" fill="currentColor" fillOpacity="0.45" />
        </svg>
      );
    case 'face_angry':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <path d="M10.5 13l4.5 2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M25.5 13l-4.5 2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="13" cy="17" r="1.6" fill="currentColor" />
          <circle cx="23" cy="17" r="1.6" fill="currentColor" />
          <path d="M13 24.5c1.6-1.6 3.3-2.3 5-2.3s3.4.7 5 2.3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'face_tired':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <path d="M10.5 15.5c1.2 1.1 3.2 1.1 4.4 0" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M21.1 15.5c1.2 1.1 3.2 1.1 4.4 0" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <ellipse cx="18" cy="23.5" rx="3" ry="2.2" stroke="currentColor" strokeWidth="2" />
          <path d="M27.5 7h4l-4 4.5h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'face_scared':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <path d="M10.5 12.2c1.4-.9 3.1-.9 4.5 0" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M21 12.2c1.4-.9 3.1-.9 4.5 0" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="13" cy="16.5" r="1.9" fill="currentColor" />
          <circle cx="23" cy="16.5" r="1.9" fill="currentColor" />
          <path d="M12.5 24c1.2-1.5 2.4-1.5 3.6 0 1.2 1.5 2.6 1.5 3.8 0 1.2-1.5 2.4-1.5 3.6 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'face_excited':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <path d="M13 12.8l.9 1.9 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3.9-1.9Z" fill="currentColor" />
          <path d="M23 12.8l.9 1.9 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3.9-1.9Z" fill="currentColor" />
          <path d="M12 21.5h12c-.5 3.2-3 5-6 5s-5.5-1.8-6-5Z" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'face_confused':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <circle cx="13" cy="16" r="1.7" fill="currentColor" />
          <circle cx="23" cy="15.2" r="1.7" fill="currentColor" />
          <path d="M20.5 11.5l4.5 1" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M13 24c2.5-1.8 6.5-1.2 9.5.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'face_calm':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2.1" />
          <path d="M10.5 16c1.1-1.3 3.3-1.3 4.4 0" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M21.1 16c1.1-1.3 3.3-1.3 4.4 0" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M13.5 22.3c1.3 1.4 2.8 2 4.5 2s3.2-.6 4.5-2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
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
      return <HandHeart className={className} strokeWidth={1.9} />;
    case 'pause':
      return <PauseCircle className={className} strokeWidth={1.9} />;
    case 'water':
      return <Droplets className={className} strokeWidth={1.9} />;
    case 'apple':
      return <Apple className={className} strokeWidth={1.9} />;
    case 'quiet':
      return <VolumeX className={className} strokeWidth={1.9} />;
    case 'hug':
      return <HeartHandshake className={className} strokeWidth={1.9} />;
    case 'stop':
      return <Hand className={className} strokeWidth={1.9} />;
    case 'want':
      return <ArrowRight className={className} strokeWidth={2.1} />;
    case 'dont_want':
      return <Ban className={className} strokeWidth={1.9} />;
    case 'play':
      return <Gamepad2 className={className} strokeWidth={1.9} />;
    case 'read':
      return <BookOpen className={className} strokeWidth={1.9} />;
    case 'write':
      return <Pencil className={className} strokeWidth={1.9} />;
    case 'listen':
      return <Ear className={className} strokeWidth={1.9} />;
    case 'walk':
      return <Footprints className={className} strokeWidth={1.9} />;
    case 'finish':
      return <CheckCircle2 className={className} strokeWidth={1.9} />;
    case 'teacher':
      return <GraduationCap className={className} strokeWidth={1.9} />;
    case 'classroom':
      return <School className={className} strokeWidth={1.9} />;
    case 'notebook':
      return <NotebookPen className={className} strokeWidth={1.9} />;
    case 'computer':
      return <Laptop className={className} strokeWidth={1.9} />;
    case 'task':
      return <Lamp className={className} strokeWidth={1.9} />;
    case 'hard':
      return <AlertCircle className={className} strokeWidth={1.9} />;
    case 'understood':
      return <Lightbulb className={className} strokeWidth={1.9} />;
    case 'what':
      return <HelpCircle className={className} strokeWidth={1.9} />;
    case 'who':
      return <UserCircle className={className} strokeWidth={1.9} />;
    case 'where':
      return <MapPin className={className} strokeWidth={1.9} />;
    case 'when':
      return <Clock className={className} strokeWidth={1.9} />;
    case 'why':
      return <Sparkles className={className} strokeWidth={1.9} />;
    case 'please':
      return <Heart className={className} strokeWidth={1.9} />;
    case 'yes':
      return <ThumbsUp className={className} strokeWidth={1.9} />;
    case 'no':
      return <ThumbsDown className={className} strokeWidth={1.9} />;
    case 'and':
      return <Plus className={className} strokeWidth={2.2} />;
    case 'but':
      return <Shuffle className={className} strokeWidth={1.9} />;
    case 'now':
      return <Zap className={className} strokeWidth={1.9} />;
    case 'later':
      return <FastForward className={className} strokeWidth={1.9} />;
    case 'more':
      return <Repeat className={className} strokeWidth={1.9} />;
    case 'sandwich':
      return <Sandwich className={className} strokeWidth={1.9} />;
    case 'fruit':
      return <Banana className={className} strokeWidth={1.9} />;
    case 'snack':
      return <Cookie className={className} strokeWidth={1.9} />;
    case 'milk':
      return <Milk className={className} strokeWidth={1.9} />;
    case 'juice':
      return <CupSoda className={className} strokeWidth={1.9} />;
    case 'hungry':
      return <Utensils className={className} strokeWidth={1.9} />;
    case 'thirsty':
      return <Coffee className={className} strokeWidth={1.9} />;
    case 'tasty':
      return <Sparkles className={className} strokeWidth={1.9} />;
    case 'friend':
      return <Users className={className} strokeWidth={1.9} />;
    case 'friend_f':
      return <UserCheck className={className} strokeWidth={1.9} />;
    case 'counselor':
      return <MessageCircle className={className} strokeWidth={1.9} />;
    case 'assistant':
      return <User className={className} strokeWidth={1.9} />;
    case 'exit':
      return <DoorOpen className={className} strokeWidth={1.9} />;
    default:
      return <MessageCircle className={className} strokeWidth={1.9} />;
  }
}
