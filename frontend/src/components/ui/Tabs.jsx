import { useId, useRef, useState } from 'react'

const TAB_BASE =
  'min-h-10 px-4 text-sm font-medium border-b-2 -mb-px ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-50'
const TAB_ACTIVE = 'border-primary-600 text-primary-700'
const TAB_INACTIVE = 'border-transparent text-neutral-600 hover:text-neutral-900'

export default function Tabs({
  tabs = [],
  value,
  defaultValue,
  onChange,
  'aria-label': ariaLabel,
  className = '',
}) {
  const baseId = useId()
  const refs = useRef([])
  const [inner, setInner] = useState(defaultValue ?? tabs[0]?.id)
  const controlled = value !== undefined
  const current = controlled ? value : inner
  const found = tabs.findIndex((t) => t.id === current)
  const activeIndex = found === -1 ? 0 : found

  if (tabs.length === 0) return null

  function select(index) {
    const tab = tabs[index]
    if (!tab) return
    if (!controlled) setInner(tab.id)
    onChange?.(tab.id)
    refs.current[index]?.focus()
  }

  function onKeyDown(event) {
    const last = tabs.length - 1
    let next
    if (event.key === 'ArrowRight') next = activeIndex === last ? 0 : activeIndex + 1
    else if (event.key === 'ArrowLeft') next = activeIndex === 0 ? last : activeIndex - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else return
    event.preventDefault()
    select(next)
  }

  const tabId = (id) => `${baseId}-tab-${id}`
  const panelId = (id) => `${baseId}-panel-${id}`

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto border-b border-neutral-200"
      >
        {tabs.map((tab, index) => {
          const selected = index === activeIndex
          return (
            <button
              key={tab.id}
              ref={(el) => {
                refs.current[index] = el
              }}
              type="button"
              role="tab"
              id={tabId(tab.id)}
              aria-selected={selected}
              aria-controls={panelId(tab.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(index)}
              className={`${TAB_BASE} ${selected ? TAB_ACTIVE : TAB_INACTIVE}`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={panelId(tab.id)}
          aria-labelledby={tabId(tab.id)}
          hidden={index !== activeIndex}
          tabIndex={0}
          className="pt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          {index === activeIndex ? tab.content : null}
        </div>
      ))}
    </div>
  )
}
