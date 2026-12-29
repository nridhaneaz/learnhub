import { auth } from '@/auth'
import { auth as adminAuth } from '@/admin-auth'
import { prisma } from '@/lib/prisma'

export async function getCurrentDatabaseUser() {
  const session = await auth()
  if (!session?.user?.id) return null

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, active: true },
  })
  if (!user?.active || user.role !== 'student') return null
  return user
}

export async function requireStudent() {
  const user = await getCurrentDatabaseUser()
  return user
}

export async function getCurrentAdminDatabaseUser() {
  const session = await adminAuth()
  if (!session?.user?.id) return null

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, active: true },
  })
  if (!user?.active || user.role !== 'admin') return null
  return user
}

export async function requireAdmin() {
  return getCurrentAdminDatabaseUser()
}
