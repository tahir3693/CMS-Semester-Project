export const BADGE_TONES = {
  neutral: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-200 dark:text-neutral-800',
  primary: 'bg-primary-100 text-primary-800 dark:bg-primary-900 dark:text-primary-100',
  success: 'bg-success-100 text-success-800 dark:bg-success-900 dark:text-success-100',
  warning: 'bg-warning-100 text-warning-800 dark:bg-warning-900 dark:text-warning-100',
  danger: 'bg-danger-100 text-danger-800 dark:bg-danger-900 dark:text-danger-100',
}

export default function Badge({ tone = 'neutral', icon = null, children, className = '', ...rest }) {
  const toneClass = Object.prototype.hasOwnProperty.call(BADGE_TONES, tone)
    ? BADGE_TONES[tone]
    : BADGE_TONES.neutral
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${toneClass} ${className}`.trim()}
      {...rest}
    >
      {icon}
      {children}
    </span>
  )
}
