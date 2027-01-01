const COLORS = ['#e16259', '#f2c94c', '#4dab9a', '#529cca', '#9a6dd7', '#e255a1']

/** One short burst, skipped when the system asks for reduced motion. */
export function confetti(): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const canvas = document.createElement('canvas')
  canvas.className = 'confetti'
  canvas.width = innerWidth
  canvas.height = innerHeight
  document.body.append(canvas)
  const ctx = canvas.getContext('2d')!
  const bits = Array.from({ length: 130 }, (_, i) => ({
    x: innerWidth / 2, y: innerHeight * 0.55, vx: (Math.random() - 0.5) * 20, vy: -Math.random() * 17 - 5,
    a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 5, c: COLORS[i % COLORS.length]
  }))
  const start = performance.now()
  const frame = (now: number) => {
    const life = (now - start) / 2200
    if (life >= 1) return canvas.remove()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.globalAlpha = Math.min(1, (1 - life) * 2)
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.vy += 0.45; b.vx *= 0.985; b.a += b.va
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a)
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.w / 4, b.w, b.w / 2); ctx.restore()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
