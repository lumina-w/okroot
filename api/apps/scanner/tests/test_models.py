from django.test import TestCase

from apps.scanner.models import ScanEntry
from apps.users.models import User


class ScanEntryModelTest(TestCase):
    def test_model_creation(self):
        user = User.objects.create_user(
            email="scanner@example.com",
            name="Scanner User",
            password="testpass123",
        )

        scan_entry = ScanEntry.objects.create(
            user=user,
            product_name="Yogurt",
            verdict=ScanEntry.VERDICT_UNKNOWN,
            analysis_text="Pending AI analysis",
            thumbnail_url="https://example.com/thumb.jpg",
        )

        self.assertEqual(scan_entry.user, user)
        self.assertEqual(scan_entry.product_name, "Yogurt")
        self.assertEqual(scan_entry.verdict, ScanEntry.VERDICT_UNKNOWN)
        self.assertEqual(scan_entry.analysis_text, "Pending AI analysis")
        self.assertEqual(scan_entry.thumbnail_url, "https://example.com/thumb.jpg")
        self.assertIsNotNone(scan_entry.created_at)
        self.assertEqual(str(scan_entry), "Yogurt (unknown)")
