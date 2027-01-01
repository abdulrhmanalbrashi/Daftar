import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-arabic'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App, loadPageView } from './App'
import { loadEmoji } from './emoji'
import { getWorkspace, init, readFirst, takeOpened, whenReady } from './store'

void init().then(async () => {
  await takeOpened()
  const { active, pages } = getWorkspace()
  // One complete paint is quicker than the frame first and the note after it.
  if (active && !pages[active]?.file) await Promise.all([loadPageView(), readFirst(active)])
  createRoot(document.getElementById('root')!).render(<App />)
})
// What the first screen did not need is fetched once it is usable, so later clicks are instant too.
void whenReady.then(() => requestIdleCallback(() => {
  void loadPageView()
  void import('./Editor').then((m) => m.loadHighlight())
  void loadEmoji()
}))
