import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import {
  DEFAULT_HOME_HERO_SETTINGS,
  homeHeroSettingsSchema,
  MAX_HOME_HERO_IMAGE_BYTES,
  MAX_HOME_HERO_IMAGES,
  parseHomeHeroSettings,
} from '@/lib/home-hero-settings'
import { isValidImageContent, SUPPORTED_IMAGE_TYPES } from '@/lib/image-validation'
import { prisma } from '@/lib/prisma'

const homeHeroSettingsKey = 'home-hero'
const maxTotalUploadBytes = MAX_HOME_HERO_IMAGE_BYTES * MAX_HOME_HERO_IMAGES

export async function GET() {
  try {
    const record = await prisma.siteSetting.findUnique({ where: { key: homeHeroSettingsKey } })
    if (!record) return NextResponse.json(DEFAULT_HOME_HERO_SETTINGS)
    return NextResponse.json(parseHomeHeroSettings(JSON.parse(record.value)))
  } catch (error) {
    console.error('Could not load homepage hero settings.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Homepage settings database table is missing.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not load homepage banner settings.' }, { status: 500 })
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

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid banner settings form.' }, { status: 400 })
  }

  let imageOrder: unknown
  try {
    imageOrder = JSON.parse(String(formData.get('imageOrder') ?? ''))
  } catch {
    return NextResponse.json({ error: 'Invalid image order.' }, { status: 400 })
  }
  if (!Array.isArray(imageOrder) || imageOrder.some((id) => typeof id !== 'string')) {
    return NextResponse.json({ error: 'Invalid image order.' }, { status: 400 })
  }
  if (imageOrder.length < 1 || imageOrder.length > MAX_HOME_HERO_IMAGES || new Set(imageOrder).size !== imageOrder.length) {
    return NextResponse.json({ error: `Choose between 1 and ${MAX_HOME_HERO_IMAGES} unique banner images.` }, { status: 400 })
  }

  const uploads = new Map<string, File>()
  let totalUploadBytes = 0
  for (const id of imageOrder) {
    const entry = formData.get(`upload-${id}`)
    if (entry === null) continue
    if (typeof entry === 'string' || !SUPPORTED_IMAGE_TYPES.has(entry.type)) {
      return NextResponse.json({ error: 'Upload JPEG, PNG, WebP, or GIF images only.' }, { status: 400 })
    }
    if (entry.size > MAX_HOME_HERO_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Each banner image must be 2 MB or smaller.' }, { status: 413 })
    }
    totalUploadBytes += entry.size
    uploads.set(id, entry)
  }
  if (totalUploadBytes > maxTotalUploadBytes) {
    return NextResponse.json({ error: 'The total banner image upload is too large.' }, { status: 413 })
  }

  try {
    const record = await prisma.siteSetting.findUnique({ where: { key: homeHeroSettingsKey } })
    const current = record ? parseHomeHeroSettings(JSON.parse(record.value)) : DEFAULT_HOME_HERO_SETTINGS
    const currentImages = new Map(current.images.map((image) => [image.id, image]))
    const images = []

    for (const id of imageOrder) {
      const savedImage = currentImages.get(id)
      const submittedFit = formData.get(`fit-${id}`)
      const fit = submittedFit === null ? savedImage?.fit ?? 'contain' : submittedFit
      if (fit !== 'cover' && fit !== 'contain') {
        return NextResponse.json({ error: 'Choose a valid fit option for every banner image.' }, { status: 400 })
      }
      const upload = uploads.get(id)
      if (upload) {
        const bytes = new Uint8Array(await upload.arrayBuffer())
        if (!isValidImageContent(upload.type, bytes)) {
          return NextResponse.json({ error: 'One of the uploaded files is not a valid image.' }, { status: 400 })
        }
        images.push({ id, src: `data:${upload.type};base64,${Buffer.from(bytes).toString('base64')}`, fit })
      } else {
        if (!savedImage) return NextResponse.json({ error: 'A selected banner image is no longer available. Reload and try again.' }, { status: 400 })
        images.push({ ...savedImage, fit })
      }
    }

    const parsed = homeHeroSettingsSchema.safeParse({
      eyebrow: formData.get('eyebrow'),
      heading: formData.get('heading'),
      highlight: formData.get('highlight'),
      description: formData.get('description'),
      primaryAction: formData.get('primaryAction'),
      secondaryAction: formData.get('secondaryAction'),
      images,
    })
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid homepage banner settings.' }, { status: 400 })
    }

    const value = JSON.stringify(parsed.data)
    await prisma.siteSetting.upsert({
      where: { key: homeHeroSettingsKey },
      create: { key: homeHeroSettingsKey, value },
      update: { value },
    })
    return NextResponse.json(parsed.data)
  } catch (error) {
    console.error('Could not save homepage hero settings.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Homepage settings database table is missing.' }, { status: 503 })
    }
    if (error instanceof SyntaxError || error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Saved homepage banner settings are invalid.' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Could not save homepage banner settings.' }, { status: 500 })
  }
}
