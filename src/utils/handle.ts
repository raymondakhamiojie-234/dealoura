// Helpers for showing seller handles publicly without leaking email addresses.

export const USERNAME_PATTERN = /^[a-zA-Z0-9_.]{3,30}$/

export function validateUsername(username: string | null | undefined): string | null {
  const value = (username || '').trim()
  if (!value) return 'Username is required.'
  if (value.includes('@')) return 'Username cannot be an email address.'
  if (!USERNAME_PATTERN.test(value)) {
    return 'Username must be 3–30 characters: letters, numbers, underscores or dots.'
  }
  return null
}

/** Never show an email address as a public handle. */
export function publicHandle(username?: string | null, id?: string | null): string {
  if (username && !username.includes('@')) return username
  return id ? `user_${id.slice(0, 8)}` : 'seller'
}

/** URL-safe path to a seller's store, or null when there is no safe handle. */
export function sellerPath(username?: string | null): string | null {
  if (!username || username.includes('@')) return null
  return `/seller/${encodeURIComponent(username)}`
}

/** Case-insensitive match of a ?platform= value to the canonical platform name. */
export const PLATFORMS = ['YouTube', 'TikTok', 'Instagram', 'Twitter / X', 'Facebook', 'Discord'] as const

export function normalizePlatform(value?: string | null): string | null {
  if (!value || value === 'All') return null
  const v = value.trim().toLowerCase()
  const aliases: Record<string, string> = { twitter: 'Twitter / X', x: 'Twitter / X', fb: 'Facebook', yt: 'YouTube' }
  if (aliases[v]) return aliases[v]
  return PLATFORMS.find((p) => p.toLowerCase() === v) ?? null
}

/** Show "https://facebook.com/webnixpage" as "@webnixpage"; leave plain handles alone. */
export function displayAccountHandle(raw?: string | null): string | null {
  if (!raw) return null
  const value = raw.trim()
  if (/^https?:\/\//i.test(value) || /^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(value)) {
    try {
      const url = new URL(/^https?:/i.test(value) ? value : `https://${value}`)
      const id = url.searchParams.get('id')
      const seg = url.pathname.split('/').filter(Boolean).filter((s) => s !== 'profile.php' && s !== 'channel' && s !== 'c')
      const last = id || seg[seg.length - 1]
      if (last) return last.startsWith('@') ? last : `@${last}`
    } catch {
      /* fall through */
    }
  }
  return value.startsWith('@') ? value : `@${value}`
}
