type RevalidationTarget = { path: string; tag?: string } | { tag: string }

export async function refreshPublicSite(target: RevalidationTarget) {
  const secret = process.env.REVALIDATE_SECRET
  if (!secret) return false

  const site = process.env.MAIN_SITE_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : 'https://fiixup.in')
  try {
    const response = await fetch(new URL('/api/revalidate', site), {
      method: 'POST',
      headers: { 'x-revalidate-secret': secret, 'content-type': 'application/json' },
      body: JSON.stringify(target),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    })
    return response.ok
  } catch {
    return false
  }
}
