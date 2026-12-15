import { expect, test } from '@playwright/test'
import { newOwner } from './live-helpers'

// Real authenticated application shell; controlled Copilot responses deliberately
// avoid using paid or free provider credits in CI. Backend mutation tests run separately.
test('Copilot previews actions, confirms or cancels explicitly, and keeps retrieved data out of follow-up context',async({browser,request})=>{
  test.setTimeout(180_000)
  const {context,page,slug}=await newOwner(browser,request,'copilot-'+Date.now())
  try {
    await page.setViewportSize({width:390,height:844})
    await page.goto('about:blank')
    await page.route('**/api/v1/copilot/status',route=>route.fulfill({json:{enabled:true}}))
    let messages=0,confirmed=0,cancelled=0
    await page.route('**/api/v1/copilot/message',async route=>{
      const body=route.request().postDataJSON()
      expect(body.organisation).toBe(slug)
      expect(body.context??'').not.toContain('PRIVATE_TEST_LOOKUP')
      messages++
      if(messages===1)return route.fulfill({json:{text:'PRIVATE_TEST_LOOKUP'}})
      return route.fulfill({json:{text:'Review the proposal.',preview:['Register Synthetic Pilot Worker (pilot@nthawi.test); queue invitation email.'],confirmationToken:'test-confirmation-'+messages}})
    })
    await page.route('**/api/v1/copilot/confirm',async route=>{
      confirmed++
      expect(route.request().postDataJSON()).toEqual({confirmationToken:'test-confirmation-3'})
      await route.fulfill({json:{text:'Registered employee. Invitation email queued.'}})
    })
    await page.route('**/api/v1/copilot/cancel',async route=>{
      cancelled++
      expect(route.request().postDataJSON()).toEqual({confirmationToken:'test-confirmation-2'})
      await route.fulfill({json:{text:'Cancelled. No proposed changes were made.'}})
    })
    await page.goto('/workspace/'+slug+'/dashboard')
    await page.getByRole('button',{name:'Open Nthawi Copilot'}).click()
    const dialog=page.getByRole('dialog')
    const input=dialog.getByRole('textbox',{name:'Ask Nthawi Copilot'})
    async function send(text:string){
      await input.fill(text)
      await dialog.getByRole('button',{name:'Send message'}).click()
    }
    await send('Find employee')
    await expect(dialog.getByText('PRIVATE_TEST_LOOKUP')).toBeVisible()
    await send('Add synthetic worker')
    await expect(dialog.getByText('Register Synthetic Pilot Worker',{exact:false})).toBeVisible()
    expect(confirmed).toBe(0)
    await expect(input).toBeDisabled()
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
    await expect(dialog.getByText('Cancelled. No proposed changes were made.')).toBeVisible()
    expect(cancelled).toBe(1)
    await send('Prepare employee again')
    await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
    await expect(dialog.getByText('Registered employee. Invitation email queued.')).toBeVisible()
    expect(confirmed).toBe(1)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await context.setOffline(true)
    await expect(dialog.getByText('Copilot requires an internet connection.',{exact:false})).toBeVisible()
    await expect(input).toBeDisabled()
  } finally {
    await context.setOffline(false)
    await context.close()
  }
})
