'use client'

import Link from 'next/link'
import { Check } from 'lucide-react'
import { ComparingRadioCards } from '@/components/ui/comparing-radio-cards'
import { DATA_SOURCE } from '@/lib/api/client'
import { describeError } from '@/lib/api/errors'
import { usePlans } from '@/lib/api/hooks'
import { DEFAULT_PLANS, formatPlanPrice, formatPlanRange } from '@/lib/config/plans'
import type { Plan } from '@/lib/domain/types'

export function LiveComparingPlans() {
  const query = usePlans()

  if (DATA_SOURCE === 'sample') {
    return <ComparingRadioCards plans={DEFAULT_PLANS} />
  }

  if (query.error) {
    const { title, description } = describeError(query.error)
    return (
      <div className="notice" role="alert">
        <strong>{title}</strong>
        <p>{description}</p>
        <button className="btn outline" onClick={() => void query.mutate()}>
          Try again
        </button>
      </div>
    )
  }

  if (!query.data) {
    return (
      <div role="status" className="loading">
        Loading plan catalogue…
      </div>
    )
  }

  if (!query.data.length) {
    return <p>No active subscription plans are currently published.</p>
  }

  return <ComparingRadioCards plans={query.data} />
}

export function LiveMarketingPlansGrid({
  styles,
  slice,
}: {
  styles: Record<string, string>
  slice: 'first-three' | 'rest'
}) {
  const query = usePlans()
  const plans: Plan[] | undefined = DATA_SOURCE === 'sample' ? DEFAULT_PLANS : query.data

  if (DATA_SOURCE !== 'sample' && query.error) {
    if (slice !== 'first-three') return null
    const { title, description } = describeError(query.error)
    return (
      <div className="notice" role="alert">
        <strong>{title}</strong>
        <p>{description}</p>
        <button className="btn outline" onClick={() => void query.mutate()}>
          Try again
        </button>
      </div>
    )
  }

  if (!plans) {
    if (slice !== 'first-three') return null
    return (
      <div role="status" className="loading">
        Loading plans…
      </div>
    )
  }

  const subset = slice === 'first-three' ? plans.slice(0, 3) : plans.slice(3)
  return (
    <>
      {subset.map((plan, index) => (
        <article className={`${styles.planCard} ${slice === 'first-three' && index === 1 ? styles.featuredPlan : ''}`} key={plan.id}>
          {slice === 'first-three' && index === 1 && <span className={styles.planRibbon}>Recommended for growing teams</span>}
          <div className={styles.planTags} aria-label="Plan details">
            <span>{formatPlanRange(plan)}</span>
            <span>{plan.monthlyPrice === null ? 'Tailored billing' : 'Billed monthly'}</span>
          </div>
          <h3>{plan.name}</h3>
          <div className={styles.price}>{formatPlanPrice(plan)}</div>
          <small>
            {plan.monthlyPrice === null
              ? 'Speak with us about your team'
              : 'Per month, in Malawi kwacha'}
          </small>
          <div className={styles.planBody}>
            <ul className={styles.planFeatures}>
              {['Workplace time clock', 'Shift schedules', 'Attendance reports'].map(feature => <li key={feature}><Check aria-hidden="true" size={17} />{feature}</li>)}
            </ul>
            <Link className={styles.outlineButton} href="/register">
              Start a trial
            </Link>
          </div>
        </article>
      ))}
    </>
  )
}
