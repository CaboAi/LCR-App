import type { TFunction } from 'i18next'

// Lead status is a Postgres ENUM (public.lead_status); lease status is free TEXT
// that already stores lowercase slugs. In BOTH cases the stored value is canonical
// — never migrated, never displayed raw. These maps resolve each stored value to a
// camelCase i18n key segment; get*StatusLabel renders the label via t().

export const LEAD_STATUSES = [
  'Interested',
  'Contacted',
  'Viewing Scheduled',
  'Lease Sent',
  'Deposit Paid',
] as const

export const LEASE_STATUSES = [
  'pending',
  'sent_for_signature',
  'active',
  'completed',
  'signed',
  'cancelled',
] as const

// Commission status is free TEXT already storing canonical slugs ('pending'/'paid').
export const COMMISSION_STATUSES = ['pending', 'paid'] as const

// Property status is a Postgres ENUM (public.property_status).
export const PROPERTY_STATUSES = ['active', 'rented', 'paused'] as const

const LEAD_STATUS_KEYS: Record<string, string> = {
  Interested: 'interested',
  Contacted: 'contacted',
  'Viewing Scheduled': 'viewingScheduled',
  'Lease Sent': 'leaseSent',
  'Deposit Paid': 'depositPaid',
}

const LEASE_STATUS_KEYS: Record<string, string> = {
  pending: 'pending',
  sent_for_signature: 'sentForSignature',
  active: 'active',
  completed: 'completed',
  signed: 'signed',
  cancelled: 'cancelled',
}

const COMMISSION_STATUS_KEYS: Record<string, string> = {
  pending: 'pending',
  paid: 'paid',
}

const PROPERTY_STATUS_KEYS: Record<string, string> = {
  active: 'active',
  rented: 'rented',
  paused: 'paused',
}

// Resolve a stored lead-status enum value to its translated label. Falls back to
// the raw value for unknown statuses so nothing renders as a missing-key string.
export function getLeadStatusLabel(value: string | null | undefined, t: TFunction): string {
  if (!value) return ''
  const key = LEAD_STATUS_KEYS[value]
  return key ? t(`leads.statuses.${key}`) : value
}

// Resolve a stored lease-status slug to its translated label. Graceful fallback
// to the raw value for unknown statuses.
export function getLeaseStatusLabel(value: string | null | undefined, t: TFunction): string {
  if (!value) return ''
  const key = LEASE_STATUS_KEYS[value]
  return key ? t(`lease.statuses.${key}`) : value
}

// Resolve a stored commission-status slug to its translated label. Graceful
// fallback to the raw value for unknown statuses.
export function getCommissionStatusLabel(value: string | null | undefined, t: TFunction): string {
  if (!value) return ''
  const key = COMMISSION_STATUS_KEYS[value]
  return key ? t(`payment.commissions.statuses.${key}`) : value
}

// Resolve a stored property-status enum value to its translated label. Graceful
// fallback to the raw value for unknown statuses.
export function getPropertyStatusLabel(value: string | null | undefined, t: TFunction): string {
  if (!value) return ''
  const key = PROPERTY_STATUS_KEYS[value]
  return key ? t(`listing.statuses.${key}`) : value
}
