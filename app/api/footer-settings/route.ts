import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { footerSettingsSchema, DEFAULT_FOOTER_SETTINGS, parseFooterSettings } from '@/lib/footer-settings'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const footerSettingsKey = 'footer'

export async function GET() {
  try {
    const record = await prisma.siteSetting.findUnique({ where: { key: footerSettingsKey } })
    if (!record) return NextResponse.json(DEFAULT_FOOTER_SETTINGS)
    const settings = parseFooterSettings(JSON.parse(record.value))
    return NextResponse.json(settings)
  } catch (error) {
    console.error('Stored footer settings are invalid.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Footer settings database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    if (error instanceof SyntaxError || error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Saved footer settings are invalid. Please review them in admin.' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Could not load footer settings. Check the server logs.' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentAdminDatabaseUser()
  if (!user) return NextResponse.json({ error: 'Admin sign-in required.' }, { status: 401 })
  if (!user.active || user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 })
  }

  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) {
        return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
      }
    } catch {
      return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
    }
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = footerSettingsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid footer settings.' }, { status: 400 })
  }

  try {
    const value = JSON.stringify(parsed.data)
    await prisma.siteSetting.upsert({
      where: { key: footerSettingsKey },
      create: { key: footerSettingsKey, value },
      update: { value },
    })
    return NextResponse.json(parsed.data)
  } catch (error) {
    console.error('Could not save footer settings.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Footer settings database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not save footer settings. Check the server logs.' }, { status: 500 })
  }
}
