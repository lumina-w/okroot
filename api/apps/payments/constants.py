"""Constants for the payments app.

Pricing and the Pro period length live here so services, the expiry command,
and tests all read the same source of truth.
"""

# Length of a paid Pro period. The spec says "now + 1 month"; we use a fixed
# 30-day window so renewal math is deterministic and timezone-agnostic.
PRO_PERIOD_DAYS = 30

# Free-tier scan quota. Counted per calendar month (resets the 1st at 00:00
# UTC); Pro is unlimited. Single source of truth for the scanner view, the
# subscription endpoint, and the quota service helpers.
FREE_MONTHLY_SCAN_LIMIT = 30
SCAN_QUOTA_PERIOD = "month"

# Payment provider identifier, also stored in Subscription.payment_method.
PROVIDER_STRIPE = "stripe"

# Stripe bills in USD.
STRIPE_CURRENCY = "usd"

# Webhooks and renewal changes call Stripe while holding the subscription row.
STRIPE_TIMEOUT_SECONDS = 10

# Stripe subscription statuses (docs.stripe.com/api/subscriptions/object).
STRIPE_PAID_STATUSES = frozenset({"active", "trialing"})
STRIPE_ENDED_STATUSES = frozenset({"canceled", "incomplete_expired"})
