"""Downgrade Pro subscriptions whose billing period has ended.

Run on a schedule (system cron, e.g. daily):

    python manage.py expire_subscriptions

All the work lives in the service so it stays testable; this command is just
the cron entry point.
"""

from django.core.management.base import BaseCommand

from apps.payments.services import downgrade_expired_subscriptions


class Command(BaseCommand):
    help = "Downgrade expired Pro subscriptions to the free plan."

    def handle(self, *args, **options):
        count = downgrade_expired_subscriptions()
        self.stdout.write(
            self.style.SUCCESS(f"Downgraded {count} expired subscription(s).")
        )
