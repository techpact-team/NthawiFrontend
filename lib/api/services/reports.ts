import type { components } from '@/docs/contracts/v1/api-types'
import { getApiClient } from '@/lib/api/client'
import type { AttendanceFilterRange } from '@/lib/api/contract'
import type { DashboardAnalytics, DashboardSummary, DashboardTrendRow, ID } from '@/lib/domain/types'

type DashboardSummaryResponse = components['schemas']['DashboardSummaryResponse']
type DashboardTrendResponse = components['schemas']['DashboardTrendResponse']

function buildQuery(range: AttendanceFilterRange) {
  return {
    from: range.from,
    to: range.to,
    ...(range.workplaceId ? { workplaceId: range.workplaceId } : {}),
    ...(range.employeeId ? { employeeId: range.employeeId } : {}),
  }
}

export function mapSummary(summary: DashboardSummaryResponse): DashboardSummary {
  return {
    expected: summary.expected,
    checkedIn: summary.checkedIn,
    onTime: summary.onTime,
    late: summary.late,
    absent: summary.absent,
    overdue: summary.overdue,
    notYet: summary.notYet,
    working: summary.working,
    incomplete: summary.incomplete,
    checkedOut: summary.checkedOut,
    grossDurationSeconds: summary.grossDurationSeconds,
    attendancePercent: summary.attendancePercent,
    punctualityPercent: summary.punctualityPercent,
  }
}

export function mapTrendRow(row: DashboardTrendResponse): DashboardTrendRow {
  return {
    ...mapSummary(row),
    date: row.date,
    workplaceId: row.workplaceId,
  }
}

export const reportsService = {
  async getDashboardSummary(
    org: string,
    range: AttendanceFilterRange,
  ): Promise<DashboardSummary> {
    const summary = await getApiClient().request(
      '/organisations/{org}/dashboard/summary',
      'get',
      {
        pathParams: { org },
        query: buildQuery(range),
      },
    )
    return mapSummary(summary)
  },

  async getDashboardAnalytics(
    org: string,
    range: AttendanceFilterRange,
  ): Promise<DashboardAnalytics> {
    return getApiClient().request('/organisations/{org}/dashboard/analytics', 'get', {
      pathParams: { org },
      query: buildQuery(range),
    })
  },

  async getReportTrends(
    org: string,
    kind: 'attendance' | 'punctuality' | 'working-hours',
    range: AttendanceFilterRange,
  ): Promise<DashboardTrendRow[]> {
    const path =
      kind === 'punctuality'
        ? '/organisations/{org}/reports/punctuality'
        : kind === 'working-hours'
          ? '/organisations/{org}/reports/working-hours'
          : '/organisations/{org}/reports/attendance'

    const rows = await getApiClient().request(path, 'get', {
      pathParams: { org },
      query: buildQuery(range),
    })
    return rows.map(mapTrendRow)
  },

  async downloadReportCsv(org: string, range: AttendanceFilterRange): Promise<Blob> {
    return getApiClient().request('/organisations/{org}/reports/export', 'get', {
      pathParams: { org },
      query: buildQuery(range),
    })
  },

  async createStoredExport(org: string, range: AttendanceFilterRange): Promise<{ id: ID }> {
    return getApiClient().request('/organisations/{org}/exports', 'post', {
      pathParams: { org },
      query: buildQuery(range),
    })
  },

  async getStoredExportUrl(org: string, id: ID): Promise<{ url: string }> {
    return getApiClient().request('/organisations/{org}/exports/{id}', 'get', {
      pathParams: { org, id },
    })
  },
}
