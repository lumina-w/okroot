"""Permanently delete accounts whose deletion grace period has ended.

Run on a schedule (system cron, e.g. daily):

    python manage.py purge_deleted_accounts

All the work lives in the service so it stays testable; this command is just
the cron entry point.
"""

from django.core.management.base import BaseCommand

from apps.users.services import purge_deleted_accounts


class Command(BaseCommand):
    help = "Delete accounts scheduled for deletion past the grace period."

    def handle(self, *args, **options):
        count = purge_deleted_accounts()
        self.stdout.write(self.style.SUCCESS(f"Deleted {count} account(s)."))
