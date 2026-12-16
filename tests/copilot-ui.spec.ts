import { expect, test, type Locator } from '@playwright/test'
import { newOwner } from './live-helpers'
import { CLIENT_REVISION } from '../lib/api/revision'

// Check actual clickable geometry, not just Playwright's CSS visibility. Include
// the computed values in a failure so a layout regression is diagnosable.
async function assertPanelFits(panel:Locator,width:number,height:number) {
  const mobile=width<=640
  const expectedWidth=mobile?width:Math.min(480,width-36)
  const expectedHeight=mobile?height:Math.min(740,height-36)
  await expect.poll(async()=>{
    const box=await panel.boundingBox()
    if(!box)return null
    return {width:Math.round(box.width),height:Math.round(box.height),
      left:Math.round(box.x),top:Math.round(box.y),
      right:Math.round(box.x+box.width),bottom:Math.round(box.y+box.height)}
  }).toEqual({width:expectedWidth,height:expectedHeight,
    left:mobile?0:width-18-expectedWidth,top:mobile?0:height-18-expectedHeight,
    right:mobile?width:width-18,bottom:mobile?height:height-18})
  await expect(panel).toHaveCSS('position','fixed')
  await expect(panel).toHaveCSS('transition-duration','0s')
  await expect(panel.getByRole('button',{name:'Close',exact:true})).toBeInViewport({ratio:1})
}

// Real authenticated application shell; controlled Copilot responses deliberately
// avoid using paid or free provider credits in CI. Backend mutation tests run separately.
test('Copilot previews actions, confirms or cancels explicitly, and keeps retrieved data out of follow-up context',async({browser,request})=>{
  test.setTimeout(180_000)
  const {context,page,slug}=await newOwner(browser,request,'copilot-'+Date.now())
  try {
    await page.setViewportSize({width:390,height:844})
    await page.goto('about:blank')
    let availabilityChecks=0
    await page.route('**/api/v1/copilot/status',route=>{
      availabilityChecks++
      return availabilityChecks===1
        ? route.fulfill({status:503,json:{success:false,error:{code:'UNAVAILABLE',message:'Unavailable'},message:'Unavailable'}})
        : route.fulfill({json:{enabled:true}})
    })
    let messages=0,confirmed=0,cancelled=0
    await page.route('**/api/v1/copilot/message',async route=>{
      const body=route.request().postDataJSON()
      expect(body.organisation).toBe(slug)
      expect(body.context??'').not.toContain('PRIVATE_TEST_LOOKUP')
      if(body.message==='Check rate limit')return route.fulfill({status:429,json:{success:false,error:{code:'RATE_LIMITED',message:'Copilot is busy within the shared minute allowance. Try again in about a minute.'},message:'Copilot is busy within the shared minute allowance. Try again in about a minute.'}})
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
    const launcher=page.getByRole('button',{name:'Ask Nthawi Copilot',exact:true})
    await expect(launcher).toBeVisible()
    await expect(launcher).toHaveCSS('position','fixed')
    await expect(launcher).toHaveText('Ask Nthawi Copilot')
    expect(await launcher.evaluate(el=>!!el.closest('header'))).toBe(false)
    const bounds=await launcher.boundingBox()
    expect(bounds).not.toBeNull()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(390)
    expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(844)
    expect(844-(bounds!.y+bounds!.height)).toBeLessThan(60)
    await launcher.click()
    const dialog=page.getByRole('dialog')
    await expect(dialog.getByText('Could not check Copilot availability.')).toBeVisible()
    await expect(dialog.getByRole('textbox',{name:'Ask Nthawi Copilot'})).toHaveCount(0)
    await dialog.getByRole('button',{name:'Check again'}).click()
    const input=dialog.getByRole('textbox',{name:'Ask Nthawi Copilot'})
    await expect(dialog.getByRole('heading',{name:'How can I help you today?'})).toBeVisible()
    await expect(dialog.getByText('Use fictional employee information only.',{exact:false})).toBeVisible()
    await assertPanelFits(dialog,390,844)
    const suggestion=dialog.getByRole('button',{name:'Add employees',exact:false})
    await suggestion.scrollIntoViewIfNeeded()
    await expect(suggestion).toBeInViewport({ratio:0.5})
    await suggestion.click()
    await expect(input).toHaveValue('Add and invite employees')
    expect(messages).toBe(0)
    await dialog.getByRole('button',{name:'New conversation'}).click()
    await expect(input).toHaveValue('')
    await input.fill('Draft')
    await input.press('Shift+Enter')
    await expect(input).toHaveValue('Draft\n')
    expect(messages).toBe(0)
    async function send(text:string){
      await input.fill(text)
      await dialog.getByRole('button',{name:'Send message'}).click()
    }
    await input.fill('Find employee')
    await input.press('Enter')
    await expect(dialog.getByText('PRIVATE_TEST_LOOKUP')).toBeVisible()
    await send('Add synthetic worker')
    await expect(dialog.getByText('Register Synthetic Pilot Worker',{exact:false})).toBeVisible()
    expect(confirmed).toBe(0)
    await expect(input).toBeDisabled()
    await expect(dialog.getByRole('button',{name:'New conversation'})).toBeDisabled()
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
    await expect(dialog.getByText('Cancelled. No proposed changes were made.')).toBeVisible()
    expect(cancelled).toBe(1)
    await send('Prepare employee again')
    await dialog.getByRole('button',{name:'Confirm',exact:true}).click()
    await expect(dialog.getByText('Registered employee. Invitation email queued.')).toBeVisible()
    expect(confirmed).toBe(1)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    // Check both sides of the responsive breakpoint in the same open chat.
    // Poll the browser's applied geometry rather than sampling mid-resize.
    for(const viewport of [{width:1440,height:900},{width:320,height:640},{width:768,height:700},{width:1440,height:900}]) {
      await page.setViewportSize(viewport)
      await assertPanelFits(dialog,viewport.width,viewport.height)
      await expect(input).toBeVisible()
      await expect(dialog.getByRole('button',{name:'Send message'})).toBeInViewport({ratio:1})
    }
    await send('Check rate limit')
    await expect(dialog.getByRole('alert')).toContainText('Copilot is busy within the shared minute allowance. Try again in about a minute.')
    await expect(input).toBeEnabled()
    await context.setOffline(true)
    await expect(dialog.getByText('Copilot requires an internet connection.',{exact:false})).toBeVisible()
    await expect(input).toBeDisabled()
  } finally {
    await context.setOffline(false)
    await context.close()
  }
})

// Do not intercept these requests: the real frontend proxy must reach the
// backend's authentication and disabled-by-default Copilot policy.
test('all Copilot endpoints reach the real backend through the ordinary web proxy',async({browser,request})=>{
  test.setTimeout(180_000)
  const unauthenticated=await request.get('/api/v1/copilot/status')
  expect(unauthenticated.status()).toBe(401)
  const {context,page}=await newOwner(browser,request,'copilot-proxy-'+Date.now())
  try {
    const origin=new URL(page.url()).origin
    const url=(path:string)=>origin+'/api/v1/copilot/'+path
    const status=await context.request.get(url('status'))
    expect(status.status()).toBe(200)
    expect(await status.json()).toEqual({enabled:false})
    const launcher=page.getByRole('button',{name:'Ask Nthawi Copilot',exact:true})
    await expect(launcher).toBeVisible()
    await expect(launcher).toHaveCSS('position','fixed')
    await launcher.click()
    const panel=page.getByRole('dialog')
    await expect(panel.getByText('Copilot is not enabled for your account yet.')).toBeVisible()
    await expect(panel.getByRole('textbox',{name:'Ask Nthawi Copilot'})).toHaveCount(0)
    const viewport=page.viewportSize()!
    await assertPanelFits(panel,viewport.width,viewport.height)
    await panel.getByRole('button',{name:'Close',exact:true}).click()
    await expect(panel).not.toBeVisible()
    const headers={'Origin':origin,'X-Nthawi-Request':'1','X-Nthawi-Client':CLIENT_REVISION}
    for(const [path,data] of [
      ['message',{message:'Hello'}],
      ['confirm',{confirmationToken:'test-token'}],
      ['cancel',{confirmationToken:'test-token'}],
    ] as const){
      const response=await context.request.post(url(path),{headers,data})
      expect(response.status(),path).toBe(503)
    }
    expect((await context.request.get(url('unknown'))).status()).toBe(404)
  } finally {
    await context.close()
  }
})

// The deployed frontend is a self-hosted standalone build, not a Vercel project.
test('self-hosted frontend does not request the Vercel Analytics script', async ({ page }) => {
  const analyticsRequests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/_vercel/insights/')) analyticsRequests.push(request.url())
  })
  await page.goto('/sign-in', { waitUntil: 'load' })
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  await expect(page.locator('script[src*="/_vercel/insights/"]')).toHaveCount(0)
  expect(analyticsRequests).toEqual([])
})
