import { expect, test } from '@playwright/test'
import { ApiHttpError, httpErrorCopy } from '../lib/api/errors'
import {
  EXPIRED_INVITATION_MESSAGE,
  INVALID_INVITATION_MESSAGE,
  invitationFailureMessage,
} from '../lib/invitations'

test('invitation copy distinguishes expiry from an invalid or replaced link', () => {
  expect(invitationFailureMessage(new Error('Invitation expired'))).toBe(EXPIRED_INVITATION_MESSAGE)
  expect(invitationFailureMessage(new Error('Bad Request'))).toBe(INVALID_INVITATION_MESSAGE)
  expect(invitationFailureMessage(new ApiHttpError('INVITATION_EXPIRED', 410, 'Expired'))).toBe(
    httpErrorCopy.INVITATION_EXPIRED.description,
  )
  expect(invitationFailureMessage(new ApiHttpError('INVITATION_INVALID', 400, 'Invalid'))).toBe(
    httpErrorCopy.INVITATION_INVALID.description,
  )
  expect(invitationFailureMessage(new ApiHttpError('INVITATION_REVOKED', 410, 'Revoked'))).toBe(
    httpErrorCopy.INVITATION_REVOKED.description,
  )
  expect(invitationFailureMessage(new ApiHttpError('INVITATION_ALREADY_USED', 409, 'Used'))).toBe(
    httpErrorCopy.INVITATION_ALREADY_USED.description,
  )
})

test('employer directory reports invitation and activation status without claiming delivery', async ({ page }) => {
  await page.context().addCookies([{
    name: 'nthawi_sample_persona', value: 'owner', url: test.info().project.use.baseURL!,
  }])
  await page.goto('/workspace/chitsime-hardware/employees/emp_12')
  await expect(page.getByText('Invitation pending', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/An invitation was generated and the email queued/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resend invitation' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share activation link' })).toBeVisible()
  // Both the fallback and the loaded invitation status must distinguish
  // queued/provider-accepted mail from confirmed inbox delivery.
  await expect(page.getByText(/does not (?:confirm inbox delivery|provide confirmed delivery)/)).toBeVisible()

  await page.goto('/workspace/chitsime-hardware/employees/emp_02')
  await expect(page.getByText('Account activated', { exact: true }).first()).toBeVisible()
})

test('resend issues a new invitation and reports generation rather than delivery', async ({ page }) => {
  await page.context().addCookies([{
    name: 'nthawi_sample_persona', value: 'owner', url: test.info().project.use.baseURL!,
  }])
  await page.goto('/workspace/chitsime-hardware/employees/emp_12')

  await page.getByRole('button', { name: 'Resend invitation' }).click()
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Resend invitation' })
  await expect(page.getByText(/Email delivery is not confirmed by this action/)).toBeVisible()
  await confirm.click()
  await expect(page.getByText(/Invitation generated and queued for email delivery/)).toBeVisible()
})

test('shareable activation link copy failure is visible to the employer', async ({ page }) => {
  await page.context().addCookies([{
    name: 'nthawi_sample_persona', value: 'owner', url: test.info().project.use.baseURL!,
  }])
  await page.goto('/workspace/chitsime-hardware/employees/emp_12')
  await page.getByRole('button', { name: 'Share activation link' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Generate activation link' }).click()

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('blocked')) },
    })
  })
  const linkInput = page.getByRole('dialog').getByLabel('Activation link')
  await expect(linkInput).toHaveValue(/\/invitation\?token=/)
  await page.getByRole('dialog').getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('dialog').getByRole('alert'))
    .toContainText('Select the link and copy it manually.')
})
