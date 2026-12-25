"""
Regenerate the weekly market for every active user on the Pro plan.

Intended to run weekly via an external scheduler (system crontab,
GitHub Actions, etc.). Suggested schedule: Saturday 06:00 in America/Argentina/Buenos_Aires
(UTC-3), which is 09:00 UTC.

Example crontab entry:
    0 9 * * 6  cd /app && python manage.py regenerate_markets --force
"""

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.market.services import regenerate_weekly_market
from apps.payments.models import Subscription

User = get_user_model()


class Command(BaseCommand):
    help = "Regenerate the current week's market for every active Pro user."

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Wipe and regenerate items even if a market already exists for the week.",
        )

    def handle(self, *args, **options):
        force = options["force"]
        count = 0
        pro_users = User.objects.filter(
            is_active=True,
            subscription__plan=Subscription.PLAN_PRO,
            subscription__status=Subscription.STATUS_ACTIVE,
        )
        for user in pro_users.iterator():
            regenerate_weekly_market(user, force=force)
            count += 1
        self.stdout.write(
            self.style.SUCCESS(
                f"Regenerated markets for {count} users (force={force})."
            )
        )
