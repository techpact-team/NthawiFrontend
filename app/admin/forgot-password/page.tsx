import { notFound } from 'next/navigation'
import { AdminForgotPassword } from '@/components/admin-auth'

export default async function AdminForgotPasswordPage() {
  if (process.env.NTHAWI_APP_AREA !== 'admin') notFound()
  return <AdminForgotPassword />
}
