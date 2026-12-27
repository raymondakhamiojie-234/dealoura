'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { validateUsername } from '@/utils/handle'

export async function updateProfile(formData: FormData) {
  const full_name = formData.get('full_name') as string
  const username = ((formData.get('username') as string) || '').trim()
  const usernameError = validateUsername(username)
  if (usernameError) return { error: usernameError }
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated' }
  }

  const { error } = await supabase
    .from('user_profiles')
    .update({ 
      full_name, 
      username,
      updated_at: new Date().toISOString()
    })
    .eq('id', user.id)

  if (error) {
    if (error.code === '23505') return { error: 'That username is already taken.' }
    return { error: error.message }
  }

  revalidatePath('/dashboard/profile')
  return { success: true }
}

export async function changePassword(formData: FormData) {
  const password = formData.get('password') as string
  if (!password || password.length < 8) return { error: 'Password must be at least 8 characters.' }
  const supabase = await createClient()

  const { error } = await supabase.auth.updateUser({
    password
  })

  if (error) {
    return { error: error.message }
  }

  return { success: true }
}
