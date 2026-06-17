import type { TFunction } from 'i18next'

export type PropertyTypeOption = {
  value: string
  labelKey: string
}

// Canonical property types. `value` is the stable slug stored in the DB and
// compared against; `labelKey` is the i18n key used to render its display label.
// Amenities intentionally NOT decoupled yet — the form's 10 generic options and
// the seed's ~35 free-text values need a product decision before slugging.
export const PROPERTY_TYPES: PropertyTypeOption[] = [
  { value: 'apartment', labelKey: 'listing.propertyTypes.apartment' },
  { value: 'house', labelKey: 'listing.propertyTypes.house' },
  { value: 'villa', labelKey: 'listing.propertyTypes.villa' },
  { value: 'condo', labelKey: 'listing.propertyTypes.condo' },
  { value: 'loft', labelKey: 'listing.propertyTypes.loft' },
  { value: 'studio', labelKey: 'listing.propertyTypes.studio' },
  { value: 'penthouse', labelKey: 'listing.propertyTypes.penthouse' },
]

export const DEFAULT_PROPERTY_TYPE = 'apartment'

// Resolve a stored property_type slug to its translated label. Falls back to the
// raw value for unknown slugs so legacy/free-text data still renders something
// meaningful instead of a missing-key string.
export function getPropertyTypeLabel(value: string | null | undefined, t: TFunction): string {
  if (!value) return ''
  const option = PROPERTY_TYPES.find((o) => o.value === value)
  return option ? t(option.labelKey) : value
}
