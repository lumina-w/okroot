"""Daily jobs of the internal commercial API, for the VPS crontab.

    python manage.py commercial_daily            # yesterday's activity, then prune
    python manage.py commercial_daily --date 2026-12-01 --no-prune

OKroot has no task worker: `deploy/install-cron.sh` runs this once a day.
"""

from typing import Any

from django.core.management.base import BaseCommand, CommandError
from django.utils.dateparse import parse_date

from apps.commercial.services.activity import prune, snapshot_day


class Command(BaseCommand):
    help = "Store a day of activity counts and prune the commercial tables."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument(
            "--date",
            dest="day",
            help="Day to compute (default: yesterday, reporting time).",
        )
        parser.add_argument("--no-prune", action="store_true")

    def handle(
        self, *args: Any, day: str | None, no_prune: bool, **options: Any
    ) -> None:
        parsed = None
        if day:
            parsed = parse_date(day)
            if parsed is None:
                raise CommandError("--date is YYYY-MM-DD.")
        row = snapshot_day(parsed)
        self.stdout.write(f"activity {row.date.isoformat()} stored")
        if not no_prune:
            self.stdout.write(f"pruned {prune()}")
