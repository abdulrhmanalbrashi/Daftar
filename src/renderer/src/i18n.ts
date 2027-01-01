import { useWorkspace } from './store'
import type { Lang } from '../../shared'

const T = {
  untitled: ['بدون عنوان', 'Untitled'], search: ['بحث', 'Search'], settings: ['الإعدادات', 'Settings'],
  newPage: ['صفحة جديدة', 'New page'], import: ['استيراد', 'Import'], trash: ['سلة المحذوفات', 'Trash'],
  favorites: ['المفضلة', 'Favorites'], pages: ['الصفحات', 'Pages'], myNotes: ['دفتري', 'My notes'],
  addInside: ['إضافة صفحة بداخلها', 'Add a page inside'], more: ['المزيد', 'More'], noPagesInside: ['لا توجد صفحات بالداخل', 'No pages inside'],
  toggleSidebar: ['إظهار أو إخفاء الشريط الجانبي', 'Toggle sidebar'], closeTab: ['إغلاق التبويب', 'Close tab'],
  addFavorite: ['إضافة إلى المفضلة', 'Add to favorites'], removeFavorite: ['إزالة من المفضلة', 'Remove from favorites'],
  duplicate: ['تكرار', 'Duplicate'], moveToTrash: ['نقل إلى السلة', 'Move to trash'], delete: ['حذف', 'Delete'],
  restore: ['استعادة', 'Restore'], deleteForever: ['حذف نهائي', 'Delete permanently'], confirmDelete: ['تأكيد الحذف النهائي؟', 'Really delete?'],
  trashEmpty: ['السلة فارغة', 'Trash is empty'], inTrash: ['هذه الصفحة في سلة المحذوفات', 'This page is in the trash'],
  addIcon: ['إضافة أيقونة', 'Add icon'], addCover: ['إضافة غلاف', 'Add cover'], changeCover: ['تغيير الغلاف', 'Change cover'],
  remove: ['إزالة', 'Remove'], random: ['عشوائي', 'Random'], uploadImage: ['رفع صورة', 'Upload image'],
  recent: ['المستخدمة مؤخرًا', 'Recent'], searchEmoji: ['ابحث عن إيموجي…', 'Search emoji…'], noResults: ['لا توجد نتائج', 'No results'],
  smileys: ['وجوه ومشاعر', 'Smileys'], people: ['أشخاص', 'People'], nature: ['طبيعة وحيوانات', 'Nature'], food: ['طعام', 'Food'],
  travel: ['سفر وأماكن', 'Travel'], activities: ['أنشطة', 'Activities'], objects: ['أشياء', 'Objects'], symbols: ['رموز', 'Symbols'],
  placeholder: ['اكتب شيئًا، أو اضغط «/» للأوامر', 'Write something, or press “/” for commands'],
  heading: ['عنوان', 'Heading'], toggleTitle: ['عنوان القائمة القابلة للطي', 'Toggle title'],
  basic: ['كتل أساسية', 'Basic blocks'], media: ['وسائط', 'Media'], advanced: ['متقدم', 'Advanced'],
  text: ['نص', 'Text'], h1: ['عنوان 1', 'Heading 1'], h2: ['عنوان 2', 'Heading 2'], h3: ['عنوان 3', 'Heading 3'],
  bullet: ['قائمة نقطية', 'Bulleted list'], numbered: ['قائمة مرقمة', 'Numbered list'], todo: ['قائمة مهام', 'To-do list'],
  toggle: ['قائمة قابلة للطي', 'Toggle list'], quote: ['اقتباس', 'Quote'], callout: ['مربع تنبيه', 'Callout'], divider: ['فاصل', 'Divider'],
  code: ['كود', 'Code'], image: ['صورة', 'Image'], table: ['جدول', 'Table'], emoji: ['إيموجي', 'Emoji'], subpage: ['صفحة فرعية', 'Sub-page'],
  date: ['تاريخ اليوم', "Today's date"], rtlBlock: ['من اليمين لليسار', 'Right to left'], ltrBlock: ['من اليسار لليمين', 'Left to right'], autoDir: ['اتجاه تلقائي', 'Auto direction'],
  turnInto: ['تحويل إلى', 'Turn into'], color: ['اللون', 'Color'], textColor: ['لون النص', 'Text color'], background: ['لون الخلفية', 'Background'],
  direction: ['الاتجاه', 'Direction'], align: ['المحاذاة', 'Alignment'], alignStart: ['يسار', 'Left'], alignCenter: ['وسط', 'Center'], alignEnd: ['يمين', 'Right'],
  bold: ['غامق', 'Bold'], italic: ['مائل', 'Italic'], underline: ['تحته خط', 'Underline'], strike: ['يتوسطه خط', 'Strikethrough'], inlineCode: ['كود', 'Code'], link: ['رابط', 'Link'],
  linkPlaceholder: ['الصق رابطًا', 'Paste a link'], apply: ['تطبيق', 'Apply'], clickToAdd: ['إضافة كتلة', 'Add a block'], dragHint: ['اسحب للنقل، اضغط للخيارات', 'Drag to move, click for options'],
  imageDrop: ['اضغط لاختيار صورة، أو اسحبها أو الصقها هنا', 'Click to choose an image, or drop or paste one'], caption: ['أضف وصفًا…', 'Add a caption…'],
  imageFailed: ['تعذر حفظ الصورة. الأنواع المدعومة: PNG وJPG وGIF وWebP وAVIF وBMP', 'Could not save the image. Supported types: PNG, JPG, GIF, WebP, AVIF, BMP'],
  addRow: ['إضافة صف', 'Add row'], addColumn: ['إضافة عمود', 'Add column'], deleteRow: ['حذف الصف', 'Delete row'], deleteColumn: ['حذف العمود', 'Delete column'], deleteTable: ['حذف الجدول', 'Delete table'],
  font: ['الخط', 'Font'], sans: ['افتراضي', 'Default'], serif: ['كتابي', 'Serif'], mono: ['ثابت', 'Mono'], smallText: ['نص صغير', 'Small text'], fullWidth: ['عرض كامل', 'Full width'],
  pageDirection: ['اتجاه الصفحة', 'Page direction'], exportMd: ['تصدير Markdown', 'Export Markdown'], exportHtml: ['تصدير HTML', 'Export HTML'], exportPdf: ['تصدير PDF', 'Export PDF'],
  exported: ['تم حفظ الملف', 'File saved'], exportFailed: ['فشل التصدير', 'Export failed'], importFailed: ['فشل الاستيراد', 'Import failed'],
  find: ['بحث في الصفحة', 'Find in page'], replace: ['استبدال بـ', 'Replace with'], replaceOne: ['استبدال', 'Replace'], replaceAll: ['استبدال الكل', 'Replace all'], close: ['إغلاق', 'Close'], previous: ['السابق', 'Previous'], next: ['التالي', 'Next'],
  words: ['كلمة', 'words'], characters: ['حرف', 'characters'], saved: ['محفوظ', 'Saved'], saving: ['جارٍ الحفظ…', 'Saving…'], saveFailed: ['فشل الحفظ', 'Save failed'],
  language: ['اللغة', 'Language'], theme: ['المظهر', 'Theme'], system: ['حسب النظام', 'System'], light: ['فاتح', 'Light'], dark: ['داكن', 'Dark'], spellcheck: ['التدقيق الإملائي', 'Spell check'],
  dataFolder: ['مجلد الملاحظات', 'Notes folder'], open: ['فتح', 'Open'], searchPages: ['ابحث في كل الصفحات…', 'Search all pages…'],
  emptyState: ['لا توجد صفحة مفتوحة', 'No page is open'], pageError: ['تعذر فتح هذه الصفحة. لم يتغير ملفها على القرص.', 'This page could not be opened. Its file on disk was not changed.'],
  lines: ['سطر', 'lines'], openFile: ['فتح ملف', 'Open file'], save: ['حفظ', 'Save'], unsaved: ['غير محفوظ', 'Unsaved'], toNote: ['تحويل إلى ملاحظة', 'Turn into a note'],
  fileError: ['تعذر فتح الملف', 'Could not open the file'],
  missing: ['الملف الأصلي غير موجود. نصك محفوظ في دفتر.', 'The original file is gone. Your text is kept in Daftar.'],
  changed: ['غيّر برنامج آخر هذا الملف. نصك محفوظ في دفتر.', 'Another program changed this file. Your text is kept in Daftar.'],
  encoding: ['ترميز الملف لا يدعم بعض الأحرف. نصك محفوظ في دفتر.', 'The file’s encoding cannot hold some characters. Your text is kept in Daftar.'],
  failed: ['تعذر الحفظ في الملف. نصك محفوظ في دفتر.', 'Could not write to the file. Your text is kept in Daftar.'],
  instant: ['فتح فوري (يبقى جاهزًا في الخلفية)', 'Instant open (stays ready in the background)'],
  defaultApp: ['جعل دفتر بديل المفكرة', 'Use Daftar instead of Notepad'],
  deletedPage: ['صفحة محذوفة', 'Deleted page'], zoom: ['التكبير', 'Zoom'], copy: ['نسخة من', 'Copy of']
} as const

export type Key = keyof typeof T
export const translate = (lang: Lang, key: Key): string => T[key][lang === 'ar' ? 0 : 1]
export const both = (key: Key): string => T[key].join(' ')
export function useT(): (key: Key) => string {
  const lang = useWorkspace((w) => w.settings.lang)
  return (key) => translate(lang, key)
}
