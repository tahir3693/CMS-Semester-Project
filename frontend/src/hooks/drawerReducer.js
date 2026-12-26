export const initialDrawerState = { open: false }

// events: 'TOGGLE' | 'OPEN' | 'CLOSE' | 'ESCAPE' | 'BACKDROP' | 'NAVIGATE' | 'RESIZE_DESKTOP'
export function drawerReducer(state, event) {
  switch (event) {
    case 'TOGGLE':
      return { open: !state.open }
    case 'OPEN':
      return { open: true }
    case 'CLOSE':
    case 'ESCAPE':
    case 'BACKDROP':
    case 'NAVIGATE':
    case 'RESIZE_DESKTOP':
      return { open: false }
    default:
      return state
  }
}
