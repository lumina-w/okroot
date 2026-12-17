"""OpenAPI reference: schema hook and the Swagger UI / ReDoc views.

Access control lives in ``SPECTACULAR_SETTINGS`` (``SERVE_PERMISSIONS`` and
``SERVE_AUTHENTICATION``), so the schema and both UIs are staff only.
"""

import re

from django.conf import settings
from drf_spectacular.views import SpectacularRedocView, SpectacularSwaggerView

INTERNAL_PATH_PREFIX = "/internal/"

# The stock ReDoc template links Google Fonts. The docs must not reach any CDN,
# so those tags are dropped and ReDoc falls back to the system fonts.
_EXTERNAL_FONT_LINK = re.compile(
    r"\s*<link[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>", re.IGNORECASE
)


def exclude_internal_endpoints(endpoints, **kwargs):
    """drf-spectacular preprocessing hook: never publish ``/internal/`` routes."""
    return [
        endpoint for endpoint in endpoints if INTERNAL_PATH_PREFIX not in endpoint[0]
    ]


class _DocsPageMixin:
    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        if response.status_code == 200:
            response.render()
            response.content = self.clean_html(response.content.decode())
            # The global policy has no style-src or worker-src, which would
            # block the inline styles and the blob worker both UIs need.
            response["Content-Security-Policy"] = (
                settings.API_DOCS_CONTENT_SECURITY_POLICY
            )
        return response

    def clean_html(self, html):
        return html


class APIDocsSwaggerView(_DocsPageMixin, SpectacularSwaggerView):
    pass


class APIDocsRedocView(_DocsPageMixin, SpectacularRedocView):
    def clean_html(self, html):
        return _EXTERNAL_FONT_LINK.sub("", html)
