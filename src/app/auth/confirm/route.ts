import { type EmailOtpType } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

function getRedirectBase(request: NextRequest): string {
  const { origin } = new URL(request.url)
  const forwardedHost = request.headers.get('x-forwarded-host')
  const isLocalEnv = process.env.NODE_ENV === 'development'

  if (!isLocalEnv && forwardedHost) {
    const protocol = request.headers.get('x-forwarded-proto') || 'https'
    return `${protocol}://${forwardedHost}`
  }

  return origin
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const code = searchParams.get('code')
  const oauthError = searchParams.get('error')
  const oauthErrorDescription = searchParams.get('error_description')

  let next = searchParams.get('next') ?? '/'
  if (!next.startsWith('/') || next.startsWith('//')) {
    next = '/'
  }

  const baseUrl = getRedirectBase(request)

  // Surface OAuth provider errors (e.g. access_denied, redirect_uri_mismatch, DB trigger error)
  if (oauthError) {
    const msg = oauthErrorDescription || oauthError
    return NextResponse.redirect(`${baseUrl}/error?message=${encodeURIComponent(msg)}`)
  }

  const supabase = await createClient()

  // Handle PKCE Code exchange (Google OAuth, password reset, and modern auth)
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${baseUrl}${next}`)
    }
    return NextResponse.redirect(`${baseUrl}/error?message=${encodeURIComponent(error.message)}`)
  }

  // Handle token_hash verification (email OTPs)
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    })

    if (!error) {
      return NextResponse.redirect(`${baseUrl}${next}`)
    }
    return NextResponse.redirect(`${baseUrl}/error?message=${encodeURIComponent(error.message)}`)
  }

  // Fallback error
  return NextResponse.redirect(
    `${baseUrl}/error?message=${encodeURIComponent('Invalid or expired authentication callback.')}`
  )
}
