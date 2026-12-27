'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { validateUsername } from '@/utils/handle'

export async function login(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const redirectTo = (formData.get('redirect') as string) || (formData.get('next') as string) || '/'
  const supabase = await createClient()

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    const msg = /email not confirmed/i.test(error.message)
      ? 'Please confirm your email first. Check your inbox for the verification link.'
      : 'Incorrect email or password.'
    return { error: msg }
  }

  revalidatePath('/', 'layout')
  redirect(redirectTo)
}

export async function signup(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const username = ((formData.get('username') as string) || '').trim() // Custom field for our schema

  const usernameError = validateUsername(username)
  if (usernameError) return { error: usernameError }
  if (!password || password.length < 8) return { error: 'Password must be at least 8 characters.' }

  const supabase = await createClient()

  // Username must be unique (user_profiles.username is UNIQUE); check first for a clear message.
  const { data: taken } = await supabase
    .from('user_profiles')
    .select('id')
    .ilike('username', username)
    .maybeSingle()
  if (taken) return { error: 'That username is already taken.' }

  const headerList = await headers()
  const host = headerList.get('x-forwarded-host') || headerList.get('host')
  const protocol = headerList.get('x-forwarded-proto') || 'https'
  const origin = process.env.NEXT_PUBLIC_SITE_URL || (host ? `${protocol}://${host}` : 'https://dealoura.com')

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/confirm`,
      data: {
        username: username, // This gets passed to the database via our trigger
      }
    }
  })

  if (error) {
    if (/sending confirmation email/i.test(error.message)) {
      console.error('Supabase could not send the confirmation email. Configure custom SMTP in Supabase Auth settings.', error)
      return { error: "We couldn't send your confirmation email right now. Please try again in a few minutes or sign up with Google." }
    }
    if (/already registered/i.test(error.message)) {
      return { error: 'An account with this email already exists. Try signing in instead.' }
    }
    return { error: error.message }
  }

  // Next.js will redirect to this page asking them to verify their email
  redirect(`/verify-email?email=${encodeURIComponent(email)}`)
}

export async function resendVerification(formData: FormData) {
  const email = formData.get('email') as string
  if (!email) return { error: 'No email provided' }

  const supabase = await createClient()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
  })

  if (error) {
    redirect(`/verify-email?email=${encodeURIComponent(email)}&error=${encodeURIComponent(error.message)}`)
  }

  redirect(`/verify-email?email=${encodeURIComponent(email)}&resent=true`)
}

export async function requestPasswordReset(formData: FormData) {
  const email = formData.get('email') as string
  if (!email) return { error: 'Email is required' }

  const supabase = await createClient()
  
  // Dynamically resolve origin from headers or environment
  const headerList = await headers()
  const host = headerList.get('x-forwarded-host') || headerList.get('host')
  const protocol = headerList.get('x-forwarded-proto') || 'https'
  const origin = process.env.NEXT_PUBLIC_SITE_URL || (host ? `${protocol}://${host}` : 'https://dealoura.com')
  
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=/reset-password`,
  })

  if (error) {
    // Rate limits / SMTP errors are worth surfacing; never reveal whether the email exists.
    console.error('Password reset email failed', error)
    return { error: "We couldn't send the reset email right now. Please try again in a few minutes." }
  }

  return { success: true }
}

export async function updatePasswordReset(formData: FormData) {
  const password = formData.get('password') as string
  if (!password || password.length < 8) {
    return { error: 'Password must be at least 8 characters' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({
    password,
  })

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/', 'layout')
  redirect('/login?message=Password updated successfully')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  
  revalidatePath('/', 'layout')
  redirect('/login')
}
