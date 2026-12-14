import { useEffect, useRef } from 'react'

type Star = {
  x: number
  y: number
  r: number
  baseAlpha: number
  speed: number
  phase: number
  depth: number
  warm: boolean
}

/**
 * Lightweight atmospheric Ramadan night sky:
 * slowly drifting stars, delicate orbital arcs, soft lunar horizon glow,
 * and subtle pointer-responsive parallax. Respects prefers-reduced-motion.
 */
export function CelestialSky({ className = '', interactive = true }: { className?: string; interactive?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let raf = 0
    let width = 0
    let height = 0
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let pointerX = 0
    let pointerY = 0
    let smoothX = 0
    let smoothY = 0

    // Deterministic seeded starfield so hydration/renders feel calm and consistent
    let seed = 1447
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    const stars: Star[] = Array.from({ length: 78 }, () => ({
      x: rand(),
      y: rand() * 0.88,
      r: 0.55 + rand() * 1.15,
      baseAlpha: 0.16 + rand() * 0.45,
      speed: 0.3 + rand() * 0.9,
      phase: rand() * Math.PI * 2,
      depth: 0.35 + rand() * 0.85,
      warm: rand() > 0.65,
    }))

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = rect.width || window.innerWidth
      height = rect.height || window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener('resize', resize)

    const onPointer = (e: PointerEvent) => {
      if (!interactive || reduced) return
      pointerX = (e.clientX / window.innerWidth - 0.5) * 2
      pointerY = (e.clientY / window.innerHeight - 0.5) * 2
    }
    if (interactive) window.addEventListener('pointermove', onPointer, { passive: true })

    const draw = (time: number) => {
      const t = time * 0.001
      const isDark = document.documentElement.classList.contains('dark')
      smoothX += (pointerX - smoothX) * 0.04
      smoothY += (pointerY - smoothY) * 0.04

      ctx.clearRect(0, 0, width, height)

      // Delicate orbital arcs anchored toward the upper-right lunar zone
      const cx = width * 0.72 + smoothX * 12
      const cy = height * 0.44 + smoothY * 10
      const baseRadius = Math.min(width, height) * 0.34
      ctx.save()
      ctx.strokeStyle = isDark ? 'rgba(216, 195, 155, 0.065)' : 'rgba(92, 87, 166, 0.07)'
      ctx.lineWidth = 1
      for (const mult of [0.85, 1.18, 1.56]) {
        ctx.beginPath()
        ctx.arc(cx, cy, baseRadius * mult, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()

      // Subtle drifting stars
      for (const s of stars) {
        const drift = reduced ? 0 : (t * 0.004 * s.depth) % 1
        const px = ((s.x + drift) % 1) * width + smoothX * 14 * s.depth
        const py = s.y * height + smoothY * 10 * s.depth
        const twinkle = reduced ? 1 : 0.65 + 0.35 * Math.sin(t * s.speed + s.phase)
        const alpha = s.baseAlpha * twinkle * (isDark ? 1 : 0.35)
        ctx.beginPath()
        ctx.arc(px, py, s.r, 0, Math.PI * 2)
        ctx.fillStyle = s.warm
          ? `rgba(216, 195, 155, ${alpha.toFixed(3)})`
          : isDark
            ? `rgba(238, 234, 226, ${alpha.toFixed(3)})`
            : `rgba(92, 87, 166, ${alpha.toFixed(3)})`
        ctx.fill()
      }

      if (!reduced) {
        raf = requestAnimationFrame(draw)
      }
    }

    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      if (interactive) window.removeEventListener('pointermove', onPointer)
    }
  }, [interactive])

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {/* Soft lunar horizon & celestial light */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 72% 36%, color-mix(in srgb, var(--t-brand-500) 11%, transparent), transparent 68%), radial-gradient(ellipse 52% 45% at 18% 92%, color-mix(in srgb, var(--t-gold) 8%, transparent), transparent 72%)',
        }}
      />
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  )
}
