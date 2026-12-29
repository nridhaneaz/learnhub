import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  try {
    const image = await prisma.galleryImage.findUnique({
      where: { id },
      select: { imageData: true, mimeType: true },
    })
    if (!image) return NextResponse.json({ error: 'Gallery image not found.' }, { status: 404 })
    return new NextResponse(new Uint8Array(image.imageData), {
      headers: {
        'Content-Type': image.mimeType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Could not load gallery image.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Gallery database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not load gallery image.' }, { status: 500 })
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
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
    return NextResponse.json({ error: 'Invalid gallery update.' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || !('caption' in body) || typeof body.caption !== 'string') {
    return NextResponse.json({ error: 'Caption must be text.' }, { status: 400 })
  }
  const caption = body.caption.trim().slice(0, 2000)
  const { id } = await context.params
  try {
    const image = await prisma.galleryImage.update({
      where: { id },
      data: { caption: caption || null },
      select: { id: true, fileName: true, caption: true },
    })
    return NextResponse.json({
      ...image,
      src: `/api/gallery/${encodeURIComponent(image.id)}`,
    })
  } catch (error) {
    console.error('Could not update gallery image caption.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Gallery image not found.' }, { status: 404 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Gallery database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not update gallery image caption.' }, { status: 500 })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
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

  const { id } = await context.params
  try {
    await prisma.galleryImage.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Could not delete gallery image.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Gallery image not found.' }, { status: 404 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Gallery database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not delete gallery image.' }, { status: 500 })
  }
}
