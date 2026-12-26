// Pure helpers that detect design-rule violations in source text and package.json dependencies.

// Hex color: 3, 4, 6 or 8 hex digits, not part of a longer word, entity (&#123;) or path/URL.
const HEX_COLOR = /(?<![\w&/?.-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g

// Functional color notations.
const FUNCTIONAL_COLOR = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*[^()]*\)/gi

// Text directly before a "#fragment" that marks it as a link target or SVG reference, not a color.
const FRAGMENT_CONTEXT =
  /(?:\b(?:href|to|src|action|formAction|xlinkHref|xlink:href|navigate|replace|push|url|location\.hash)\s*[=(:]?\s*\{?\s*[`"']?|url\(\s*[`"']?)$/i

const SPACING_PREFIX =
  '(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y|top|right|bottom|left|start|end)'
const ARBITRARY_SPACING = new RegExp(`(?<![\\w-])-?${SPACING_PREFIX}-\\[[^\\]\\s]+\\]`, 'g')

const COLOR_UTILITY =
  '(?:bg|text|border|border-x|border-y|border-t|border-r|border-b|border-l|ring|ring-offset|divide|outline|fill|stroke|from|via|to|shadow|accent|caret|decoration|placeholder)'
const DEFAULT_PALETTE =
  '(?:gray|slate|zinc|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)'
const DEFAULT_PALETTE_CLASS = new RegExp(
  `(?<![\\w-])${COLOR_UTILITY}-${DEFAULT_PALETTE}-(?:50|100|200|300|400|500|600|700|800|900|950)(?:/\\d+)?(?![\\w-])`,
  'g',
)

export function findHardcodedColors(text) {
  const source = typeof text === 'string' ? text : ''
  const found = []

  for (const m of source.matchAll(HEX_COLOR)) {
    const before = source.slice(Math.max(0, m.index - 40), m.index)
    if (FRAGMENT_CONTEXT.test(before)) continue
    found.push({ index: m.index, value: m[0] })
  }
  for (const m of source.matchAll(FUNCTIONAL_COLOR)) {
    found.push({ index: m.index, value: m[0] })
  }

  return found.sort((a, b) => a.index - b.index).map((f) => f.value)
}

export function findArbitrarySpacing(text) {
  const source = typeof text === 'string' ? text : ''
  return [...source.matchAll(ARBITRARY_SPACING)].map((m) => m[0])
}

export function findDefaultPaletteClasses(text) {
  const source = typeof text === 'string' ? text : ''
  return [...source.matchAll(DEFAULT_PALETTE_CLASS)].map((m) => m[0])
}

const ALLOWED_STYLE_PACKAGES = new Set([
  'tailwindcss',
  'postcss',
  'autoprefixer',
  'lucide-react',
  'recharts',
])

const FORBIDDEN_PACKAGE_PATTERNS = [
  /^@mui\//,
  /^@material-ui\//,
  /^@chakra-ui\//,
  /^antd$/,
  /^@ant-design\//,
  /^@headlessui\//,
  /^@radix-ui\//,
  /^@mantine\//,
  /^@nextui-org\//,
  /^@heroicons\//,
  /^@fortawesome\//,
  /^@fontsource(?:-variable)?\//,
  /^@emotion\//,
  /^@nivo\//,
  /^@tailwindcss\//,
  /^react-bootstrap$/,
  /^bootstrap$/,
  /^bulma$/,
  /^semantic-ui/,
  /^styled-components$/,
  /^sass$/,
  /^less$/,
  /^stylus$/,
  /^react-icons$/,
  /^heroicons$/,
  /^feather-icons$/,
  /^react-feather$/,
  /^phosphor-react$/,
  /^@phosphor-icons\//,
  /^@tabler\//,
  /^chart\.js$/,
  /^react-chartjs-2$/,
  /^victory/,
  /^d3$/,
  /^d3-/,
  /^nivo$/,
  /^daisyui$/,
  /^flowbite/,
  /^tailwind-merge$/,
  /^clsx$/,
  /^class-variance-authority$/,
  /^framer-motion$/,
  /^primereact$/,
  /^semantic-ui-react$/,
]

// Accepts an array of names, a { name: version } map, or a package.json-like object
// ({ dependencies, devDependencies }). Returns the forbidden package names, in input order.
export function findForbiddenDependencies(deps) {
  let names = []
  if (Array.isArray(deps)) {
    names = deps
  } else if (deps && typeof deps === 'object') {
    const isPackageJson = 'dependencies' in deps || 'devDependencies' in deps
    names = isPackageJson
      ? [...Object.keys(deps.dependencies ?? {}), ...Object.keys(deps.devDependencies ?? {})]
      : Object.keys(deps)
  }
  return names.filter(
    (name) =>
      typeof name === 'string' &&
      !ALLOWED_STYLE_PACKAGES.has(name) &&
      FORBIDDEN_PACKAGE_PATTERNS.some((re) => re.test(name)),
  )
}
