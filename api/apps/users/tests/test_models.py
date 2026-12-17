from django.test import TestCase

from apps.users.models import User


class UserModelTest(TestCase):
    def test_create_user(self):
        user = User.objects.create_user(
            email="test@example.com",
            name="Test User",
            password="testpass123",
        )
        self.assertEqual(user.email, "test@example.com")
        self.assertEqual(user.name, "Test User")
        self.assertTrue(user.check_password("testpass123"))
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertTrue(user.is_active)

    def test_create_superuser(self):
        user = User.objects.create_superuser(
            email="admin@example.com",
            name="Admin",
            password="adminpass123",
        )
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)

    def test_email_required(self):
        with self.assertRaises(ValueError):
            User.objects.create_user(email="", name="Test", password="testpass123")

    def test_email_normalized(self):
        user = User.objects.create_user(
            email="Test@EXAMPLE.COM",
            name="Test",
            password="testpass123",
        )
        self.assertEqual(user.email, "Test@example.com")

    def test_str(self):
        user = User.objects.create_user(
            email="str@example.com",
            name="Str Test",
            password="testpass123",
        )
        self.assertEqual(str(user), "str@example.com")

    def test_default_conditions_false(self):
        user = User.objects.create_user(
            email="defaults@example.com",
            name="Defaults",
            password="testpass123",
        )
        self.assertFalse(user.is_celiaca)
        self.assertFalse(user.is_diabetica)
        self.assertFalse(user.is_lactosa)
        self.assertFalse(user.is_pro)
        self.assertFalse(user.onboarding_complete)
