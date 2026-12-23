import { notFound } from 'next/navigation'
import { Platform } from '@/components/platform'
import { platformNav } from '@/lib/navigation'
export default async function Page({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params
  if (!platformNav.some(([, path]) => path === page)) notFound()
  return <Platform page={page} />
}
