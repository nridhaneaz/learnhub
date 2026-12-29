import { AdminCourseServer } from '@/components/learnhub/database-portals'

export default async function AdminCoursePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <AdminCourseServer id={id} />
}
