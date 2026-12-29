export type PrepositionCategory =
  | 'prefix_clitic'   // אותיות יחס וחיבור מחוברות (ב-, ל-, מ-, כ-, ו-)
  | 'spatial'         // מקום ומרחב (על, מתחת, בתוך, ליד, מעל, מחוץ)
  | 'direction'       // כיוון (אל, דרך, מסביב)
  | 'time'            // זמן (לפני, אחרי, עד, בזמן, מאז)
  | 'social_relation' // קשר ושייכות (עם, בלי, של, בשביל, אצל)
  | 'inflected'       // הטיות שכיחות מוכנות (איתי, בשבילי, אליו)
  | 'connector';      // מילות חיבור וקישור (אבל, כי, בגלל, אז, או)

export type AttachRule =
  | 'attach_next'         // מתחבר למילה הבאה (ב- + בית -> בבית, ו- + בננה -> ובננה)
  | 'attach_with_space'   // מילה עצמאית עם רווח (על + שולחן -> על שולחן)
  | 'standalone';         // אריח שלם/מוטה (איתי, עליו)

export interface PrepositionEntry {
  id: string;
  word: string;                // צורת תצוגה ללא ניקוד (למשל "ב-" או "ו-")
  niqqud: string;              // צורת תצוגה עם ניקוד (למשל "בְּ…" או "וְ…")
  canonicalPrefix?: string;    // התו שמתחבר בפועל ("ב", "ל", "מ", "כ", "ו")
  category: PrepositionCategory;
  attachRule: AttachRule;
  colorGroup: 'preposition';   // עבור קידוד Fitzgerald Key
  visualCue: string;           // תיאור לסמלון (למשל "קובייה בתוך קופסה")
  emojiFallback: string;       // גיבוי חזותי מיידי
  examplePlain: string;        // דוגמה ללא ניקוד
  exampleNiqqud: string;       // דוגמה מנוקדת להבנה והקראה
  suggestedNextCategories?: string[]; // רמז להשלמת המשפט (למשל places, people)
}
