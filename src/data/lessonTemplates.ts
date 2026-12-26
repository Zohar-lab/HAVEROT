export interface LessonPhraseTemplate {
  id: string;
  text: string;
  niqqudText: string;
  emoji: string;
}

export interface LessonTemplateTopic {
  id: string;
  label: string;
  niqqudLabel: string;
  accentClass: string;
  phrases: LessonPhraseTemplate[];
}

export const LESSON_TEMPLATE_TOPICS: LessonTemplateTopic[] = [
  {
    id: 'morning',
    label: 'מפגש בוקר',
    niqqudLabel: 'מִפְגַּשׁ בֹּקֶר',
    accentClass: 'bg-[#FEFAEB] border-[#F0E1AE] text-[#55420E]',
    phrases: [
      { id: 'm1', text: 'בוקר טוב לכולם', niqqudText: 'בֹּקֶר טוֹב לְכֻלָּם', emoji: '☀️' },
      { id: 'm2', text: 'היום אני שמח', niqqudText: 'הַיּוֹם אֲנִי שָׂמֵחַ', emoji: '😊' },
      { id: 'm3', text: 'היום אני עייף קצת', niqqudText: 'הַיּוֹם אֲנִי עָיֵף קְצָת', emoji: '🥱' },
      { id: 'm4', text: 'מה נעשה היום בכיתה', niqqudText: 'מָה נַעֲשֶׂה הַיּוֹם בַּכִּתָּה', emoji: '🏫' },
    ],
  },
  {
    id: 'language',
    label: 'שפה וקריאה',
    niqqudLabel: 'שָׂפָה וּקְרִיאָה',
    accentClass: 'bg-[#F0F7FC] border-[#CFE3F3] text-[#173D5C]',
    phrases: [
      { id: 'l1', text: 'אפשר עזרה בקריאה', niqqudText: 'אֶפְשָׁר עֶזְרָה בִּקְרִיאָה', emoji: '📖' },
      { id: 'l2', text: 'לא הבנתי את השאלה', niqqudText: 'לֹא הֵבַנְתִּי אֶת הַשְּׁאֵלָה', emoji: '❓' },
      { id: 'l3', text: 'סיימתי לכתוב במחברת', niqqudText: 'סִיַּמְתִּי לִכְתּוֹב בַּמַּחְבֶּרֶת', emoji: '📓' },
      { id: 'l4', text: 'אפשר להקריא שוב בבקשה', niqqudText: 'אֶפְשָׁר לְהַקְרִיא שׁוּב בְּבַקָּשָׁה', emoji: '👂' },
    ],
  },
  {
    id: 'math',
    label: 'מתמטיקה',
    niqqudLabel: 'מָתֶמָטִיקָה',
    accentClass: 'bg-[#F5F1FC] border-[#DDD2F2] text-[#3B266B]',
    phrases: [
      { id: 'ma1', text: 'המשימה קשה לי', niqqudText: 'הַמְּשִׂימָה קָשָׁה לִי', emoji: '😓' },
      { id: 'ma2', text: 'הבנתי את התרגיל', niqqudText: 'הֵבַנְתִּי אֶת הַתַּרְגִּיל', emoji: '💡' },
      { id: 'ma3', text: 'צריך עוד זמן לחשוב', niqqudText: 'צָרִיךְ עוֹד זְמַן לַחְשֹׁב', emoji: '⏳' },
      { id: 'ma4', text: 'אפשר לבדוק איתי ביחד', niqqudText: 'אֶפְשָׁר לִבְדֹּק אִתִּי בְּיַחַד', emoji: '✅' },
    ],
  },
  {
    id: 'break',
    label: 'הפסקה וחצר',
    niqqudLabel: 'הַפְסָקָה וְחָצֵר',
    accentClass: 'bg-[#EFF8F3] border-[#C5E4D3] text-[#18442D]',
    phrases: [
      { id: 'b1', text: 'אני רוצה לשחק בחצר', niqqudText: 'אֲנִי רוֹצֶה לְשַׂחֵק בֶּחָצֵר', emoji: '🌳' },
      { id: 'b2', text: 'אפשר לשחק איתך בכדור', niqqudText: 'אֶפְשָׁר לְשַׂחֵק אִתְּךָ בַּכַּדּוּר', emoji: '⚽' },
      { id: 'b3', text: 'אני רעב ורוצה לאכול כריך', niqqudText: 'אֲנִי רָעֵב וְרוֹצֶה לֶאֱכֹל כָּרִיךְ', emoji: '🥪' },
      { id: 'b4', text: 'אני צמא וצריך מים', niqqudText: 'אֲנִי צָמֵא וְצָרִיךְ מַיִם', emoji: '💧' },
    ],
  },
  {
    id: 'regulation',
    label: 'רגש וויסות',
    niqqudLabel: 'רֶגֶשׁ וְוִסּוּת',
    accentClass: 'bg-[#FDF2F4] border-[#F2CFD7] text-[#5C1F2F]',
    phrases: [
      { id: 'r1', text: 'אני צריך הפסקה ושקט', niqqudText: 'אֲנִי צָרִיךְ הַפְסָקָה וְשֶׁקֶט', emoji: '🤫' },
      { id: 'r2', text: 'קשה לי עכשיו אני כועס', niqqudText: 'קָשֶׁה לִי עַכְשָׁו אֲנִי כּוֹעֵס', emoji: '😠' },
      { id: 'r3', text: 'אפשר לדבר עם היועצת', niqqudText: 'אֶפְשָׁר לְדַבֵּר עִם הַיּוֹעֶצֶת', emoji: '💬' },
      { id: 'r4', text: 'אני מרגיש רגוע עכשיו', niqqudText: 'אֲנִי מַרְגִּישׁ רָגוּעַ עַכְשָׁו', emoji: '😌' },
    ],
  },
  {
    id: 'closing',
    label: 'סיום יום',
    niqqudLabel: 'סִיּוּם יוֹם',
    accentClass: 'bg-[#FEF5EE] border-[#F4D6BE] text-[#5E2F12]',
    phrases: [
      { id: 'c1', text: 'סיימתי וארגנתי את התיק', niqqudText: 'סִיַּמְתִּי וְאִרְגַּנְתִּי אֶת הַתִּיק', emoji: '🎒' },
      { id: 'c2', text: 'היה לי יום טוב מאוד', niqqudText: 'הָיָה לִי יוֹם טוֹב מְאוֹד', emoji: '🌟' },
      { id: 'c3', text: 'מתי ההסעה מגיעה הביתה', niqqudText: 'מָתַי הַהַסָּעָה מַגִּיעָה הַבַּיְתָה', emoji: '🚌' },
      { id: 'c4', text: 'תודה ונתראה מחר', niqqudText: 'תּוֹדָה וְנִתְרָאֶה מָחָר', emoji: '👋' },
    ],
  },
];
