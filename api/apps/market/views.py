from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.market.models import MarketItem
from apps.market.serializers import (
    BaseFoodListResponseSerializer,
    BaseFoodSerializer,
    MarketItemResponseSerializer,
    MarketItemSerializer,
    MarketItemWriteSerializer,
    WeeklyMarketResponseSerializer,
    WeeklyMarketSerializer,
)
from apps.market.services import (
    base_foods_for_user,
    get_market_item_for_user,
    get_week_start,
    regenerate_weekly_market,
)
from apps.payments.permissions import IsPro
from apps.payments.serializers import ProRequiredResponseSerializer

_PRO_ONLY = {403: ProRequiredResponseSerializer}


@extend_schema_view(
    list=extend_schema(responses={200: WeeklyMarketResponseSerializer, **_PRO_ONLY}),
)
class MarketViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsPro]
    serializer_class = WeeklyMarketSerializer

    def list(self, request):
        market = regenerate_weekly_market(request.user, force=False)
        serializer = WeeklyMarketSerializer(market)
        return Response(
            {"data": serializer.data, "message": "Weekly market retrieved."},
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        request=None, responses={200: WeeklyMarketResponseSerializer, **_PRO_ONLY}
    )
    @action(detail=False, methods=["post"])
    def regenerate(self, request):
        force = bool(request.data.get("force", False))
        existed = request.user.weekly_markets.filter(
            week_start=get_week_start()
        ).exists()
        market = regenerate_weekly_market(request.user, force=force)
        serializer = WeeklyMarketSerializer(market)
        return Response(
            {"data": serializer.data, "message": "Weekly market regenerated."},
            status=status.HTTP_200_OK if existed else status.HTTP_201_CREATED,
        )

    @extend_schema(responses={200: BaseFoodListResponseSerializer, **_PRO_ONLY})
    @action(detail=False, methods=["get"])
    def base(self, request):
        foods = base_foods_for_user(request.user)
        serializer = BaseFoodSerializer(foods, many=True)
        return Response(
            {"data": serializer.data, "message": "Base food catalog retrieved."},
            status=status.HTTP_200_OK,
        )


@extend_schema_view(
    create=extend_schema(
        request=MarketItemWriteSerializer,
        responses={201: MarketItemResponseSerializer, **_PRO_ONLY},
    ),
    update=extend_schema(
        request=MarketItemWriteSerializer,
        responses={200: MarketItemResponseSerializer, **_PRO_ONLY},
    ),
    partial_update=extend_schema(
        request=MarketItemWriteSerializer,
        responses={200: MarketItemResponseSerializer, **_PRO_ONLY},
    ),
    destroy=extend_schema(responses={204: None, **_PRO_ONLY}),
)
class MarketItemViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsPro]
    serializer_class = MarketItemSerializer

    def _get_item_or_404(self, request, pk):
        return get_market_item_for_user(user=request.user, item_id=pk)

    def create(self, request):
        market = regenerate_weekly_market(request.user, force=False)
        serializer = MarketItemWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        item = MarketItem.objects.create(
            market=market,
            source=MarketItem.SOURCE_CUSTOM,
            **serializer.validated_data,
        )
        return Response(
            {"data": MarketItemSerializer(item).data, "message": "Item added."},
            status=status.HTTP_201_CREATED,
        )

    def partial_update(self, request, pk=None):
        return self._update(request, pk, partial=True)

    def update(self, request, pk=None):
        return self._update(request, pk, partial=False)

    def _update(self, request, pk, partial):
        item = self._get_item_or_404(request, pk)
        if item is None:
            return Response(
                {"error": "Not found", "detail": "Item not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        serializer = MarketItemWriteSerializer(item, data=request.data, partial=partial)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer.save()
        return Response(
            {
                "data": MarketItemSerializer(item).data,
                "message": "Item updated.",
            },
            status=status.HTTP_200_OK,
        )

    def destroy(self, request, pk=None):
        item = self._get_item_or_404(request, pk)
        if item is None:
            return Response(
                {"error": "Not found", "detail": "Item not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
