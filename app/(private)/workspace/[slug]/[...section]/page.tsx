import { notFound } from 'next/navigation'
import { Workforce } from '@/components/workforce'
import { AttendanceView } from '@/components/attendance-data'
import { Corrections } from '@/components/corrections'
import {
  Help,
  Notifications,
  Onboarding,
  SettingsView,
  SubscriptionView,
} from '@/components/workspace-admin'
export default async function Page({ params }: { params: Promise<{ section: string[] }> }) {
  const { section } = await params,
    page = section.join('/')
  if (
    ['employees', 'workplaces', 'schedules'].includes(section[0]) &&
    (section.length === 1 || (section.length === 2 && section[0] !== 'schedules'))
  )
    return <Workforce page={section[0]} id={section[1]} />
  if (
    [
      'dashboard',
      'attendance/live',
      'attendance/records',
      'attendance/timesheets',
      'reports',
    ].includes(page)
  )
    return <AttendanceView page={page} />
  switch (page) {
    case 'attendance/corrections':
      return <Corrections />
    case 'notifications':
      return <Notifications />
    case 'settings':
      return <SettingsView />
    case 'onboarding':
      return <Onboarding />
    case 'subscription':
      return <SubscriptionView />
    case 'help':
      return <Help />
    default:
      notFound()
  }
}
