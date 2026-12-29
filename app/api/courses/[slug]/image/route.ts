import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import { MAX_IMAGE_UPLOAD_BYTES, isValidImageContent, SUPPORTED_IMAGE_TYPES } from '@/lib/image-validation'
import { prisma } from '@/lib/prisma'

const validCourseId = /^[A-Za-z0-9_-]{1,64}$/

async function adminDeniedResponse(request: Request) {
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

  return null
}

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug: id } = await context.params
  if (!validCourseId.test(id)) return NextResponse.json({ error: 'Course image not found.' }, { status: 404 })

  try {
    const image = await prisma.courseImage.findUnique({
      where: { courseId: id },
      select: {
        mimeType: true,
        imageData: true,
        course: { select: { published: true } },
      },
    })
    if (!image) return NextResponse.json({ error: 'Course image not found.' }, { status: 404 })

    if (!image.course.published && !(await getCurrentAdminDatabaseUser())) {
      return NextResponse.json({ error: 'Course image not found.' }, { status: 404 })
    }

    return new NextResponse(new Uint8Array(image.imageData), {
      headers: {
        'Content-Type': image.mimeType,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Could not load course image.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Course image database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not load course image.' }, { status: 500 })
  }
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { slug: id } = await context.params
  if (!validCourseId.test(id)) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid course image form.' }, { status: 400 })
  }

  const entry = formData.get('image')
  if (entry === null || typeof entry === 'string' || !SUPPORTED_IMAGE_TYPES.has(entry.type)) {
    return NextResponse.json({ error: 'Upload a JPEG, PNG, WebP, or GIF image.' }, { status: 400 })
  }
  if (entry.size > MAX_IMAGE_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Course images must be 10 MB or smaller.' }, { status: 413 })
  }

  try {
    const course = await prisma.course.findUnique({ where: { id }, select: { id: true } })
    if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })

    const bytes = new Uint8Array(await entry.arrayBuffer())
    if (!isValidImageContent(entry.type, bytes)) {
      return NextResponse.json({ error: 'The uploaded file is not a valid image.' }, { status: 400 })
    }

    const image = `/api/courses/${encodeURIComponent(id)}/image`
    await prisma.$transaction(async (transaction) => {
      await transaction.courseImage.upsert({
        where: { courseId: id },
        create: { courseId: id, mimeType: entry.type, imageData: bytes },
        update: { mimeType: entry.type, imageData: bytes },
      })
      await transaction.course.update({ where: { id }, data: { image } })
    })

    return NextResponse.json({ image })
  } catch (error) {
    console.error('Could not save course image.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') {
      return NextResponse.json({ error: 'Course image database table is missing. Apply the pending Prisma migration.' }, { status: 503 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
    }
    return NextResponse.json({ error: 'Could not save the course image.' }, { status: 500 })
  }
}
