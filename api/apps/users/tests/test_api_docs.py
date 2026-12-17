import re

from django.conf import settings
from django.test import TestCase
from drf_spectacular.generators import SchemaGenerator
from drf_spectacular.renderers import OpenApiYamlRenderer
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.models import User
from config.api_docs import exclude_internal_endpoints

SCHEMA_URL = "/api/schema/"
SWAGGER_URL = "/api/docs/"
REDOC_URL = "/api/redoc/"
DOCS_URLS = (SCHEMA_URL, SWAGGER_URL, REDOC_URL)
HEALTH_URL = "/api/health/"

# Any absolute URL in a src/href attribute: the docs must only load same-origin
# assets (the drf-spectacular-sidecar bundles under /static/).
EXTERNAL_ASSET = re.compile(r"""(?:src|href)\s*=\s*["'](?:https?:)?//""", re.I)


class APIDocsAccessTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="user@example.com", name="User", password="StrongPass123!"
        )
        self.staff = User.objects.create_user(
            email="dev@example.com",
            name="Dev",
            password="StrongPass123!",
            is_staff=True,
        )

    def _bearer(self, user):
        token = RefreshToken.for_user(user).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_anonymous_is_unauthorized(self):
        for url in DOCS_URLS:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_non_staff_jwt_is_forbidden(self):
        self._bearer(self.user)
        for url in DOCS_URLS:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_non_staff_session_is_forbidden(self):
        self.client.force_login(self.user)
        for url in DOCS_URLS:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_session_gets_docs(self):
        self.client.force_login(self.staff)
        for url in DOCS_URLS:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_staff_jwt_gets_schema(self):
        self._bearer(self.staff)
        response = self.client.get(SCHEMA_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn(b"openapi:", response.content)

    def test_old_docs_routes_are_gone(self):
        self.client.force_login(self.staff)
        for url in ("/api/schema/swagger/", "/api/schema/redoc/"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)

    def test_docs_html_loads_no_external_assets(self):
        self.client.force_login(self.staff)
        for url in (SWAGGER_URL, REDOC_URL):
            with self.subTest(url=url):
                html = self.client.get(url).content.decode()
                self.assertIsNone(EXTERNAL_ASSET.search(html), html)
                self.assertNotIn("fonts.googleapis.com", html)
                self.assertNotIn("cdn.jsdelivr.net", html)
                self.assertIn("/static/drf_spectacular_sidecar/", html)

    def test_docs_pages_send_docs_csp(self):
        self.client.force_login(self.staff)
        for url in (SWAGGER_URL, REDOC_URL):
            with self.subTest(url=url):
                policy = self.client.get(url)["Content-Security-Policy"]
                self.assertIn("style-src 'self' 'unsafe-inline'", policy)
                self.assertIn("worker-src 'self' blob:", policy)
                self.assertNotIn("http", policy)


class SchemaContentTests(TestCase):
    def test_schema_has_no_internal_paths(self):
        schema = SchemaGenerator().get_schema(request=None, public=True)
        self.assertTrue(schema["paths"])
        for path in schema["paths"]:
            self.assertNotIn("/internal/", path)

    def test_schema_does_not_document_its_own_endpoint(self):
        schema = SchemaGenerator().get_schema(request=None, public=True)
        self.assertNotIn(SCHEMA_URL, schema["paths"])

    def test_protected_endpoints_document_the_bearer_jwt(self):
        schema = SchemaGenerator().get_schema(request=None, public=True)
        self.assertEqual(
            schema["components"]["securitySchemes"]["jwtAuth"],
            {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"},
        )
        me = schema["paths"]["/api/auth/me/"]["get"]
        self.assertIn({"jwtAuth": []}, me["security"])

    def test_committed_openapi_file_is_current(self):
        schema = SchemaGenerator().get_schema(request=None, public=True)
        generated = OpenApiYamlRenderer().render(schema, renderer_context={})
        committed = (settings.BASE_DIR / "openapi.yaml").read_bytes()
        self.assertEqual(
            committed.decode(),
            generated.decode(),
            "api/openapi.yaml is out of date: run `pnpm run api:openapi`.",
        )

    def test_hook_drops_internal_endpoints(self):
        endpoints = [
            ("/api/auth/me/", "", "GET", None),
            ("/internal/okroot/sync/", "", "POST", None),
            ("/api/internal/stats/", "", "GET", None),
        ]
        kept = exclude_internal_endpoints(endpoints)
        self.assertEqual([e[0] for e in kept], ["/api/auth/me/"])


class HealthEndpointTests(APITestCase):
    def test_anonymous_gets_ok(self):
        response = self.client.get(HEALTH_URL)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["data"], {"status": "ok"})

    def test_does_not_query_the_database(self):
        with self.assertNumQueries(0):
            self.client.get(HEALTH_URL)

    def test_is_not_throttled(self):
        # The anonymous DRF rate is 20/hour; a probe every 15 s exceeds it.
        for _ in range(30):
            self.assertEqual(self.client.get(HEALTH_URL).status_code, 200)

    def test_rejects_post(self):
        response = self.client.post(HEALTH_URL)
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
