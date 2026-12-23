import { headers } from 'next/headers'
import Document from '@/app/document'
import { AnalyticsChoices } from '@/components/analytics-choices'
import { PublicOffline } from '@/components/public-offline'

export { metadata, viewport } from '@/app/document'

// Crossing into the application must replace the entire document. Removing a
// script element during client navigation would leave the recorder running.
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <Document>
      <PublicOffline />
      {children}
      <AnalyticsChoices nonce={nonce} conversions={Boolean(process.env.NTHAWI_GA4_API_SECRET)} />
    </Document>
  )
}
