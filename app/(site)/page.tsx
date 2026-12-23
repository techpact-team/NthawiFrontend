import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, Building2, CalendarDays, Check, ClipboardList,
  Clock3, FileClock, MapPin, Monitor, QrCode, ShieldCheck,
  Smartphone, UserRound, Users,
} from 'lucide-react'

import { Brand } from '@/components/brand'
import { MarketingNavigation } from '@/components/marketing-navigation'
import { ClockInPreview, GuidedTour } from '@/components/home-tour-preview'
import { Contact, MarketingQuestions } from '@/components/marketing'
import { LiveComparingPlans, LiveMarketingPlansGrid } from '@/components/plans-catalogue'
import { DATA_SOURCE } from '@/lib/api/client'
import { DEFAULT_PLANS, TRIAL_DAYS } from '@/lib/config/plans'
import styles from '@/app/home.module.css'

const features = [
  { Icon: CalendarDays, title: 'Shift schedules', text: 'Give each person working days and start times. Compare the arrivals at the door with the rota you planned.' },
  { Icon: ClipboardList, title: 'A live day sheet', text: 'See who is expected, who has arrived and which shifts still need a clock-out.' },
  { Icon: MapPin, title: 'Workplace boundaries', text: 'Set the entrance on a map. Both the QR code and the PIN check the phone’s location when a time is recorded.' },
  { Icon: FileClock, title: 'Missed-time reviews', text: 'An employee can explain a missed clock-out. Their supervisor reviews the request alongside the original record.' },
  { Icon: Users, title: 'Teams and workplaces', text: 'Assign staff to a site and give supervisors access to the people and places they look after.' },
  { Icon: ArrowDownToLine, title: 'Hours you can export', text: 'Filter attendance by date and workplace, then take a CSV copy into your weekly review.' },
]

function CheckList({ items }: { items: string[] }) {
  return (
    <ul className={styles.checkList}>
      {items.map((text) => <li key={text}><Check aria-hidden="true" />{text}</li>)}
    </ul>
  )
}

function ClockArt() {
  return (
    <div className={styles.clockArt} aria-hidden="true">
      <Image src="/home/shift-clock.svg" alt="" width={480} height={416} />
      <span className={styles.onTime}><Check /> On time</span>
      <span className={styles.shiftTag}><Clock3 /> Opening shift</span>
    </div>
  )
}

function PhoneArt({ boundary = false }: { boundary?: boolean }) {
  return (
    <div className={styles.phoneArt} aria-hidden="true">
      <div className={styles.phone}>
        <i className={styles.speaker} />
        <span className={styles.phoneBrand}>Nthawi <Clock3 /></span>
        <small>{boundary ? 'AT THE ENTRANCE' : 'MY SHIFT'}</small>
        <strong>{boundary ? 'Clock-in location' : 'Morning shift'}</strong>
        {boundary ? (
          <div className={styles.map}><span><MapPin /></span></div>
        ) : (
          <div className={styles.phoneHours}><CalendarDays /><b>07:30 — 17:00</b><span>Scheduled today</span></div>
        )}
        <span className={styles.phoneStamp}><Check /> {boundary ? 'Inside boundary' : 'Checked in'}</span>
      </div>
      <span className={styles.phoneBadge}>{boundary ? <ShieldCheck /> : <QrCode />}</span>
    </div>
  )
}

function DaySheetArt() {
  return (
    <div className={styles.monitor} role="img" aria-label="Illustration of an example day sheet showing two staff checked in and one due next">
      <div className={styles.screen} aria-hidden="true">
        <span className={styles.screenBar}><Clock3 /> Nthawi <small>ILLUSTRATIVE WORKSPACE</small></span>
        <strong>Today’s day sheet</strong>
        <div className={styles.screenTotals}><b>03 <small>Expected</small></b><b>02 <small>Clocked in</small></b><b>01 <small>Due next</small></b></div>
        {['Opening shift', 'Shop floor', 'Late shift'].map((shift, i) => (
          <div className={styles.sheetLine} key={shift}><span>{shift}</span><span>{i === 2 ? 'Due next' : 'On site'}</span></div>
        ))}
      </div>
      <div className={styles.monitorFoot} aria-hidden="true" />
    </div>
  )
}

export default function Home() {
  const sample = DATA_SOURCE === 'sample'
  return (
    <div className={`${styles.home} marketing-page`}>
      <MarketingNavigation />
      <main id="content">
        <section id="how" className={styles.hero}>
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <h1>Know who’s at work.<br /><span className={styles.heroAccent}>Even when you are off.</span></h1>
              <div className={styles.heroActions}>
                <Link className={styles.lightButton} href="/register">Start your free trial <ArrowRight aria-hidden="true" /></Link>
                <a className={styles.outlineButton} href="#features">Explore <ArrowUpRight aria-hidden="true" /></a>
              </div>
            </div>
            <DaySheetArt />
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.guidedSection}`} id="tour">
          <p className={styles.kicker}>Get started with Nthawi</p>
          <h2>See Nthawi in action.</h2>
          <p>Follow the workplace guide at your own pace. Turn on sound or open fullscreen whenever you like.</p>
          <GuidedTour />
          <Link className={styles.solidButton} href="/register">Try Nthawi yourself <ArrowRight /></Link>
        </section>

        <section className={`${styles.waveBand} ${styles.workplaceBand}`}>
          <div className={`${styles.wrap} ${styles.split}`}>
            <div className={styles.copy}>
              <p className={styles.kicker}>At the workplace</p>
              <h2>One time clock for the shop, office or warehouse.</h2>
              <p>Put a workplace code by the door. Staff use their own phones and supervisors can check the day sheet without calling each site.</p>
              <Link className={styles.textLink} href="/employee/home">Open the employee app <ArrowRight /></Link>
              <div className={styles.devices}><Smartphone /><Monitor /><span>Staff use a phone.<br />Managers can use a browser.</span></div>
            </div>
            <PhoneArt />
          </div>
        </section>

        <section id="features" className={styles.featureBand} aria-label="Attendance features">
          <div className={`${styles.wrap} ${styles.featureGrid}`}>
            {features.map(({ Icon, title, text }) => (
              <article className={styles.feature} key={title}>
                <span className={styles.iconTile}><Icon /></span><div><h3>{title}</h3><p>{text}</p></div>
              </article>
            ))}
            <a href="#pricing" className={styles.outlineButton}>Find your team’s plan</a>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.split} ${styles.startSection}`}>
          <div className={styles.copy}>
            <p className={styles.kicker}>Your first workplace</p>
            <h2>Make the entrance your clock-in point.</h2>
            <p>Choose the workplace boundary, assign a shift and put the code where staff arrive. This short clip shows what happens on the phone.</p>
            <Link href="/register" className={styles.solidButton}>Create a workplace</Link>
          </div>
          <ClockInPreview />
        </section>

        <section id="pricing" className={`${styles.wrap} ${styles.pricing}`}>
          <div className={styles.pricingHeading}>
            <div>
              <p className={styles.kicker}>Plans and billing</p>
              <h2>Monthly plans for your team.</h2>
              <p>Choose a team size to see a clear monthly price in Malawi kwacha.</p>
            </div>
            <ul className={styles.pricingTags} aria-label="Subscription terms">
              <li>{TRIAL_DAYS}-day trial</li>
              <li>Monthly billing</li>
              <li>No time-clock hardware</li>
            </ul>
          </div>
          <div className={styles.planGrid}>
            <LiveMarketingPlansGrid styles={styles} slice="first-three" />
          </div>
          <div className={styles.planLinks}>
            <a className={styles.textLink} href="#large-teams">Plans for larger teams <ArrowRight /></a>
            <Link className={styles.textLink} href="/pricing">Full pricing <ArrowRight /></Link>
          </div>
          <details className={styles.comparison}>
            <summary>Compare all {DEFAULT_PLANS.length} team sizes side by side</summary>
            <LiveComparingPlans />
          </details>
        </section>

        <section className={`${styles.wrap} ${styles.split} ${styles.roles}`}>
          <div className={styles.copy}>
            <h2>A different view for each person on the team.</h2>
            <div className={styles.roleTags}>
              <span><UserRound />Employee</span><span><Users />Supervisor</span><span><Building2 />Owner</span>
            </div>
            <p>Employees see their own shifts. Supervisors review the workplaces assigned to them. Owners can compare attendance across the organisation.</p>
            <Link href={sample ? '/preview' : '/sign-in'} className={styles.solidButton}>{sample ? 'Try a sample role' : 'Sign in to your workspace'}</Link>
          </div>
          <DaySheetArt />
        </section>

        <section className={`${styles.wrap} ${styles.setup}`}>
          <h2>From the first shift to the weekly review.</h2>
          <div className={styles.stepGrid}>
            {[
              { Icon: MapPin, title: 'Mark the entrance', text: 'Choose the site and set its clock-in radius.', href: '#how' },
              { Icon: CalendarDays, title: 'Set the rota', text: 'Give the team working days and shift times.', href: '#features' },
              { Icon: QrCode, title: 'Record the shift', text: 'Scan the workplace code or enter its PIN.', href: '#tour' },
              { Icon: ClipboardList, title: 'Check the record', text: 'Read the day sheet and follow up on exceptions.', href: '#features' },
            ].map(({ Icon, title, text, href }, index) => (
              <a className={styles.step} href={href} key={title}>
                <Icon /><small>STEP 0{index + 1}</small><h3>{title}</h3><p>{text}</p><ArrowRight />
              </a>
            ))}
          </div>
        </section>
        <section className={`${styles.wrap} ${styles.numbers}`}>
          <h2>Nthawi at a glance.</h2>
          <dl>
            {[[2, 'Clock-in methods'], [3, 'Workplace roles'], [DEFAULT_PLANS.length, 'Team sizes'], [TRIAL_DAYS, 'Trial days']].map(([number, label]) => (
              <div key={label}><dt>{label}</dt><dd>{number}</dd></div>
            ))}
          </dl>
        </section>

        <section className={styles.waveBand}>
          <div className={`${styles.wrap} ${styles.split}`}>
            <PhoneArt boundary />
            <div className={styles.copy}>
              <p className={styles.kicker}>Location at clock time</p>
              <h2>Verify the entrance. Respect the rest of the shift.</h2>
              <p>Location helps confirm that a clock action happened at the workplace. Nthawi doesn’t follow staff around during the day.</p>
              <CheckList items={['One location check per clock action', 'A workplace boundary set by the owner', 'A review process for missed times']} />
              <a className={styles.solidButton} href="#help">Read the attendance answers</a>
            </div>
          </div>
        </section>

        <section id="large-teams" className={`${styles.wrap} ${styles.largeTeams}`}>
          <div className={styles.copy}>
            <p className={styles.kicker}>Larger teams</p>
            <h2>More staff.<br />The same daily routine.</h2>
            <p>Choose the plan that fits your employee count as the organisation grows.</p>
            <CheckList items={['Monthly billing by team size', `${TRIAL_DAYS} days to try the workflow`]} />
            <Link href="/pricing" className={styles.textLink}>Compare every plan <ArrowRight /></Link>
          </div>
          <LiveMarketingPlansGrid styles={styles} slice="rest" />
        </section>

        <section id="help" className={`${styles.wrap} ${styles.help}`}>
          <h2>Questions before your first shift?</h2>
          <MarketingQuestions />
          <Contact />
        </section>
        <section className={styles.waveBand}>
          <div className={`${styles.wrap} ${styles.split}`}>
            <ClockArt />
            <div className={styles.copy}>
              <h2>Be ready for the next opening shift.</h2>
              <p>Start with one workplace and one team. When the doors open, the day sheet is ready.</p>
              <CheckList items={['Set your workplace boundary', 'Assign the first shift', 'Invite the people on the rota']} />
              <Link href="/register" className={styles.solidButton}>Register your organisation</Link>
            </div>
          </div>
        </section>
      </main>
      <footer className={`${styles.wrap} ${styles.footer}`}>
        <div><Brand /><small>Workplace attendance in Malawi</small></div>
        <nav aria-label="Product"><a href="#how">How it works</a><a href="#tour">Workplace tour</a><Link href="/pricing">Pricing</Link></nav>
        <nav aria-label="Account"><Link href="/register">Start a trial</Link><Link href="/sign-in">Sign in</Link><Link href="/employee/home">Employee app</Link></nav>
        <div><a href="#help">Help and support</a><Contact /></div>
        <small className={styles.copyright}>© {new Date().getFullYear()} Nthawi</small>
        <div className={styles.footerWordmark} aria-hidden="true">Nthawi</div>
      </footer>
    </div>
  )
}
