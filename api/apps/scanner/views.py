from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT
from apps.payments.permissions import IsPro
from apps.payments.serializers import ProRequiredResponseSerializer
from apps.payments.services import ScanQuotaExceeded, check_scan_quota
from apps.scanner.models import ScanEntry
from apps.scanner.serializers import (
    AvoidFoodsPageSerializer,
    AvoidFoodsQuerySerializer,
    ScanEntryCreateSerializer,
    ScanEntryResponseSerializer,
    ScanEntrySerializer,
)
from apps.scanner.services import (
    analyze_scan_image,
    avoid_foods_for_user,
    count_avoid_foods,
)


class ScanHistoryPagination(PageNumberPagination):
    page_size = 10


def _quota_exceeded_response():
    return Response(
        {
            "error": "Límite mensual alcanzado.",
            "detail": (
                f"Agotaste tus {FREE_MONTHLY_SCAN_LIMIT} escaneos del mes en el "
                "plan gratuito. Pasá a Pro para escaneos ilimitados."
            ),
        },
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )


class ScanAnalyzeView(APIView):
    throttle_classes = [*api_settings.DEFAULT_THROTTLE_CLASSES, ScopedRateThrottle]
    throttle_scope = "scan_analyze"

    @extend_schema(
        request=ScanEntryCreateSerializer,
        responses={201: ScanEntryResponseSerializer},
        summary="Analyze a food label image",
    )
    def post(self, request):
        # Monthly free-tier cap (Pro is unlimited). Fast pre-check for a clean
        # 429 before doing any work; the authoritative, atomic consume happens
        # in analyze_scan_image (reserve_scan_quota), which can also raise
        # ScanQuotaExceeded if a concurrent request took the last slot.
        try:
            check_scan_quota(request.user)
        except ScanQuotaExceeded:
            return _quota_exceeded_response()

        serializer = ScanEntryCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            scan_entry = analyze_scan_image(
                user=request.user,
                image_base64=serializer.validated_data["image_base64"],
                media_type=serializer.validated_data["media_type"],
                idempotency_key=serializer.validated_data.get("idempotency_key"),
            )
        except ScanQuotaExceeded:
            return _quota_exceeded_response()
        except ValueError as exc:
            return Response(
                {"error": "Imagen inválida.", "detail": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as exc:
            return Response(
                {"error": "Error al analizar la imagen.", "detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "data": ScanEntrySerializer(scan_entry).data,
                "message": "Scan analysis created.",
            },
            status=status.HTTP_201_CREATED,
        )


class ScanHistoryView(APIView):
    @extend_schema(
        responses={200: ScanEntrySerializer(many=True)},
        summary="List current user's scan history",
    )
    def get(self, request):
        queryset = ScanEntry.objects.filter(user=request.user)
        paginator = ScanHistoryPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = ScanEntrySerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class AvoidFoodsView(APIView):
    permission_classes = [IsAuthenticated, IsPro]

    @extend_schema(
        parameters=[
            AvoidFoodsQuerySerializer,
            OpenApiParameter("page", int, description="Page number."),
        ],
        responses={
            200: AvoidFoodsPageSerializer,
            400: None,
            403: ProRequiredResponseSerializer,
        },
        summary="List the scanned foods the user should avoid (Pro)",
    )
    def get(self, request):
        query = AvoidFoodsQuerySerializer(data=request.query_params)
        if not query.is_valid():
            return Response(
                {"error": "Filtro inválido.", "detail": query.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        paginator = ScanHistoryPagination()
        page = paginator.paginate_queryset(
            avoid_foods_for_user(request.user, **query.validated_data), request
        )
        response = paginator.get_paginated_response(
            ScanEntrySerializer(page, many=True).data
        )
        response.data["counts"] = count_avoid_foods(request.user)
        return response


class ScanEntryDetailView(APIView):
    serializer_class = ScanEntrySerializer

    @extend_schema(
        responses={200: ScanEntryResponseSerializer, 403: None, 404: None},
        summary="Get a scan entry detail",
    )
    def get(self, request, pk):
        entry = get_object_or_404(ScanEntry, pk=pk)
        if entry.user != request.user:
            return Response(
                {"error": "No autorizado.", "detail": "Este registro no te pertenece."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(
            {
                "data": ScanEntrySerializer(entry).data,
                "message": "Scan entry retrieved.",
            }
        )

    @extend_schema(
        responses={204: None, 403: None, 404: None},
        summary="Delete a scan entry",
    )
    def delete(self, request, pk):
        entry = get_object_or_404(ScanEntry, pk=pk)
        if entry.user != request.user:
            return Response(
                {"error": "No autorizado.", "detail": "Este registro no te pertenece."},
                status=status.HTTP_403_FORBIDDEN,
            )
        entry.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
