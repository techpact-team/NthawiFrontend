import Document from '@/app/document'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Connectivity } from '@/components/connectivity'
import { SessionProvider } from '@/lib/api/session'

export { metadata, viewport } from '@/app/document'

export default function ApplicationLayout({ children }: { children: React.ReactNode }) {
  return (
    <Document>
      <TooltipProvider>
        <SessionProvider>
          <Connectivity />
          {children}
        </SessionProvider>
      </TooltipProvider>
      <Toaster theme="light" position="top-center" />
    </Document>
  )
}
