from rest_framework import status
from rest_framework.test import APITestCase

from apps.market.models import BaseFood, MarketItem, WeeklyMarket
from apps.users.models import User


class MarketEndpointTest(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="v@example.com", name="V", password="x"
        )
        self.other = User.objects.create_user(
            email="o@example.com", name="O", password="x"
        )
        BaseFood.objects.create(
            name="Pollo",
            category=BaseFood.CATEGORY_PROTEIN,
            default_unit="kg",
        )
        BaseFood.objects.create(
            name="Espinaca",
            category=BaseFood.CATEGORY_VEGETABLE,
            default_unit="atado",
            is_active=False,
        )

    def test_unauthenticated_list_returns_401(self):
        resp = self.client.get("/api/market/")
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED

    def test_list_creates_market_with_base_items(self):
        self.client.force_authenticate(user=self.user)
        resp = self.client.get("/api/market/")
        assert resp.status_code == status.HTTP_200_OK
        data = resp.data["data"]
        assert data["week_start"] is not None
        names = [it["name"] for it in data["items"]]
        assert "Pollo" in names
        # inactive base food excluded
        assert "Espinaca" not in names

    def test_base_catalog_only_active(self):
        self.client.force_authenticate(user=self.user)
        resp = self.client.get("/api/market/base/")
        assert resp.status_code == status.HTTP_200_OK
        names = [f["name"] for f in resp.data["data"]]
        assert "Pollo" in names
        assert "Espinaca" not in names

    def test_base_catalog_is_filtered_by_user_conditions(self):
        BaseFood.objects.create(
            name="Pan común",
            category=BaseFood.CATEGORY_GRAIN,
            default_unit="kg",
            is_sin_tacc=False,
            is_sin_lactosa=True,
        )
        BaseFood.objects.create(
            name="Arepa",
            category=BaseFood.CATEGORY_GRAIN,
            default_unit="kg",
            is_sin_tacc=True,
            is_sin_lactosa=True,
        )
        self.client.force_authenticate(user=self.user)
        names = {f["name"] for f in self.client.get("/api/market/base/").data["data"]}
        assert {"Pan común", "Arepa"} <= names

        self.user.is_celiaca = True
        self.user.save()
        names = {f["name"] for f in self.client.get("/api/market/base/").data["data"]}
        assert "Arepa" in names
        assert "Pan común" not in names

    def test_regenerate_force_wipes_custom(self):
        self.client.force_authenticate(user=self.user)
        self.client.get("/api/market/")
        market = WeeklyMarket.objects.get(user=self.user)
        MarketItem.objects.create(
            market=market, name="X", source=MarketItem.SOURCE_CUSTOM
        )
        resp = self.client.post(
            "/api/market/regenerate/", {"force": True}, format="json"
        )
        assert resp.status_code in (
            status.HTTP_200_OK,
            status.HTTP_201_CREATED,
        )
        assert not market.items.filter(name="X").exists()

    def test_create_custom_item_assigns_source_custom(self):
        self.client.force_authenticate(user=self.user)
        resp = self.client.post(
            "/api/market/items/",
            {"name": "Palta", "quantity": "2.00", "unit": "unidad"},
            format="json",
        )
        assert resp.status_code == status.HTTP_201_CREATED, resp.data
        assert resp.data["data"]["source"] == MarketItem.SOURCE_CUSTOM
        assert resp.data["data"]["name"] == "Palta"

    def test_create_item_requires_name(self):
        self.client.force_authenticate(user=self.user)
        resp = self.client.post(
            "/api/market/items/", {"quantity": "1.00"}, format="json"
        )
        assert resp.status_code == status.HTTP_400_BAD_REQUEST

    def test_patch_marks_purchased(self):
        self.client.force_authenticate(user=self.user)
        self.client.get("/api/market/")
        market = WeeklyMarket.objects.get(user=self.user)
        item = MarketItem.objects.create(
            market=market, name="Avena", source=MarketItem.SOURCE_CUSTOM
        )
        resp = self.client.patch(
            f"/api/market/items/{item.id}/",
            {"is_purchased": True},
            format="json",
        )
        assert resp.status_code == status.HTTP_200_OK, resp.data
        item.refresh_from_db()
        assert item.is_purchased is True

    def test_delete_item(self):
        self.client.force_authenticate(user=self.user)
        self.client.get("/api/market/")
        market = WeeklyMarket.objects.get(user=self.user)
        item = MarketItem.objects.create(
            market=market, name="Avena", source=MarketItem.SOURCE_CUSTOM
        )
        resp = self.client.delete(f"/api/market/items/{item.id}/")
        assert resp.status_code == status.HTTP_204_NO_CONTENT
        assert not MarketItem.objects.filter(id=item.id).exists()

    def test_cannot_modify_other_users_item(self):
        self.client.force_authenticate(user=self.other)
        self.client.get("/api/market/")
        other_market = WeeklyMarket.objects.get(user=self.other)
        item = MarketItem.objects.create(
            market=other_market, name="Avena", source=MarketItem.SOURCE_CUSTOM
        )

        self.client.force_authenticate(user=self.user)
        resp = self.client.patch(
            f"/api/market/items/{item.id}/",
            {"is_purchased": True},
            format="json",
        )
        assert resp.status_code == status.HTTP_404_NOT_FOUND
        del_resp = self.client.delete(f"/api/market/items/{item.id}/")
        assert del_resp.status_code == status.HTTP_404_NOT_FOUND
