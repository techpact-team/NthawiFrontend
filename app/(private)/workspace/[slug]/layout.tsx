import { Shell } from '@/components/shell'
export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>
  children: React.ReactNode
}) {
  return (
    <Shell area="workspace" slug={(await params).slug}>
      {children}
    </Shell>
  )
}
