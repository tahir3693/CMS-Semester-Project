import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import * as fc from 'fast-check'
import { Plus } from 'lucide-react'
import Button from './Button'
import IconButton from './IconButton'
import Card from './Card'
import Input from './Input'
import Select from './Select'
import Textarea from './Textarea'

const RUNS = { numRuns: 100 }

const text = fc
  .string({ minLength: 1, maxLength: 30 })
  .map((s) => s.replace(/[^a-zA-Z0-9]/g, ''))
  .filter((s) => s.length > 0)

const idArb = fc.option(text.map((s) => `f${s}`), { nil: undefined })

const FIELDS = {
  Input: { tag: 'input', render: (p) => <Input {...p} /> },
  Select: {
    tag: 'select',
    render: (p) => (
      <Select {...p}>
        <option value="a">A</option>
      </Select>
    ),
  },
  Textarea: { tag: 'textarea', render: (p) => <Textarea {...p} /> },
}

describe('form field properties', () => {
  // Feature: ui-redesign, Property 13: Form fields are labelled and report errors accessibly
  // **Validates: Requirements 7.3, 7.8**
  it('Property 13: Form fields are labelled and report errors accessibly', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('Input', 'Select', 'Textarea'),
        text,
        fc.option(text, { nil: undefined }),
        idArb,
        (name, label, error, id) => {
          const { tag, render: renderField } = FIELDS[name]
          const { container, unmount } = render(renderField({ label, error, id }))
          try {
            const field = container.querySelector(tag)
            const labelEl = container.querySelector('label')
            expect(field).not.toBeNull()
            expect(labelEl).not.toBeNull()
            expect(labelEl.textContent).toBe(label)
            expect(field.id).toBeTruthy()
            expect(labelEl.getAttribute('for')).toBe(field.id)
            if (id) expect(field.id).toBe(id)

            if (error) {
              expect(field.getAttribute('aria-invalid')).toBe('true')
              const ids = (field.getAttribute('aria-describedby') || '').split(' ')
              const errorEl = ids
                .map((i) => container.ownerDocument.getElementById(i))
                .find((el) => el && el.textContent === error)
              expect(errorEl).toBeTruthy()
            } else {
              expect(field.getAttribute('aria-invalid')).toBeNull()
            }
          } finally {
            unmount()
          }
        },
      ),
      RUNS,
    )
  })
})

const FOCUS = [
  'focus-visible:outline-none',
  'focus-visible:ring-2',
  'focus-visible:ring-primary-600',
  'focus-visible:ring-offset-2',
]

const labelArb = fc
  .string({ minLength: 1, maxLength: 40 })
  .filter((s) => s.trim().length > 0)

const classNameArb = fc.option(text, { nil: undefined })

describe('accessible name and class contract properties', () => {
  // Feature: ui-redesign, Property 14: Icon-only buttons have an accessible name
  // **Validates: Requirements 7.4, 7.5, 10.7**
  it('Property 14: Icon-only buttons have an accessible name', () => {
    fc.assert(
      fc.property(labelArb, fc.constantFrom('ghost', 'secondary'), (label, variant) => {
        const { container, unmount } = render(
          <IconButton icon={Plus} label={label} variant={variant} />,
        )
        try {
          const button = container.querySelector('button')
          expect(button.getAttribute('aria-label')).toBe(label)
          expect(button.getAttribute('aria-label').trim()).not.toBe('')
          const icon = button.querySelector('svg')
          expect(icon).not.toBeNull()
          expect(icon.getAttribute('aria-hidden')).toBe('true')
        } finally {
          unmount()
        }
      }),
      RUNS,
    )
  })

  // Feature: ui-redesign, Property 15: Shared interactive components keep their class contract
  // **Validates: Requirements 3.2, 3.3, 6.12, 7.1, 7.2**
  it('Property 15: Shared interactive components keep their class contract', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('primary', 'secondary', 'danger', 'ghost'),
        fc.constantFrom('md', 'sm'),
        fc.boolean(),
        fc.boolean(),
        classNameArb,
        text,
        (variant, size, disabled, loading, className, children) => {
          const buttons = [
            <Button variant={variant} size={size} disabled={disabled} loading={loading} className={className}>
              {children}
            </Button>,
            <IconButton
              icon={Plus}
              label={children}
              variant={variant === 'secondary' ? 'secondary' : 'ghost'}
              disabled={disabled}
              className={className}
            />,
          ]
          for (const el of buttons) {
            const { container, unmount } = render(el)
            try {
              const cls = container.querySelector('button').className.split(/\s+/)
              expect(cls).toContain('min-h-10')
              expect(cls).toContain('min-w-10')
              expect(cls).toContain('rounded-lg')
              for (const c of FOCUS) expect(cls).toContain(c)
            } finally {
              unmount()
            }
          }

          for (const name of ['Input', 'Select', 'Textarea']) {
            const { tag, render: renderField } = FIELDS[name]
            const { container, unmount } = render(renderField({ label: children, className }))
            try {
              const cls = container.querySelector(tag).className.split(/\s+/)
              for (const c of ['min-h-10', 'rounded-lg', 'border', 'border-neutral-300', 'text-sm', ...FOCUS]) {
                expect(cls).toContain(c)
              }
            } finally {
              unmount()
            }
          }

          const { container, unmount } = render(<Card className={className}>{children}</Card>)
          try {
            const cls = container.firstChild.className.split(/\s+/)
            for (const c of ['rounded-xl', 'border', 'border-neutral-200', 'shadow-card']) {
              expect(cls).toContain(c)
            }
          } finally {
            unmount()
          }
        },
      ),
      RUNS,
    )
  })
})
