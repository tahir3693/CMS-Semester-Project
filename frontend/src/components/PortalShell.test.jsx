import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import PortalShell from './PortalShell'
import { ThemeProvider } from '../context/ThemeContext'
import { SIDEBAR_COLLAPSED_KEY } from '../hooks/useSidebarCollapsed'
import { THEME_KEY } from '../theme/theme'

const auth = vi.hoisted(() => ({
  role: 'student',
  logout: () => {},
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    role: auth.role,
    user: { email: 'jane.doe@example.com' },
    logout: auth.logout,
  }),
}))

function renderShell(path = '/student/dashboard') {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<PortalShell />}>
            <Route path="/student/dashboard" element={<p>Dashboard page</p>} />
            <Route path="/student/courses" element={<p>Courses page</p>} />
            <Route path="/student/assistant" element={<p>Assistant page</p>} />
            <Route path="/hostel/dashboard" element={<p>Hostel page</p>} />
          </Route>
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
}

const drawer = () => document.getElementById('portal-sidebar')
const menuButton = () => screen.getByRole('button', { name: /^(close )?menu$/i })
const isOpen = () => drawer().className.includes(' translate-x-0 visible')
const nav = () => screen.getByRole('navigation', { name: 'Portal navigation' })

beforeEach(() => {
  auth.role = 'student'
  auth.logout = vi.fn()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})

afterEach(() => {
  cleanup()
  delete window.matchMedia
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

  it('has a skip link as first focusable element that targets the focusable main', async () => {
    const user = userEvent.setup()
    renderShell()
    const skip = screen.getByRole('link', { name: 'Skip to main content' })
    expect(skip).toHaveAttribute('href', '#main-content')
    await user.tab()
    expect(document.activeElement).toBe(skip)
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'main-content')
    expect(main).toHaveAttribute('tabindex', '-1')
  })

  it('shows the page title in the top bar', () => {
    renderShell('/student/courses')
    expect(within(screen.getByRole('banner')).getByText('Courses')).toBeInTheDocument()
  })

  it('collapses the sidebar to icons with tooltips and persists the choice', async () => {
    const user = userEvent.setup()
    // Desktop width: the collapsed sidebar only applies outside the drawer.
    window.matchMedia = (query) => ({
      matches: query.includes('min-width: 1024px'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })
    const first = renderShell()
    expect(within(nav()).getByRole('link', { name: 'Courses' })).not.toHaveAttribute('title')
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    const link = within(nav()).getByRole('link', { name: 'Courses' })
    expect(link).toHaveAttribute('title', 'Courses')
    expect(link.textContent).toBe('')
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('true')

    first.unmount()
    renderShell()
    expect(within(nav()).getByRole('link', { name: 'Courses' })).toHaveAttribute('title', 'Courses')
    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('false')
    expect(within(nav()).getByRole('link', { name: 'Courses' })).not.toHaveAttribute('title')
  })

  it('opens and closes the user menu with identity and role', async () => {
    const user = userEvent.setup()
    renderShell()
    const trigger = screen.getByRole('button', { name: /user menu: jane doe/i })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).toBeNull()
    await user.click(trigger)
    const menu = screen.getByRole('menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu).getByText('jane.doe@example.com')).toBeInTheDocument()
    expect(within(menu).getByText('Student')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    await user.click(trigger)
    await user.click(screen.getByText('Dashboard page'))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('logs out from the user menu and navigates to /login', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.click(screen.getByRole('button', { name: /user menu/i }))
    await user.click(screen.getByRole('menuitem', { name: 'Logout' }))
    expect(auth.logout).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('toggles the theme, updates the label and persists the choice', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeInTheDocument()
  })

  it('restores a stored dark theme with the matching toggle label', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    renderShell()
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument()
  })

  it('renders the assistant widget for students but not on assistant routes', () => {
    const first = renderShell()
    expect(screen.getByRole('button', { name: 'Open AI assistant' })).toBeInTheDocument()
    first.unmount()
    renderShell('/student/assistant')
    expect(screen.queryByRole('button', { name: /AI assistant/ })).toBeNull()
  })

  it('does not render the assistant widget for hostel_admin', () => {
    auth.role = 'hostel_admin'
    renderShell('/hostel/dashboard')
    expect(screen.queryByRole('button', { name: /AI assistant/ })).toBeNull()
  })
})
