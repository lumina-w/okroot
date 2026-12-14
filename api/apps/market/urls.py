from django.urls import path

from apps.market.views import MarketItemViewSet, MarketViewSet

market_list = MarketViewSet.as_view({"get": "list"})
market_regenerate = MarketViewSet.as_view({"post": "regenerate"})
market_base = MarketViewSet.as_view({"get": "base"})

items_create = MarketItemViewSet.as_view({"post": "create"})
items_detail = MarketItemViewSet.as_view(
    {
        "put": "update",
        "patch": "partial_update",
        "delete": "destroy",
    }
)

urlpatterns = [
    path("", market_list, name="market-list"),
    path("regenerate/", market_regenerate, name="market-regenerate"),
    path("base/", market_base, name="market-base"),
    path("items/", items_create, name="market-items"),
    path("items/<int:pk>/", items_detail, name="market-item-detail"),
]
