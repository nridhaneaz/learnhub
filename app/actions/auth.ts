'use server'

import { signOut as signOutAdmin } from '@/admin-auth'
import { signOut as signOutStudent } from '@/auth'
import { adminRoutes } from '@/lib/routes'

export async function logoutAdmin() {
  await signOutAdmin({ redirectTo: adminRoutes.login() })
}

export async function logoutStudent() {
  await signOutStudent({ redirectTo: '/' })
}
