import { notFound } from 'next/navigation'
import { AdminActivate } from '@/components/admin-auth'

export const dynamic = 'force-dynamic'

export default async function AdminActivatePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  if (process.env.NTHAWI_APP_AREA !== 'admin') notFound()
  const query = await searchParams
  return <AdminActivate token={query.token || ''} />
}
