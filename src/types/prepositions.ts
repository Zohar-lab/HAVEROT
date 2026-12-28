export type PrepositionCategory =
  | 'prefix_clitic'   // אותיות יחס מחוברות (ב-, ל-, מ-, כ-)
  | 'spatial'         // מקום ומרחב (על, מתחת, בתוך, ליד)
  | 'direction'       // כיוון (אל, דרך, מסביב)
  | 'time'            // זמן (לפני, אחרי, עד, בזמן)
  | 'social_relation' // קשר ושייכות (עם, בלי, של, בשביל, אצל)
  | 'inflected';      // הטיות שכיחות מוכנות (איתי, בשבילי, אליו)

export type AttachRule =
  | 'attach_next'         // מתחבר למילה הבאה (ב- + בית -> בבית)
  | 'attach_with_space'   // מילה עצמאית עם רווח (על + שולחן -> על שולחן)
  | 'standalone';         // אריח שלם/מוטה (איתי, עליו)

export interface PrepositionEntry {
  id: string;
  word: string;                // צורת תצוגה ללא ניקוד (למשל "ב-")
  niqqud: string;              // צורת תצוגה עם ניקוד (למשל "בְּ…")
  canonicalPrefix?: string;    // התו שמתחבר בפועל ("ב", "ל", "מ", "כ")
  category: PrepositionCategory;
  attachRule: AttachRule;
  colorGroup: 'preposition';   // עבור קידוד Fitzgerald Key
  visualCue: string;           // תיאור לסמלון (למשל "קובייה בתוך קופסה")
  emojiFallback: string;       // גיבוי חזותי מיידי
  examplePlain: string;        // דוגמה ללא ניקוד
  exampleNiqqud: string;       // דוגמה מנוקדת להבנה והקראה
  suggestedNextCategories?: string[]; // רמז להשלמת המשפט (למשל places, people)
}
