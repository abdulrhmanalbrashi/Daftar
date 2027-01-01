import { fold } from './fold'
import type { Key } from './i18n'

export interface Emoji { char: string; label: string; group: number; hay: string }

// The emoji data has no Arabic, so Arabic words map to the English tags they should match.
const AR: Record<string, string> = {
  قلب: 'heart', حب: 'love', ضحك: 'laugh', سعيد: 'happy', فرح: 'joy', حزين: 'sad', بكاء: 'cry', غاضب: 'angry', خوف: 'fear', تفكير: 'thinking', نوم: 'sleep',
  نار: 'fire', نجمة: 'star', شمس: 'sun', قمر: 'moon', مطر: 'rain', ثلج: 'snow', سحاب: 'cloud', ماء: 'water', بحر: 'ocean', وردة: 'rose', زهرة: 'flower', شجرة: 'tree', نخلة: 'palm',
  قطة: 'cat', كلب: 'dog', اسد: 'lion', حصان: 'horse', جمل: 'camel', طائر: 'bird', سمكة: 'fish', فراشة: 'butterfly', نحلة: 'bee', حيوان: 'animal',
  قهوة: 'coffee', شاي: 'tea', خبز: 'bread', تمر: 'date', تفاح: 'apple', موز: 'banana', بيتزا: 'pizza', كعكة: 'cake', طعام: 'food', فاكهة: 'fruit',
  بيت: 'house', منزل: 'home', مسجد: 'mosque', كعبة: 'kaaba', مدرسة: 'school', مستشفى: 'hospital', سيارة: 'car', طائرة: 'airplane', قطار: 'train', سفينة: 'ship', صاروخ: 'rocket', سفر: 'travel', خريطة: 'map',
  كتاب: 'book', كتب: 'books', قلم: 'pen', دفتر: 'notebook', ورقة: 'page', ملاحظة: 'memo', ملف: 'folder', تقويم: 'calendar', ساعة: 'clock', وقت: 'time', هاتف: 'phone', حاسوب: 'computer', كمبيوتر: 'computer', كاميرا: 'camera', صورة: 'picture',
  فكرة: 'idea', مصباح: 'bulb', مفتاح: 'key', قفل: 'lock', هدية: 'gift', حفلة: 'party', احتفال: 'celebration', كاس: 'trophy', فوز: 'win', هدف: 'target', مال: 'money', رسم: 'chart', بريد: 'mail', رسالة: 'message',
  صح: 'check', خطا: 'cross', تحذير: 'warning', سؤال: 'question', جديد: 'new', تحية: 'wave', مرحبا: 'hello', شكرا: 'thanks', دعاء: 'pray', يد: 'hand', موافق: 'thumbs up', تصفيق: 'clap', قوة: 'strong', عين: 'eye',
  كرة: 'ball', قدم: 'soccer', لعبة: 'game', موسيقى: 'music', فن: 'art', رياضة: 'sport', طفل: 'baby', رجل: 'man', امراة: 'woman', عائلة: 'family', طبيب: 'doctor', معلم: 'teacher', مبرمج: 'technologist'
}
const aliases = Object.entries(AR).map(([ar, en]) => [fold(ar), en] as const)

/** Empty until loadEmoji() is done: the data is large and no page needs it to open. */
export const EMOJI: Emoji[] = []
let loading: Promise<void> | undefined
export const loadEmoji = () => loading ??= import('emojibase-data/en/data.json').then(({ default: data }) => {
  // Windows ships no flag glyphs (they show as two letters) and may lack the newest emoji, so both are left out.
  EMOJI.push(...data
    .filter((e) => e.group !== undefined && ![2, 9].includes(e.group) && e.version <= 15)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((e) => ({ char: e.emoji, label: e.label, group: e.group!, hay: ` ${e.label} ${(e.tags ?? []).join(' ')}`.toLowerCase() })))
})

export const GROUPS: { group: number; key: Key; icon: string }[] = [
  { group: 0, key: 'smileys', icon: '😀' }, { group: 1, key: 'people', icon: '👋' }, { group: 3, key: 'nature', icon: '🌿' },
  { group: 4, key: 'food', icon: '🍎' }, { group: 5, key: 'travel', icon: '✈️' }, { group: 6, key: 'activities', icon: '⚽' },
  { group: 7, key: 'objects', icon: '💡' }, { group: 8, key: 'symbols', icon: '✅' }
]

export function searchEmoji(query: string, limit = 120): Emoji[] {
  const q = fold(query.trim())
  if (!q) return EMOJI.slice(0, limit)
  const terms = [q, ...aliases.filter(([ar]) => ar.startsWith(q)).map(([, en]) => en)]
  const starts: Emoji[] = []
  const rest: Emoji[] = []
  for (const e of EMOJI) {
    if (terms.some((t) => e.hay.includes(` ${t}`))) starts.push(e)
    else if (q.length > 2 && e.hay.includes(q)) rest.push(e)
  }
  // An emoji named after the word beats one that is only tagged with it.
  const named = (e: Emoji) => terms.some((t) => e.label.split(' ').includes(t))
  return [...starts.filter(named), ...starts.filter((e) => !named(e)), ...rest].slice(0, limit)
}

const RECENT = 'recent-emoji'
export const recentEmoji = (): string[] => JSON.parse(localStorage.getItem(RECENT) ?? '[]')
export function rememberEmoji(char: string): void {
  localStorage.setItem(RECENT, JSON.stringify([char, ...recentEmoji().filter((c) => c !== char)].slice(0, 18)))
}
export async function randomEmoji(): Promise<string> {
  await loadEmoji()
  return EMOJI[Math.floor(Math.random() * EMOJI.length)].char
}
