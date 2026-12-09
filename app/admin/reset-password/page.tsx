import { notFound } from 'next/navigation'
import { AdminResetPassword } from '@/components/admin-auth'

export const dynamic = 'force-dynamic'

export default async function AdminResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  if (process.env.NTHAWI_APP_AREA !== 'admin') notFound()
  const query = await searchParams
  return <AdminResetPassword token={query.token || ''} />
}
