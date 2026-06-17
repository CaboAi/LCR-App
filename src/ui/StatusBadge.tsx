// StatusBadge — renders a status enum as a colored Badge.
//
// CONTRACT: the visible TEXT always comes from the existing i18n label helpers
// (getLeadStatusLabel / getLeaseStatusLabel / getPropertyStatusLabel /
// getCommissionStatusLabel). Color is ADDITIVE — a value→tone map layered on
// top, never a replacement for the helper. Unknown values fall back to the
// helper's raw-value text with a neutral tone.
import React from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from './Badge'
import type { Tone } from '../theme/theme'
import {
  getLeadStatusLabel,
  getLeaseStatusLabel,
  getPropertyStatusLabel,
  getCommissionStatusLabel,
} from '../constants/statusOptions'

type Domain = 'lead' | 'lease' | 'property' | 'commission'

// Consistent meaning across all four enums:
//   success = done / good · warning = pending / needs attention ·
//   neutral = inert / historical · trust = positive in-progress ·
//   primary = brand milestone · error = cancelled / failed
const TONE_MAP: Record<Domain, Record<string, Tone>> = {
  lead: {
    Interested: 'trust',
    Contacted: 'neutral',
    'Viewing Scheduled': 'warning',
    'Lease Sent': 'primary',
    'Deposit Paid': 'success',
  },
  lease: {
    pending: 'warning',
    sent_for_signature: 'trust',
    active: 'success',
    signed: 'success',
    completed: 'neutral',
    cancelled: 'error',
  },
  property: {
    active: 'success',
    rented: 'neutral',
    paused: 'warning',
  },
  commission: {
    pending: 'warning',
    paid: 'success',
  },
}

const LABEL_FN = {
  lead: getLeadStatusLabel,
  lease: getLeaseStatusLabel,
  property: getPropertyStatusLabel,
  commission: getCommissionStatusLabel,
}

type StatusBadgeProps = {
  domain: Domain
  value: string | null | undefined
}

export function StatusBadge({ domain, value }: StatusBadgeProps) {
  const { t } = useTranslation()
  const label = LABEL_FN[domain](value, t)
  if (!label) return null
  const tone = (value && TONE_MAP[domain][value]) || 'neutral'
  return <Badge label={label} tone={tone} />
}
