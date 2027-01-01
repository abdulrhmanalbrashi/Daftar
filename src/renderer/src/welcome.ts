const t = (text: string, ...marks: string[]) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) })
const p = (...content: object[]) => ({ type: 'paragraph', content })
const h = (text: string) => ({ type: 'heading', attrs: { level: 2 }, content: [t(text)] })
const task = (checked: boolean, ...content: object[]) => ({ type: 'taskItem', attrs: { checked }, content: [p(...content)] })

export const welcome = {
  type: 'doc',
  content: [
    { type: 'callout', attrs: { icon: '💡', tone: 'yellow' }, content: [p(t('اكتب '), t('/', 'code'), t(' في أي سطر لإضافة كتلة، أو اضغط '), t('Ctrl + /', 'code'), t(' إذا كانت لوحة المفاتيح عربية.'))] },
    h('جرّب هذه الأشياء'),
    { type: 'taskList', content: [
      task(true, t('افتح دفتر')),
      task(false, t('حدّد نصًا لتغيير تنسيقه أو لونه')),
      task(false, t('الصق صورة أو اسحبها إلى الصفحة')),
      task(false, t('مرّر الفأرة بجانب أي كتلة واسحبها لتغيير مكانها')),
      task(false, t('اكتب '), t(':heart', 'code'), t(' أو '), t(':قلب', 'code'), t(' لإضافة إيموجي'))
    ] },
    h('العربية والإنجليزية معًا'),
    p(t('كل فقرة تأخذ اتجاهها من أول حرف فيها، مثل هذه.')),
    p(t('This paragraph starts in English, so it runs left to right.')),
    p(t('لتبديل الاتجاه يدويًا اضغط '), t('Ctrl + Shift + X', 'code'), t('.')),
    { type: 'details', attrs: { open: false }, content: [
      { type: 'detailsSummary', content: [t('اختصارات مفيدة')] },
      { type: 'detailsContent', content: [p(t('Ctrl + K', 'code'), t(' البحث في كل الصفحات')), p(t('Ctrl + N', 'code'), t(' صفحة جديدة')), p(t('Ctrl + F', 'code'), t(' البحث والاستبدال داخل الصفحة'))] }
    ] },
    { type: 'paragraph' }
  ]
}
