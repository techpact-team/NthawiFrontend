import { notFound } from 'next/navigation'
import { Account } from '@/components/account'

export default async function AdminSignIn({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const query = await searchParams
  if (process.env.NTHAWI_APP_AREA !== 'admin') notFound()
  return <Account mode="sign-in" token="" admin localSignOut={query['local-sign-out'] === '1'} />
}
