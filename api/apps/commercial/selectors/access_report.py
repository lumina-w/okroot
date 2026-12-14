"""Operational summary of the internal API from `InternalAccessLog` (IPI-OBS).

Counts and latencies only: no token, `jti` hash or request id leaves the log.
"""

from datetime import datetime
from typing import Any

from django.db.models import Aggregate, Count, FloatField, Max, Q, Sum

from apps.commercial.models import InternalAccessLog

AUTH_FAILURE_ALERT = 10


class Percentile(Aggregate):
    function = "PERCENTILE_CONT"
    template = "%(function)s(%(percentile)s) WITHIN GROUP (ORDER BY %(expressions)s)"
    output_field = FloatField()

    def __init__(self, expression: str, percentile: float) -> None:
        super().__init__(expression, percentile=percentile)


def access_report(*, since: datetime, until: datetime, slow_ms: int) -> dict[str, Any]:
    logs = InternalAccessLog.objects.filter(created_at__gte=since, created_at__lt=until)
    totals = logs.aggregate(
        requests=Count("id"),
        ok=Count("id", filter=Q(status__lt=400)),
        unauthorized=Count("id", filter=Q(status=401)),
        forbidden=Count("id", filter=Q(status=403)),
        throttled=Count("id", filter=Q(status=429)),
        client_errors=Count("id", filter=Q(status__gte=400, status__lt=500)),
        server_errors=Count("id", filter=Q(status__gte=500)),
        slow=Count("id", filter=Q(latency_ms__gte=slow_ms)),
        p50_ms=Percentile("latency_ms", 0.5),
        p95_ms=Percentile("latency_ms", 0.95),
        max_ms=Max("latency_ms"),
    )
    requests = totals["requests"]
    for name in ("p50_ms", "p95_ms"):
        if totals[name] is not None:
            totals[name] = round(totals[name])
    by_kid = list(
        logs.values("kid")
        .annotate(
            requests=Count("id"),
            errors=Count("id", filter=Q(status__gte=400)),
            records=Sum("record_count"),
        )
        .order_by("kid")
    )
    by_path = list(
        logs.values("path")
        .annotate(
            requests=Count("id"),
            p95_ms=Percentile("latency_ms", 0.95),
            server_errors=Count("id", filter=Q(status__gte=500)),
        )
        .order_by("-requests")[:20]
    )
    for row in by_path:
        row["p95_ms"] = round(row["p95_ms"]) if row["p95_ms"] is not None else None
    slowest = [
        {**slow, "created_at": slow["created_at"].isoformat()}
        for slow in logs.filter(latency_ms__gte=slow_ms)
        .order_by("-latency_ms")
        .values("created_at", "path", "status", "latency_ms", "record_count")[:10]
    ]
    return {
        "since": since.isoformat(),
        "until": until.isoformat(),
        "slow_ms": slow_ms,
        **totals,
        # No traffic is "unknown", never 100 % or 0 %.
        "error_rate": round((requests - totals["ok"]) / requests, 4)
        if requests
        else None,
        "by_kid": by_kid,
        "by_path": by_path,
        "slowest": slowest,
        "anomalies": _anomalies(totals, by_kid),
    }


def _anomalies(totals: dict[str, Any], by_kid: list[dict[str, Any]]) -> list[str]:
    found = []
    if totals["server_errors"]:
        found.append(f"{totals['server_errors']} server errors")
    failures = totals["unauthorized"] + totals["forbidden"]
    if failures >= AUTH_FAILURE_ALERT:
        found.append(f"{failures} authentication or scope failures")
    if totals["throttled"]:
        found.append(f"{totals['throttled']} throttled requests")
    if totals["slow"]:
        found.append(f"{totals['slow']} slow requests")
    # A request that never presented a valid key is logged without a kid.
    anonymous = next((row["requests"] for row in by_kid if not row["kid"]), 0)
    if anonymous:
        found.append(f"{anonymous} requests without a valid key")
    return found
