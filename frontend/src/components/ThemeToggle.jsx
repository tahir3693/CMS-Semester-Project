import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import IconButton from './ui/IconButton'

/** Switches between light and dark theme. Label names the theme it switches to. */
export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'
  return (
    <IconButton
      icon={isDark ? Sun : Moon}
      label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={toggleTheme}
    />
  )
}
