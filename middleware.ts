// middleware.ts
import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient, type CookieOptions } from '@supabase/ssr'

type AuthCookie = { name: string; value: string; options: CookieOptions }

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // ── Always allow these paths ──────────────────────────────────────────────
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/reset-password') ||
    pathname === '/api/automation/lead-whatsapp' ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon')
  ) {
    return NextResponse.next()
  }

  const pendingCookies: AuthCookie[] = []

  // ── Create Supabase server client with cookie handling ─────────────────────
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet: AuthCookie[]) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value)
            pendingCookies.push({ name, value, options })
          })
        },
      },
    }
  )

  // ── Check session ──────────────────────────────────────────────────────────
  // getUser() re-validates the token against the Auth server on every request.
  // getSession() only decodes the cookie locally and does not verify it, so a
  // tampered/forged cookie could otherwise pass this check.
  const { data: { user } } = await supabase.auth.getUser()

  let response: NextResponse
  if (user) {
    response = NextResponse.next({ request })
  } else {
    const loginUrl = new URL('/login', request.url)
    // Only set ?next= for non-root paths to avoid loops
    if (pathname !== '/' && pathname !== '/dashboard') {
      loginUrl.searchParams.set('next', pathname)
    }
    response = NextResponse.redirect(loginUrl)
  }

  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options)
  }
  if (pendingCookies.length) {
    response.headers.set('Cache-Control', 'private, no-store')
  }

  return response
}

export const config = {
  matcher: [
    // Match all paths except static files and images
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
