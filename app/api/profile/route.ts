import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const profileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  bio: z.string().trim().max(1000),
})

export async function PATCH(request: Request) {
  const user = await getCurrentDatabaseUser()
  if (!user || !user.active || user.role !== 'student') {
    return NextResponse.json({ error: 'You must be signed in as a student.' }, { status: 401 })
  }

  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = profileSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a name and a bio of at most 1000 characters.' }, { status: 400 })
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: parsed.data,
    select: { id: true, name: true, email: true, bio: true, createdAt: true },
  })

  return NextResponse.json({
    user: { ...updated, createdAt: updated.createdAt.toISOString() },
  })
}
