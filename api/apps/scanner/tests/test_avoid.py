from rest_framework import status
from rest_framework.test import APITestCase

from apps.payments.services import activate_pro
from apps.scanner.models import ScanEntry
from apps.users.models import User

URL = "/api/scanner/avoid/"


class AvoidFoodsViewTests(APITestCase):
    def setUp(self):
        self.user = self._user("avoid@test.com")
        activate_pro(
            user=self.user, payment_method="stripe", external_subscription_id="sub_1"
        )
        self.client.force_authenticate(user=self.user)

    def _user(self, email):
        return User.objects.create_user(email=email, name="A", password="testpass123")

    def _scan(self, name, verdict, user=None, **fields):
        return ScanEntry.objects.create(
            user=user or self.user,
            product_name=name,
            verdict=verdict,
            analysis_text="x",
            **fields,
        )

    def _names(self, **params):
        response = self.client.get(URL, params)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return [row["product_name"] for row in response.data["results"]]

    def test_lists_only_no_and_caution_of_the_user_newest_first(self):
        self._scan("Pan", "no")
        self._scan("Salsa", "caution")
        for verdict in ("ok", "unknown", "needs_complement"):
            self._scan(verdict, verdict)
        self._scan("Ajeno", "no", user=self._user("other@test.com"))
        response = self.client.get(URL)
        self.assertEqual(
            set(response.data), {"count", "next", "previous", "results", "counts"}
        )
        self.assertEqual(self._names(), ["Salsa", "Pan"])
        self.assertEqual(response.data["counts"], {"all": 2, "no": 1, "caution": 1})

    def test_counts_ignore_verdict_and_search(self):
        self._scan("Pan", "no")
        self._scan("Salsa", "caution")
        for params in ({"verdict": "no"}, {"search": "nada"}):
            data = self.client.get(URL, params).data
            self.assertEqual(data["counts"], {"all": 2, "no": 1, "caution": 1})
        self.assertEqual(data["count"], 0)
        self.assertEqual(self._names(verdict="no"), ["Pan"])

    def test_search_covers_brand_ingredients_and_conditions(self):
        self._scan("Pan", "no", brand="Bimbo", hidden_ingredients=["Almidón de trigo"])
        self._scan("Salsa", "caution", triggered_conditions=["lactose"])
        for search, expected in (
            ("PAN", ["Pan"]),
            ("bimb", ["Pan"]),
            ("almidón", ["Pan"]),
            ("lactose", ["Salsa"]),
            ("%", []),
        ):
            self.assertEqual(self._names(search=search), expected, search)
        self.assertEqual(self._names(search="pan", verdict="caution"), [])

    def test_pages_of_ten_with_a_constant_number_of_queries(self):
        for index in range(12):
            self._scan(f"P{index}", "no")
        # Subscription, count, page and totals.
        with self.assertNumQueries(4):
            data = self.client.get(URL).data
        self.assertEqual((data["count"], len(data["results"])), (12, 10))
        self.assertIsNotNone(data["next"])
        self.assertEqual(len(self._names(page=2)), 2)
        self.assertEqual(
            self.client.get(URL, {"page": 9}).status_code, status.HTTP_404_NOT_FOUND
        )

    def test_invalid_verdict_400(self):
        for verdict in ("ok", "otro"):
            response = self.client.get(URL, {"verdict": verdict})
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("verdict", response.data["detail"])

    def test_free_account_403_and_anonymous_401(self):
        self.client.force_authenticate(user=self._user("free@test.com"))
        response = self.client.get(URL)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.json()["code"], "pro_required")
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(URL).status_code, status.HTTP_401_UNAUTHORIZED)
