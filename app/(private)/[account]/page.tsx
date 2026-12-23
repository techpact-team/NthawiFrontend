import { notFound } from 'next/navigation'
import { Account } from '@/components/account'
import { DATA_SOURCE } from '@/lib/api/client'
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ account: string }>
  searchParams: Promise<{ token?: string; 'local-sign-out'?: string }>
}) {
  const { account } = await params
  if (
    ![
      'sign-in',
      'register',
      'forgot-password',
      'reset-password',
      'activate',
      'invitation',
      'preview',
    ].includes(account) ||
    (account === 'preview' && DATA_SOURCE !== 'sample')
  )
    notFound()
  const query = await searchParams
  return <Account key={account} mode={account} token={query.token || ''} localSignOut={query['local-sign-out'] === '1'} />
}
