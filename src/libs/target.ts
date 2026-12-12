const MAX_TARGET_LENGTH = 2048
const schemePattern = /^[a-zA-Z][a-zA-Z\d+.-]*:\/\//
const controlCharacterPattern = /[\u0000-\u001f\u007f]/

export function normalizeTarget(input: string): string | null {
  const value = input.trim()
  if (
    !value ||
    value.length > MAX_TARGET_LENGTH ||
    controlCharacterPattern.test(value)
  ) {
    return null
  }

  const candidate = schemePattern.test(value)
    ? value
    : `https://${value.replace(/^\/+/, '')}`

  try {
    const url = new URL(candidate)
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      !url.hostname
    ) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}
