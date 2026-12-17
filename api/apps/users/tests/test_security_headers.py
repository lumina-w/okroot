from django.test import override_settings
from rest_framework.test import APITestCase

CSP_HEADER = "Content-Security-Policy"


class ContentSecurityPolicyHeaderTests(APITestCase):
    """Bug #11: CSP must allow Cloudinary + blob: images so uploads render."""

    def test_csp_header_present_on_response(self):
        response = self.client.get("/api/auth/me/")  # 401, header still attached
        self.assertIn(CSP_HEADER, response)

    def test_csp_allows_cloudinary_images(self):
        response = self.client.get("/api/auth/me/")
        policy = response[CSP_HEADER]
        self.assertIn("img-src", policy)
        self.assertIn("https://res.cloudinary.com", policy)
        self.assertIn("https://*.cloudinary.com", policy)

    def test_csp_allows_blob_and_data_images(self):
        response = self.client.get("/api/auth/me/")
        policy = response[CSP_HEADER]
        self.assertIn("blob:", policy)
        self.assertIn("data:", policy)

    @override_settings(CONTENT_SECURITY_POLICY="")
    def test_blank_policy_disables_header(self):
        response = self.client.get("/api/auth/me/")
        self.assertNotIn(CSP_HEADER, response)
