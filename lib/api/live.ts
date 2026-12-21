import type { NthawiApi } from './contract'
import { ApiError } from './errors'
import { authService } from './services/auth'
import { organisationsService } from './services/organisations'
import { workforceService } from './services/workforce'
import { attendanceService } from './services/attendance'
import { correctionsService } from './services/corrections'
import { reportsService } from './services/reports'
import { operationsService } from './services/operations'
import { platformService } from './services/platform'

function notYetIntegrated(moduleName: string) {
  return async (): Promise<never> => {
    throw new ApiError('not_available', `${moduleName} has not been connected to the Contract v1 API yet.`)
  }
}

export function createLiveApi(): NthawiApi {
  return {
    /* Session and account (Phase 22.2) */
    getSession: authService.getSession,
    signIn: authService.signIn,
    signOut: authService.signOut,
    registerOrganisation: authService.register,
    requestPasswordReset: authService.forgotPassword,
    resetPassword: authService.resetPassword,
    activateAccount: authService.verifyEmail,
    getInvitation: authService.previewInvitation,
    acceptInvitation: authService.acceptInvitation,
    updateProfile: authService.updateProfile,
    deactivateAccount: authService.deactivateAccount,

    /* Organisations, onboarding and plans (Phase 22.3) */
    listPlans: organisationsService.listPlans,
    listOrganisations: organisationsService.listOrganisations,
    createOrganisation: organisationsService.createOrganisation,
    getOrganisation: organisationsService.getOrganisation,
    getOnboarding: organisationsService.getOnboarding,
    updateOrganisation: organisationsService.updateOrganisation,
    setOnboardingStep: organisationsService.setOnboardingStep,
    listAuditLogs: organisationsService.listAuditLogs,

    /* Workforce and schedules (Phase 22.4) */
    listEmployees: workforceService.listEmployees,
    getEmployee: workforceService.getEmployee,
    createEmployee: workforceService.createEmployee,
    updateEmployee: workforceService.updateEmployee,
    setEmployeeActive: workforceService.setEmployeeActive,
    removeEmployee: workforceService.removeEmployee,
    getEmployeeInvitationStatus: workforceService.getEmployeeInvitationStatus,
    resendInvitation: workforceService.resendInvitation,
    createEmployeeActivationLink: workforceService.createEmployeeActivationLink,

    listWorkplaces: workforceService.listWorkplaces,
    getWorkplace: workforceService.getWorkplace,
    createWorkplace: workforceService.createWorkplace,
    updateWorkplace: workforceService.updateWorkplace,
    deleteWorkplace: workforceService.deleteWorkplace,
    revealWorkplacePin: workforceService.revealWorkplacePin,
    regenerateWorkplaceCredential: workforceService.regenerateWorkplaceCredential,

    listSchedules: workforceService.listSchedules,
    createSchedule: workforceService.createSchedule,
    updateSchedule: workforceService.updateSchedule,
    deleteSchedule: workforceService.deleteSchedule,

    listAttendance: attendanceService.listAttendance,
    listLiveAttendance: attendanceService.listLiveAttendance,
    listAttendanceRecords: attendanceService.listAttendanceRecords,
    listTimesheets: attendanceService.listTimesheets,
    listAttendanceAttempts: attendanceService.listAttendanceAttempts,
    getDashboardSummary: reportsService.getDashboardSummary,
    getDashboardAnalytics: reportsService.getDashboardAnalytics,
    getReportTrends: reportsService.getReportTrends,
    downloadReportCsv: reportsService.downloadReportCsv,
    createStoredExport: reportsService.createStoredExport,
    getStoredExportUrl: reportsService.getStoredExportUrl,

    listCorrections: correctionsService.listCorrections,
    reviewCorrection: correctionsService.reviewCorrection,

    listNotifications: operationsService.listNotifications,
    markNotificationsRead: operationsService.markNotificationsRead,

    getSubscription: operationsService.getSubscription,
    listPayments: operationsService.listPayments,
    submitPayment: operationsService.submitPayment,

    getMyWorkContext: attendanceService.getMyWorkContext,
    listMyAttendance: attendanceService.listMyAttendance,
    submitAttendance: attendanceService.submitAttendance,
    getAttendanceReceiptByRequest: attendanceService.getAttendanceReceiptByRequest,
    listMyCorrections: correctionsService.listMyCorrections,
    createCorrection: correctionsService.createCorrection,

    listTenants: platformService.listTenants,
    updateTenant: platformService.updateTenant,
    listAllPayments: platformService.listAllPayments,
    reviewPayment: platformService.reviewPayment,
    listSupportTickets: notYetIntegrated('Support desk'),
    updateSupportTicket: notYetIntegrated('Support desk'),
    listSupportAccess: notYetIntegrated('Support desk'),
    requestSupportAccess: notYetIntegrated('Support desk'),
    getPlatformHealth: platformService.getPlatformHealth,
    requestPlatformPasswordReset: authService.requestPlatformPasswordReset,
    resetPlatformPassword: authService.resetPlatformPassword,
    previewPlatformInvitation: authService.previewPlatformInvitation,
    enrolPlatformInvitation: authService.enrolPlatformInvitation,
    activatePlatformInvitation: authService.activatePlatformInvitation,
    listPlatformAdmins: platformService.listAdmins,
    updatePlatformAdminStatus: platformService.updateAdminStatus,
    revokePlatformAdminSessions: platformService.revokeAdminSessions,
    listPlatformAdminInvitations: platformService.listAdminInvitations,
    invitePlatformAdmin: platformService.inviteAdmin,
    resendPlatformAdminInvitation: platformService.resendAdminInvitation,
    revokePlatformAdminInvitation: platformService.revokeAdminInvitation,
    listPlatformAuditLogs: platformService.listAuditLogs,
    getPlatformMailStatus: platformService.getMailStatus,
  }
}
