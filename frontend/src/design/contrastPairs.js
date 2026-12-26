// Every text/background token pair used in the app.
// Tokens are paths into tailwind.config.js colors, for example 'neutral.900'.
// 'white' is the only non-scale token. Add a pair here when a component uses a new combination.
// Set large: true only for text of 24px or more (or 18.66px bold or more).

export const contrastPairs = [
  // Body and secondary text
  { name: 'Body text on white', foreground: 'neutral.900', background: 'white' },
  { name: 'Body text on page background', foreground: 'neutral.900', background: 'neutral.50' },
  { name: 'Secondary text on white', foreground: 'neutral.700', background: 'white' },
  { name: 'Secondary text on page background', foreground: 'neutral.700', background: 'neutral.50' },
  { name: 'Muted text on white', foreground: 'neutral.600', background: 'white' },
  { name: 'Muted text on page background', foreground: 'neutral.600', background: 'neutral.50' },
  { name: 'Placeholder and hint on white', foreground: 'neutral.500', background: 'white' },

  // Buttons
  { name: 'Primary button', foreground: 'white', background: 'primary.600' },
  { name: 'Primary button hover', foreground: 'white', background: 'primary.700' },
  { name: 'Danger button', foreground: 'white', background: 'danger.600' },
  { name: 'Danger button hover', foreground: 'white', background: 'danger.700' },
  { name: 'Secondary button', foreground: 'neutral.700', background: 'white' },
  { name: 'Secondary button hover', foreground: 'neutral.700', background: 'neutral.50' },
  { name: 'Ghost button hover', foreground: 'neutral.700', background: 'neutral.100' },

  // Navigation and links
  { name: 'Sidebar link', foreground: 'neutral.700', background: 'white' },
  { name: 'Active nav item', foreground: 'primary.700', background: 'primary.50' },
  { name: 'Link', foreground: 'primary.700', background: 'white' },

  // Badges
  { name: 'Success badge', foreground: 'success.800', background: 'success.100' },
  { name: 'Warning badge', foreground: 'warning.800', background: 'warning.100' },
  { name: 'Danger badge', foreground: 'danger.800', background: 'danger.100' },
  { name: 'Neutral badge', foreground: 'neutral.700', background: 'neutral.100' },

  // Panels and messages
  { name: 'Error panel text', foreground: 'danger.800', background: 'danger.50' },
  { name: 'Warning panel text', foreground: 'warning.800', background: 'warning.50' },
  { name: 'Field error text on white', foreground: 'danger.700', background: 'white' },

  // Chat
  { name: 'Assistant bubble', foreground: 'neutral.900', background: 'neutral.100' },
  { name: 'User bubble', foreground: 'white', background: 'primary.600' },
]

export default contrastPairs
