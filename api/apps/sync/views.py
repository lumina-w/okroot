from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.sync.serializers import (
    BatchSyncRequestSerializer,
    BatchSyncResponseSerializer,
)
from apps.sync.services import process_batch


class BatchSyncView(APIView):
    """
    POST /api/sync/batch/

    Drain the frontend's offline operation queue. Each entry is keyed by a
    client-generated UUID (``idempotency_key``); replays return the original
    entity instead of duplicating. JWT failures short-circuit before the
    handler runs, returning 401 so the client can re-authenticate.
    """

    serializer_class = BatchSyncRequestSerializer

    @extend_schema(
        request=BatchSyncRequestSerializer,
        responses={200: BatchSyncResponseSerializer, 400: None, 401: None},
        summary="Drain offline operation queue (idempotent, FIFO).",
    )
    def post(self, request):
        serializer = BatchSyncRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        result = process_batch(
            user=request.user,
            operations=serializer.validated_data["operations"],
        )
        return Response(
            {"data": result, "message": "Sync batch processed."},
            status=status.HTTP_200_OK,
        )
