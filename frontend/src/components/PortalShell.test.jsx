import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import PortalShell from './PortalShell'

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    role: 'student',
    user: { email: 'student@example.com' },
    logout: vi.fn(),
  }),
}))

function renderShell() {
  return render(
    <MemoryRouter initialEntries={['/student/dashboard']}>
      <Routes>
        <Route element={<PortalShell />}>
          <Route path="/student/dashboard" element={<p>Dashboard page</p>} />
          <Route path="/student/courses" element={<p>Courses page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const drawer = () => document.getElementById('portal-sidebar')
const menuButton = () => screen.getByRole('button', { name: /menu/i })
const isOpen = () => drawer().className.includes(' translate-x-0 visible')

afterEach(() => {
  cleanup()
  document.body.classList.remove('overflow-hidden')
})

describe('PortalShell', () => {
  it('exposes header, labelled nav and main landmarks', () => {
    renderShell()
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Portal navigation' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent('Dashboard page')
  })

  it('uses responsive and reduced-motion class strings', () => {
    renderShell()
    expect(drawer().className).toContain('lg:static')
    expect(drawer().className).toContain('-translate-x-full')
    expect(drawer().className).toContain('motion-reduce:transition-none')
  })

  it('opens the drawer when the menu button is activated', async () => {
    const user = userEvent.setup()
    renderShell()
    expect(isOpen()).toBe(false)
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false')
    await user.click(menuButton())
    expect(isOpen()).toBe(true)
    expect(drawer().className).not.toContain(' -translate-x-full')
    expect(menuButton()).toHaveAttribute('aria-expanded', 'true')
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.click(menuButton())
    await user.keyboard('{Escape}')
    expect(isOpen()).toBe(false)
  })

  it('closes on backdrop click', async () => {
    const user = userEvent.setup()
    const { container } = renderShell()
    await user.click(menuButton())
    const backdrop = container.querySelector('div.fixed.inset-0')
    expect(backdrop).not.toBeNull()
    await user.click(backdrop)
    expect(isOpen()).toBe(false)
    expect(container.querySelector('div.fixed.inset-0')).toBeNull()
  })

  it('closes when a navigation link is selected', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.click(menuButton())
    await user.click(screen.getByRole('link', { name: 'Courses' }))
    expect(isOpen()).toBe(false)
    expect(screen.getByRole('main')).toHaveTextContent('Courses page')
  })

  it('moves focus into the drawer on open and back to the menu button on close', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.click(menuButton())
    expect(drawer().contains(document.activeElement)).toBe(true)
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(menuButton())
  })

  it('sets body overflow-hidden only while the drawer is open', async () => {
    const user = userEvent.setup()
    renderShell()
    expect(document.body).not.toHaveClass('overflow-hidden')
    await user.click(menuButton())
    expect(document.body).toHaveClass('overflow-hidden')
    await user.keyboard('{Escape}')
    expect(document.body).not.toHaveClass('overflow-hidden')
  })
})
