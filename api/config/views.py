"""Project-level views that do not belong to any app."""

from django.http import JsonResponse
from django.views.decorators.http import require_GET


@require_GET
def health_view(request):
    """Liveness probe for deploy scripts and container healthchecks.

    Plain Django view on purpose: it skips DRF authentication and throttling,
    so a probe every few seconds never hits the anonymous rate limit. It does
    not touch the database.
    """
    return JsonResponse({"data": {"status": "ok"}, "message": "OK"})
