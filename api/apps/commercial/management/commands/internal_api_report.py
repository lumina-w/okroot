"""Print the internal API's usage, errors and latency for a window, as JSON.

    python manage.py internal_api_report --hours 24 --slow-ms 1000

Exits 1 when the window shows an anomaly, so cron or a monitor can alert on it.
"""

import json
from datetime import timedelta
from typing import Any

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.commercial.selectors.access_report import access_report


class Command(BaseCommand):
    help = "Summarize InternalAccessLog: volume, errors, latency, keys and anomalies."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--hours", type=int, default=24)
        parser.add_argument("--slow-ms", type=int, default=1000)

    def handle(self, *args: Any, hours: int, slow_ms: int, **options: Any) -> None:
        if not 1 <= hours <= 24 * 92:
            raise CommandError("--hours is 1 to 2208.")
        if slow_ms < 1:
            raise CommandError("--slow-ms is positive.")
        until = timezone.now()
        report = access_report(
            since=until - timedelta(hours=hours), until=until, slow_ms=slow_ms
        )
        self.stdout.write(json.dumps(report, indent=2))
        if report["anomalies"]:
            raise SystemExit(1)
