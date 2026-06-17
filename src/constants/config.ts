// App-level feature flags.

// PAYMENTS_MOCK — when true, the deposit step skips Stripe entirely (no
// PaymentIntent, no card form): brief loading → celebration. This is a DEMO
// no-op so the renter → lease → sign → deposit → celebration flow completes
// without a live charge.
//
// The full Stripe integration (createPaymentIntent / CardForm / confirmPayment)
// is preserved intact behind this flag. Set PAYMENTS_MOCK = false to restore
// the real PaymentIntent + card-entry flow exactly as before — nothing about the
// Stripe path was removed.
export const PAYMENTS_MOCK = true
