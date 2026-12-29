import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const maxPdfBytes = 10 * 1024 * 1024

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

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { id } = await context.params
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Choose a PDF file to upload.' }, { status: 400 })
  }

  const file = formData.get('pdf')
  if (!file || typeof file === 'string') {
    return NextResponse.json({ error: 'Choose a PDF file to upload.' }, { status: 400 })
  }
  if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) {
    return NextResponse.json({ error: 'Upload a PDF file.' }, { status: 400 })
  }
  if (file.size === 0 || file.size > maxPdfBytes) {
    return NextResponse.json({ error: 'The PDF must be 10 MB or smaller.' }, { status: 413 })
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') {
    return NextResponse.json({ error: 'The uploaded file is not a valid PDF.' }, { status: 400 })
  }

  const resourcePdfName = file.name.replace(/[\\/\r\n"]/g, '_').trim().slice(0, 255)
  try {
    const result = await prisma.courseModule.updateMany({
      where: { id },
      data: { resourcePdfData: bytes, resourcePdfName },
    })
    if (!result.count) return NextResponse.json({ error: 'Module not found.' }, { status: 404 })
    return NextResponse.json({ resourcePdfName })
  } catch (error) {
    console.error('Could not save module PDF.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2022') {
      return NextResponse.json({ error: 'Module PDF database migration is not applied yet.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not save the module PDF.' }, { status: 500 })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { id } = await context.params
  try {
    const result = await prisma.courseModule.updateMany({
      where: { id },
      data: { resourcePdfData: null, resourcePdfName: null },
    })
    if (!result.count) return NextResponse.json({ error: 'Module not found.' }, { status: 404 })
    return NextResponse.json({ removed: true })
  } catch (error) {
    console.error('Could not remove module PDF.', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2022') {
      return NextResponse.json({ error: 'Module PDF database migration is not applied yet.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Could not remove the module PDF.' }, { status: 500 })
  }
}
