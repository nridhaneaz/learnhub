import { AdminLoginServer } from '@/components/learnhub/database-portals'

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>
}) {
  const query = await searchParams
  const callbackUrl = Array.isArray(query.callbackUrl) ? query.callbackUrl[0] : query.callbackUrl

  return <AdminLoginServer callbackUrl={callbackUrl} />
}
