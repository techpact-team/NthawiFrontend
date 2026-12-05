import { notFound } from 'next/navigation'
import { EmployeeApp } from '@/components/employee'
export default async function Page({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params
  if (!['home', 'clock', 'history', 'schedule', 'profile', 'device-setup'].includes(page)) notFound()
  return <EmployeeApp page={page} />
}
