# Commission tracking — product notes

Recorded from Mario's requirements on 2026-10-12. These are backlog requirements and design recommendations, not implemented functionality.

## Requirements recorded

- LCR never receives, holds, transfers or distributes commission funds. This is tracking only.
- A listing should have a private record of the agreed agent commission. Typical agreements described by Mario are one month's rent or a percentage of one month's rent.
- A deal may split its commission with another agent.
- Landlords may assign listings to agents.
- Confirmed listing policy: one personally posted active listing per individual. Landlord-assigned listings and agency listings do not count against that personal allowance. Agencies may have multiple properties and assign commissions to their agents.
- An agency should be able to track allocations to agents within its agency.
- Monthly subscription billing remains deferred and separate from commission tracking.

## Recommended calculation

Keep the total commission agreement separate from its allocation:

`Expected total commission = monthly rent at agreement × commission percentage / 100`

`Agent's expected amount = expected total commission × agent's split percentage / 100`

The percentage applies to **one month's rent**, not annual rent, the full lease value, or a monthly recurring charge. Show “One month's rent (100%)” as a convenient option plus an explicit custom percentage. Do not silently default a new agreement to an assumed percentage.

Example: monthly rent MX$25,000, commission 100% of one month, split 60/40 → MX$25,000 total; MX$15,000 and MX$10,000 expected shares. A 50%-of-one-month agreement with the same split → MX$12,500 total; MX$7,500 and MX$5,000 shares.

Use labels such as “Agreed commission,” “Share of commission,” “Expected amount,” and “Settled externally.” Never use checkout, payout, balance, withdraw or collect language. Expected amounts are estimates until the agreement is confirmed.

## Listing agreement and deal record

- Store the current agreement privately under the listing, visible to the landlord and authorized agents/agency staff, not public listing viewers or renters.
- Let the assigned agent propose the commission. Record who confirmed the agreement and when; an agency admin can manage its internal allocation. An agent should not silently overwrite a confirmed agreement.
- When a lease is fully signed, snapshot the agreed rent, currency, commission basis/rate, total and recipients' shares into the deal record. Listing edits or later reassignment must not rewrite historical commission records.
- Preserve changes as revisions. Existing fixed-10% records must remain identifiable as legacy estimates; do not retroactively invent agreements or recalculate them.
- Permit one or more recipient allocations. Confirmed allocations must total 100% of the agreed commission, including any agency-retained share. Draft allocations may remain incomplete and visibly unconfirmed. Calculate with decimal/minor-unit arithmetic and allocate rounding remainders deterministically.
- Support an external collaborating agent as a private named recipient initially, without requiring an LCR account. Link an account later with explicit authorization; never grant listing access simply by entering a recipient name/email.
- Settlement status, if supported, is entered manually as an external record. It never triggers a transfer or a platform fee.

## Agency structure

Use an agency workspace/organization with individual member logins, rather than shared agency credentials. Distinguish organization ownership/management, landlord ownership and assigned-agent responsibility.

Suggested membership permissions: agency owner/admin manages listings, assignments and all agency allocations; an agent manages authorized assigned listings and views their own commission records. A landlord sees the total agreed commission on their property. Internal agency splits need not be exposed to the landlord or other agents by default. Agents cannot sign a lease on a landlord's behalf.

Keep one canonical listing per property and delegate access to it. Do not duplicate a landlord's listing when it is assigned to an agent or moved into agency management. Treat the agency's multiple-listing allowance as an organization policy, not a way for individuals to create duplicate accounts to evade limits.

Confirmed individual limit: one personally posted active listing; listings assigned by landlords or an agency do not consume that personal allowance.

## Delivery order

1. Replace the current hardcoded 10%-of-monthly-rent estimate with an explicit private listing agreement and a frozen deal record. No silent default and no retrospective changes.
2. Add split allocations and optional external collaborating-agent records.
3. Introduce agency organizations, invitations, membership permissions, assignment history and explicit listing quotas before allowing agency-wide management and allocation.

Model split allocations separately from the total agreement from the start, even if the first UI supports one recipient. Agency-wide assignment requires organizations and permissions; it should not be bolted onto a shared person account.

## Rollout connection

PR #2 removed payments and retained the legacy 10% expected-commission rule. The approved demo rollout and real hosted signing verification completed on 2026-10-13; fixtures were removed and both release gates restored closed. This note does not implement commission agreements. Track the agreed-rate work before opening the signing gates for real commission-bearing deals; the original project's rollout still requires its own preflight.
