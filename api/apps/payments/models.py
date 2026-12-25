from django.conf import settings
from django.db import models


class Subscription(models.Model):
    """A user's current plan and billing window.

    Every user has exactly one subscription (created free on registration).
    Activating Pro flips ``plan``/``status`` and stamps the billing window;
    the expiry command downgrades it back to free when the window closes.

    No card data ever lives here — only the provider's own identifier in
    ``external_subscription_id`` (PCI stays with Stripe).
    """

    PLAN_FREE = "free"
    PLAN_PRO = "pro"
    PLAN_CHOICES = [
        (PLAN_FREE, "Free"),
        (PLAN_PRO, "Pro"),
    ]

    STATUS_ACTIVE = "active"
    STATUS_CANCELLED = "cancelled"
    STATUS_EXPIRED = "expired"
    STATUS_CHOICES = [
        (STATUS_ACTIVE, "Active"),
        (STATUS_CANCELLED, "Cancelled"),
        (STATUS_EXPIRED, "Expired"),
    ]

    PAYMENT_STRIPE = "stripe"
    PAYMENT_METHOD_CHOICES = [
        (PAYMENT_STRIPE, "Stripe"),
    ]

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="subscription",
    )
    plan = models.CharField(max_length=10, choices=PLAN_CHOICES, default=PLAN_FREE)
    status = models.CharField(
        max_length=10, choices=STATUS_CHOICES, default=STATUS_ACTIVE
    )
    current_period_start = models.DateTimeField(null=True, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    payment_method = models.CharField(
        max_length=20, choices=PAYMENT_METHOD_CHOICES, null=True, blank=True
    )
    # Free-tier scan quota, counted per calendar month (UTC). ``scans_used`` is
    # a persistent counter incremented on each successful scan and never
    # decremented (deleting a scan does NOT refund quota). ``scans_period_start``
    # is the first day of the month the counter currently belongs to; a lazy
    # reset (see services.reset_scan_period_if_needed) zeroes the counter when a
    # new month begins, so no cron is required.
    scans_used = models.PositiveIntegerField(default=0)
    scans_period_start = models.DateField(null=True, blank=True)
    # The provider's subscription/payment identifier. Used to dedupe webhooks:
    # a redelivery carrying an id we've already recorded is a no-op.
    external_subscription_id = models.CharField(
        max_length=255, null=True, blank=True, db_index=True
    )
    # Mirrors Stripe: the plan stays Pro until the period ends, then stops.
    cancel_at_period_end = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Subscription"
        verbose_name_plural = "Subscriptions"

    def __str__(self):
        return f"{self.user.email} — {self.plan} ({self.status})"

    @property
    def is_pro(self):
        return self.plan == self.PLAN_PRO and self.status == self.STATUS_ACTIVE

    @property
    def is_stripe_billed(self):
        return self.payment_method == self.PAYMENT_STRIPE and (
            self.external_subscription_id or ""
        ).startswith("sub_")

    @property
    def can_manage(self):
        """Whether the user can cancel or resume the renewal from the app."""
        return self.is_pro and self.is_stripe_billed
