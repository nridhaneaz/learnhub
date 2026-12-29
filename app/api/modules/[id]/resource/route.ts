import { NextResponse } from 'next/server'
import { getCurrentDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentDatabaseUser()
  if (!user?.active) return NextResponse.json({ error: 'Student sign-in required.' }, { status: 401 })
  if (user.role !== 'student') return NextResponse.json({ error: 'Student access required.' }, { status: 403 })

  const { id } = await context.params
  try {
    const module = await prisma.courseModule.findUnique({
      where: { id },
      select: {
        resourcePdfData: true,
        resourcePdfName: true,
        course: { select: { id: true, published: true, price: true } },
      },
    })
    if (!module || !module.course.published) {
      return NextResponse.json({ error: 'Module resource not found.' }, { status: 404 })
    }
    if (!module.resourcePdfData || !module.resourcePdfName) {
      return NextResponse.json({ error: 'Module resource not found.' }, { status: 404 })
    }

    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: module.course.id } },
      select: { id: true },
    })
    if (!enrollment) return NextResponse.json({ error: 'Enroll in this course to access its resources.' }, { status: 403 })

    if (module.course.price > 0) {
      const verifiedPayment = await prisma.payment.findFirst({
        where: { userId: user.id, courseId: module.course.id, status: 'completed' },
        select: { id: true },
      })
      if (!verifiedPayment) return NextResponse.json({ error: 'Course payment has not been verified.' }, { status: 403 })
    }

    const safeName = module.resourcePdfName.replace(/[\r\n"]/g, '_')
    const encodedName = encodeURIComponent(safeName).replace(/[!'()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    )
    return new Response(new Uint8Array(module.resourcePdfData), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="module-resource.pdf"; filename*=UTF-8''${encodedName}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Could not retrieve module PDF.', error)
    return NextResponse.json({ error: 'Could not download the module resource.' }, { status: 500 })
  }
}
