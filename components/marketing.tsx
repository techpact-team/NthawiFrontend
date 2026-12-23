import {
  ArrowUpRightIcon,
  ClockIcon,
  PlusIcon,
} from '@heroicons/react/24/outline'
import { MarketingNavigation } from './marketing-navigation'
import { WordmarkFooter } from './ui/wordmark-footer'
import styles from '@/app/home.module.css'
import { LiveComparingPlans, LiveMarketingPlansGrid } from './plans-catalogue'
import { TRIAL_DAYS } from '@/lib/config/plans'
import { SITE } from '@/lib/config/site'

export function Contact() {
  return (
    <p>
      {SITE.supportEmail && <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail} </a>}
      {SITE.supportPhone && <a href={`tel:${SITE.supportPhone}`}>{SITE.supportPhone}</a>}
      {!SITE.supportEmail &&
        !SITE.supportPhone &&
        'For account or attendance help, contact the owner or supervisor who invited you.'}
    </p>
  )
}

export function WorkplaceTour() {
  return (
    <figure className="workplace-tour" id="tour">
      <figcaption>
        <strong>A shift with Nthawi</strong>
        <time className="market-tag" dateTime="PT32S"><ClockIcon aria-hidden="true" /> 32 sec</time>
      </figcaption>
      <video
        controls playsInline preload="none"
        poster="/tour/workplace-tour.webp"
        aria-label="A shift with Nthawi"
        width={1280} height={720}
      >
        <source src="/tour/workplace-tour.mp4" type="video/mp4" />
        <track kind="captions" src="/tour/workplace-tour.vtt" srcLang="en" label="English" />
        <a href="/tour/workplace-tour.mp4">Download the workplace tour</a>
      </video>
      <details className="tour-transcript">
        <summary>Read the video transcript</summary>
        <p>
          Thandiwe’s shift at Area 3 Shop starts at 07:30. On her phone, she taps Clock in.
        </p>
        <p>
          She can scan the workplace QR code or tap Enter PIN. She enters the shop PIN and
          taps Check in with PIN. Nthawi checks her phone’s location against the workplace boundary.
        </p>
        <p>
          Her receipt shows 07:30, On time and Verified. Nthawi checks location at clock-in
          and clock-out; it doesn’t track her through the day.
        </p>
        <p>
          The owner opens Attendance records and filters the shift register to Thandiwe and
          today’s date. One click on Export CSV saves the filtered record for the weekly review.
        </p>
        <p>
          From the door to the day sheet. Start your free trial at nthawi.tech.
        </p>
      </details>
    </figure>
  )
}

export function PricingMarketing() {
  return (
    <div className="marketing-page">
      <div className="market">
        <MarketingNavigation pricingPage />
        <main id="content">
          <section className="market-section" id="pricing">
            <p className="eyebrow">Subscriptions</p>
            <div className="pricing-heading">
              <h1>Pricing for your team.</h1>
              <ul className="pricing-tags" aria-label="Subscription terms">
                <li className="market-tag">{TRIAL_DAYS}-day trial</li>
                <li className="market-tag">Monthly billing</li>
              </ul>
            </div>
            <p>Find your team size, then select a plan to compare costs in Malawi kwacha.</p>
            <div className={styles.planGrid}>
              <LiveMarketingPlansGrid styles={styles} slice="first-three" />
              <LiveMarketingPlansGrid styles={styles} slice="rest" />
            </div>
            <details className={styles.comparison}>
              <summary>Compare all plans</summary>
              <LiveComparingPlans />
            </details>
          </section>
          <section className="market-section faq-section" id="help">
            <div className="faq-intro">
              <h2>
                Fair questions.<br />
                <span>Clear answers.</span>
              </h2>
              <a
                className="faq-contact-link"
                href={SITE.supportEmail ? `mailto:${SITE.supportEmail}` : SITE.supportPhone ? `tel:${SITE.supportPhone}` : '/sign-in'}
              >
                Ask us something else <ArrowUpRightIcon className="size-5" aria-hidden="true" />
              </a>
            </div>
            <MarketingQuestions />
          </section>
        </main>
        <WordmarkFooter
          name={SITE.name}
          year={new Date().getFullYear()}
          description={SITE.description}
          email={SITE.supportEmail}
          columns={[
            {
              title: 'Explore',
              links: [
                { label: 'How it works', href: '/#how' },
                { label: 'Pricing', href: '#pricing' },
                { label: 'Help and support', href: '#help' },
              ],
            },
            {
              title: 'Get started',
              links: [
                { label: 'Start a free trial', href: '/register' },
                { label: 'Sign in', href: '/sign-in' },
              ],
            },
          ]}
        />
      </div>
    </div>
  )
}

export function MarketingQuestions() {
  return (
    <div className="faq-list">
      {[
              [
                'How much should we budget?',
                'Plans are priced by team size in Malawi kwacha. Start with a free trial, then choose the monthly plan that fits your staff count. See the current options in Pricing.',
              ],
              [
                'Do we need special attendance hardware?',
                'No. Your team can clock in with a phone by scanning the workplace QR code or entering its PIN. Both methods check location at the time of the clock action.',
              ],
              [
                'Does Nthawi track staff all day?',
                'No. Location is checked when someone clocks in or out. Nthawi does not continuously track employees throughout their shift.',
              ],
              [
                'What happens after a missed clock-out?',
                'The employee can request a correction with the proposed time and reason. A supervisor reviews it, and the original attendance record remains visible.',
              ],
              [
                'Can we manage more than one workplace?',
                'Yes. Owners can manage multiple workplaces, while supervisors see the sites assigned to them. Attendance records stay organised by workplace.',
              ],
            ].map(([question, answer]) => (
              <details key={question}>
                <summary>
                  <span>{question}</span>
                  <PlusIcon className="faq-plus size-6" aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
    </div>
  )
}
