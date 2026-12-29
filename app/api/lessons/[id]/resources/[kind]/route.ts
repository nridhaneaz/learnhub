import { NextResponse } from 'next/server'
import { checkLessonAccess } from '@/lib/lesson-access'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

type ResourceKind = 'notes' | 'worksheet'

function isResourceKind(kind: string): kind is ResourceKind {
  return kind === 'notes' || kind === 'worksheet'
}

function encodeFileName(fileName: string) {
  return encodeURIComponent(fileName).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  )
}

export async function GET(_request: Request, context: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await context.params
  if (!isResourceKind(kind)) return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })

  const access = await checkLessonAccess(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })

  try {
    let bytes: Uint8Array | null | undefined
    let fileName: string | null | undefined
    if (kind === 'notes') {
      const resource = await prisma.lesson.findUnique({ where: { id }, select: { notesPdfData: true, notesPdfName: true } })
      bytes = resource?.notesPdfData
      fileName = resource?.notesPdfName
    } else {
      const resource = await prisma.lesson.findUnique({ where: { id }, select: { worksheetPdfData: true, worksheetPdfName: true } })
      bytes = resource?.worksheetPdfData
      fileName = resource?.worksheetPdfName
    }
    if (!bytes || !fileName) return NextResponse.json({ error: 'Resource not found.' }, { status: 404 })

    return new NextResponse(bytes, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeFileName(fileName)}`,
        'Content-Type': 'application/pdf',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error(`Could not download lesson ${kind} PDF.`, error)
    return NextResponse.json({ error: 'Could not download the lesson resource.' }, { status: 500 })
  }
}
