// Readable text colours for numbers on page surfaces (light and dark).
// Pairs mirror BADGE_TONES: -700 on white (>= 4.5:1), -100 on dark surfaces.
export const TONE_TEXT_CLASS = {
  success: 'text-success-700 dark:text-success-100',
  warning: 'text-warning-700 dark:text-warning-100',
  danger: 'text-danger-700 dark:text-danger-100',
  info: 'text-primary-700 dark:text-primary-100',
  neutral: 'text-neutral-700',
}

export const TONE_FILL_CLASS = {
  success: 'bg-success-600 dark:bg-success-500',
  warning: 'bg-warning-600 dark:bg-warning-500',
  danger: 'bg-danger-600 dark:bg-danger-500',
  info: 'bg-primary-600 dark:bg-primary-500',
  neutral: 'bg-neutral-500',
}

export function toneTextClass(tone) {
  return Object.prototype.hasOwnProperty.call(TONE_TEXT_CLASS, tone)
    ? TONE_TEXT_CLASS[tone]
    : TONE_TEXT_CLASS.neutral
}

export function toneFillClass(tone) {
  return Object.prototype.hasOwnProperty.call(TONE_FILL_CLASS, tone)
    ? TONE_FILL_CLASS[tone]
    : TONE_FILL_CLASS.neutral
}
