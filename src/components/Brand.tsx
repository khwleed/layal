import { Link } from '@tanstack/react-router'
import type { SVGProps } from 'react'
import { cx } from './ui'

type MarkProps = SVGProps<SVGSVGElement> & {
  size?: number
  variant?: 'default' | 'light' | 'dark'
}

/**
 * Layal (ليالٍ) standalone brand symbol:
 * A refined crescent and guiding star framed by a subtle radial ring
 * that visually echoes the 30-juz Quran atlas.
 */
export function LayalMark({ size = 24, variant = 'default', className, ...props }: MarkProps) {
  const moonColor = variant === 'dark' ? '#5B3AA6' : '#E3C172'
  const starColor = variant === 'dark' ? '#1A1522' : '#FBF7EE'
  const ringColor = variant === 'dark' ? '#6D4BB8' : '#B8A2F0'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="16" cy="16" r="13.5" stroke={ringColor} strokeOpacity="0.42" strokeWidth="1.1" strokeDasharray="2.2 2.8" />
      <rect x="8.5" y="8.5" width="15" height="15" rx="1.5" stroke={moonColor} strokeOpacity="0.28" strokeWidth="0.9" />
      <rect x="8.5" y="8.5" width="15" height="15" rx="1.5" transform="rotate(45 16 16)" stroke={moonColor} strokeOpacity="0.28" strokeWidth="0.9" />
      <path d="M18.4 7.8A8.6 8.6 0 1 0 24.8 19.8A6.9 6.9 0 1 1 18.4 7.8Z" fill={moonColor} />
      <path d="M21.8 8.4L22.7 10.7L25 11.6L22.7 12.5L21.8 14.8L20.9 12.5L18.6 11.6L20.9 10.7Z" fill={starColor} />
    </svg>
  )
}

/**
 * Primary Layal wordmark with optional Arabic (ليالٍ) treatment.
 */
export function LayalWordmark({
  to = '/',
  showArabic = true,
  size = 'md',
  tone = 'auto',
  railLabel = false,
  className,
}: {
  to?: '/' | '/me' | '/discover'
  showArabic?: boolean
  size?: 'sm' | 'md' | 'lg'
  tone?: 'auto' | 'light' | 'dark'
  railLabel?: boolean
  className?: string
}) {
  const boxSize = size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-2xl' : 'h-9 w-9 rounded-xl'
  const iconSize = size === 'sm' ? 20 : size === 'lg' ? 28 : 23
  const titleSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-[19px]'
  const arabicSize = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base'

  const content = (
    <>
      <span
        className={cx(
          'flex shrink-0 items-center justify-center shadow-sm ring-1',
          boxSize,
          tone === 'dark'
            ? 'bg-[#f4f0e8] text-[#5b3aa6] ring-[#d4c6eb]'
            : 'bg-[#170f26] text-gold ring-gold/30',
        )}
      >
        <LayalMark size={iconSize} variant={tone === 'dark' ? 'dark' : 'default'} />
      </span>
      <span className={cx('flex items-baseline gap-2 leading-none', railLabel && 'rail-label')}>
        <span
          className={cx(
            'font-display font-semibold tracking-tight',
            titleSize,
            tone === 'light' ? 'text-[#fbf7ee]' : tone === 'dark' ? 'text-[#1a1522]' : 'text-stone-900',
          )}
        >
          Layal
        </span>
        {showArabic && (
          <span
            lang="ar"
            dir="rtl"
            className={cx(
              'font-[var(--font-arabic)] font-normal opacity-90',
              arabicSize,
              tone === 'light' ? 'text-[#e3c172]' : tone === 'dark' ? 'text-[#5b3aa6]' : 'text-gold-ink dark:text-gold',
            )}
          >
            ليالٍ
          </span>
        )}
      </span>
    </>
  )

  return (
    <Link to={to} className={cx('inline-flex items-center gap-2.5 focus:outline-none', className)} aria-label="Layal">
      {content}
    </Link>
  )
}
