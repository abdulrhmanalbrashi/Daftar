/** Case, tashkeel and hamza insensitive, so "احمد" finds "أحمَد". */
export function fold(s: string): string {
  return s.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
}
