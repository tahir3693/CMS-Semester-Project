export const APP_NAME = 'University CMS'

export function formatDocumentTitle(title) {
  const text = typeof title === 'string' ? title.trim() : ''
  return text ? `${text} | ${APP_NAME}` : APP_NAME
}