import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import { MAX_GALLERY_IMAGE_BYTES } from '@/lib/gallery'
import { isValidImageContent, SUPPORTED_IMAGE_TYPES } from '@/lib/image-validation'
import { prisma } from '@/lib/prisma'

export async function GET() {
  try {
    const images = await prisma.galleryImage.findMany({
      select: { id: true, fileName: true, caption: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
    return NextResponse.json({
      images: images.map((image) => ({
        ...image,
        src: `/api/gallery/${encodeURIComponent(image.id)}`,
      })),
    })
  } catch (error) {
    console.error('Could not load gallery images.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Gallery database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not load gallery images.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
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
    return NextResponse.json({ error: 'Invalid gallery image form.' }, { status: 400 })
  }
  const entry = formData.get('image')
  if (entry === null || typeof entry === 'string' || !SUPPORTED_IMAGE_TYPES.has(entry.type)) {
    return NextResponse.json({ error: 'Upload a JPEG, PNG, WebP, or GIF image.' }, { status: 400 })
  }
  if (entry.size > MAX_GALLERY_IMAGE_BYTES) {
    return NextResponse.json({ error: 'Each gallery image must be 10 MB or smaller.' }, { status: 413 })
  }
  const captionEntry = formData.get('caption')
  const caption = typeof captionEntry === 'string' ? captionEntry.trim().slice(0, 2000) : ''

  try {
    const bytes = new Uint8Array(await entry.arrayBuffer())
    if (!isValidImageContent(entry.type, bytes)) {
      return NextResponse.json({ error: 'The uploaded file is not a valid image.' }, { status: 400 })
    }
    const image = await prisma.galleryImage.create({
      data: {
        fileName: entry.name.slice(0, 255),
        mimeType: entry.type,
        imageData: bytes,
        caption: caption || null,
      },
      select: { id: true, fileName: true, caption: true },
    })
    return NextResponse.json({
      ...image,
      src: `/api/gallery/${encodeURIComponent(image.id)}`,
    }, { status: 201 })
  } catch (error) {
    console.error('Could not save gallery image.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Gallery database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not save gallery image.' }, { status: 500 })
  }
}
