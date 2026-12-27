// Every text/background token pair used in the app, per theme.
// Tokens are paths into `palette` (light) or `darkPalette` (dark) exported by tailwind.config.js,
// for example 'neutral.900'. Non-scale tokens: 'white' and 'surface'.
// theme: 'light', 'dark' or 'both' (the pair is checked against each palette).
// Set large: true only for text of 24px or more (or 18.66px bold or more).
// Add a pair here when a component uses a new combination.
export const contrastPairs = [
  // Body and secondary text
  { name: 'Body text on surface', foreground: 'neutral.900', background: 'surface', theme: 'both' },
  { name: 'Body text on page background', foreground: 'neutral.900', background: 'neutral.50', theme: 'both' },
  { name: 'Secondary text on surface', foreground: 'neutral.700', background: 'surface', theme: 'both' },
  { name: 'Secondary text on page background', foreground: 'neutral.700', background: 'neutral.50', theme: 'both' },
  { name: 'Muted text on surface', foreground: 'neutral.600', background: 'surface', theme: 'both' },
  { name: 'Muted text on page background', foreground: 'neutral.600', background: 'neutral.50', theme: 'both' },
  { name: 'Placeholder and hint on surface', foreground: 'neutral.500', background: 'surface', theme: 'both' },
  // Buttons
  { name: 'Primary button', foreground: 'white', background: 'primary.600', theme: 'both' },
  { name: 'Primary button hover', foreground: 'white', background: 'primary.700', theme: 'both' },
  { name: 'Danger button', foreground: 'white', background: 'danger.600', theme: 'both' },
  { name: 'Danger button hover', foreground: 'white', background: 'danger.700', theme: 'both' },
  { name: 'Secondary button', foreground: 'neutral.700', background: 'surface', theme: 'both' },
  { name: 'Secondary button hover', foreground: 'neutral.700', background: 'neutral.50', theme: 'both' },
  { name: 'Ghost button hover', foreground: 'neutral.700', background: 'neutral.100', theme: 'both' },
  // Navigation and links
  { name: 'Sidebar link', foreground: 'neutral.700', background: 'surface', theme: 'both' },
  { name: 'Active nav item', foreground: 'primary.700', background: 'primary.50', theme: 'light' },
  { name: 'Link', foreground: 'primary.700', background: 'surface', theme: 'light' },
  // Badges
  { name: 'Success badge', foreground: 'success.800', background: 'success.100', theme: 'light' },
  { name: 'Warning badge', foreground: 'warning.800', background: 'warning.100', theme: 'light' },
  { name: 'Danger badge', foreground: 'danger.800', background: 'danger.100', theme: 'light' },
  { name: 'Neutral badge', foreground: 'neutral.700', background: 'neutral.100', theme: 'both' },
  // Panels and messages
  { name: 'Error panel text', foreground: 'danger.800', background: 'danger.50', theme: 'light' },
  { name: 'Warning panel text', foreground: 'warning.800', background: 'warning.50', theme: 'light' },
  { name: 'Field error text on surface', foreground: 'danger.700', background: 'surface', theme: 'light' },
  // Chat
  { name: 'Assistant bubble', foreground: 'neutral.900', background: 'neutral.100', theme: 'both' },
  { name: 'User bubble', foreground: 'white', background: 'primary.600', theme: 'both' },
  // Dark theme variants (tinted surfaces carry explicit dark: classes)
  { name: 'Active nav item (dark)', foreground: 'primary.100', background: 'primary.900', theme: 'dark' },
  { name: 'Link (dark)', foreground: 'primary.300', background: 'surface', theme: 'dark' },
  { name: 'Success badge (dark)', foreground: 'success.100', background: 'success.900', theme: 'dark' },
  { name: 'Warning badge (dark)', foreground: 'warning.100', background: 'warning.900', theme: 'dark' },
  { name: 'Danger badge (dark)', foreground: 'danger.100', background: 'danger.900', theme: 'dark' },
  { name: 'Error panel text (dark)', foreground: 'danger.100', background: 'danger.900', theme: 'dark' },
  { name: 'Warning panel text (dark)', foreground: 'warning.100', background: 'warning.900', theme: 'dark' },
  { name: 'Field error text on surface (dark)', foreground: 'danger.100', background: 'surface', theme: 'dark' },
]

export const THEMES = ['light', 'dark']

export const pairsForTheme = (theme) =>
  contrastPairs.filter((pair) => pair.theme === 'both' || pair.theme === theme)

export default contrastPairs
