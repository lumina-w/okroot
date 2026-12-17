"""Project-level middleware.

Kept here in the ``config`` package rather than in an app because it applies
globally and isn't tied to any one domain. Apps under ``apps/`` stay focused on
their own concern.
"""

from django.conf import settings
from django.utils.deprecation import MiddlewareMixin


class ContentSecurityPolicyMiddleware(MiddlewareMixin):
    """Attach a static Content-Security-Policy header to every response.

    The policy is read from ``settings.CONTENT_SECURITY_POLICY`` so it lives in
    settings, not in views. An empty/blank setting disables the header.
    """

    def process_response(self, request, response):
        policy = getattr(settings, "CONTENT_SECURITY_POLICY", "")
        if policy:
            response.setdefault("Content-Security-Policy", policy)
        return response
