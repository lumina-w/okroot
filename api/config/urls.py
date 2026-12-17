from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from django.views.decorators.http import require_GET
from drf_spectacular.views import SpectacularAPIView

from apps.users.views import (
    android_asset_links_view,
    apple_app_site_association_view,
)
from config.api_docs import APIDocsRedocView, APIDocsSwaggerView
from config.views import health_view

urlpatterns = [
    path("admin/", admin.site.urls),
    path(
        ".well-known/apple-app-site-association",
        require_GET(apple_app_site_association_view),
        name="apple-app-site-association",
    ),
    path(
        ".well-known/assetlinks.json",
        require_GET(android_asset_links_view),
        name="android-asset-links",
    ),
    path("api/health/", health_view, name="health"),
    # OpenAPI reference: staff only (see SPECTACULAR_SETTINGS).
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        APIDocsSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path(
        "api/redoc/",
        APIDocsRedocView.as_view(url_name="schema"),
        name="redoc",
    ),
    path("api/auth/", include("apps.users.urls")),
    path("api/scanner/", include("apps.scanner.urls")),
    path("api/diary/", include("apps.diary.urls")),
    path("api/recipes/", include("apps.recipes.urls")),
    path("api/insights/", include("apps.insights.urls")),
    path("api/market/", include("apps.market.urls")),
    path("api/payments/", include("apps.payments.urls")),
    path("api/sync/", include("apps.sync.urls")),
    # Product catalog, public read for the landing, the guide and the app.
    path("api/v1/public/", include("apps.catalog.public_urls")),
    # Lúmina OS only: off unless enabled, and nginx keeps /internal/ off the
    # public server (docs/API.md, "Internal API for Lúmina OS").
    path("internal/catalog/v1/", include("apps.catalog.internal_urls")),
    path("internal/commercial/v1/", include("apps.commercial.urls")),
]

if settings.DEBUG:
    import debug_toolbar

    urlpatterns += [
        path("__debug__/", include(debug_toolbar.urls)),
    ]
