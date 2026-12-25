from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.diary.models import DailyHealthLog, DayLog, MealEntry
from apps.diary.serializers import (
    DailyHealthLogResponseSerializer,
    DailyHealthLogSerializer,
    DailyHealthLogWeekResponseSerializer,
    DayLogResponseSerializer,
    DayLogSerializer,
    DayMealCreateResponseSerializer,
    MealEntryResponseSerializer,
    MealEntrySerializer,
    MealEntryWriteSerializer,
    WeekSummaryResponseSerializer,
    WeekSummarySerializer,
    get_requested_date,
)
from apps.diary.services import (
    create_meal_entry_for_user,
    get_week_summary_for_user,
    save_health_log_for_user,
)


class DiaryAPIView(APIView):
    def handle_exception(self, exc):
        response = super().handle_exception(exc)
        if response is not None and not (
            isinstance(response.data, dict)
            and ("error" in response.data or "data" in response.data)
        ):
            response.data = {
                "error": "Request failed",
                "detail": response.data,
            }
        return response


class DayLogView(DiaryAPIView):
    @extend_schema(
        responses={200: DayLogResponseSerializer},
        summary="Get or create day log for a date",
    )
    def get(self, request):
        date = get_requested_date(request)
        day_log, _ = DayLog.objects.get_or_create(user=request.user, date=date)
        return Response(
            {"data": DayLogSerializer(day_log).data, "message": "Day log retrieved."}
        )

    @extend_schema(
        request=MealEntryWriteSerializer,
        responses={201: DayMealCreateResponseSerializer},
        summary="Add a meal entry to a day and return the updated day log",
    )
    def post(self, request):
        serializer = MealEntryWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        validated_data = dict(serializer.validated_data)
        idempotency_key = validated_data.pop("idempotency_key", None)
        # Date precedence: explicit body date, else ?date= query param, else today.
        if "date" not in validated_data:
            validated_data["date"] = get_requested_date(request)

        meal_entry = create_meal_entry_for_user(
            user=request.user,
            validated_data=validated_data,
            idempotency_key=idempotency_key,
        )
        return Response(
            {
                "data": {
                    "meal_entry": MealEntrySerializer(meal_entry).data,
                    "day_log": DayLogSerializer(meal_entry.day_log).data,
                },
                "message": "Meal entry added to day.",
            },
            status=status.HTTP_201_CREATED,
        )


class MealEntryCreateView(DiaryAPIView):
    @extend_schema(
        request=MealEntryWriteSerializer,
        responses={201: MealEntryResponseSerializer},
        summary="Create diary meal entry",
    )
    def post(self, request):
        serializer = MealEntryWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        validated_data = dict(serializer.validated_data)
        idempotency_key = validated_data.pop("idempotency_key", None)
        meal_entry = create_meal_entry_for_user(
            user=request.user,
            validated_data=validated_data,
            idempotency_key=idempotency_key,
        )
        return Response(
            {
                "data": MealEntrySerializer(meal_entry).data,
                "message": "Meal entry created.",
            },
            status=status.HTTP_201_CREATED,
        )


class MealEntryDetailView(DiaryAPIView):
    def _get_entry(self, request, pk):
        entry = get_object_or_404(MealEntry, pk=pk)
        if entry.day_log.user != request.user:
            return None, Response(
                {"error": "No autorizado.", "detail": "Este registro no te pertenece."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return entry, None

    @extend_schema(
        responses={200: MealEntryResponseSerializer},
        summary="Get diary meal entry",
    )
    def get(self, request, pk):
        entry, error = self._get_entry(request, pk)
        if error:
            return error
        return Response(
            {
                "data": MealEntrySerializer(entry).data,
                "message": "Meal entry retrieved.",
            }
        )

    @extend_schema(
        request=MealEntryWriteSerializer,
        responses={200: MealEntryResponseSerializer},
        summary="Update diary meal entry",
    )
    def patch(self, request, pk):
        entry, error = self._get_entry(request, pk)
        if error:
            return error
        serializer = MealEntryWriteSerializer(entry, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer.save()
        entry.refresh_from_db()
        return Response(
            {"data": MealEntrySerializer(entry).data, "message": "Meal entry updated."}
        )

    @extend_schema(
        responses={204: None},
        summary="Delete diary meal entry",
    )
    def delete(self, request, pk):
        entry, error = self._get_entry(request, pk)
        if error:
            return error
        entry.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WeekSummaryView(DiaryAPIView):
    @extend_schema(
        responses={200: WeekSummaryResponseSerializer},
        summary="Get last 7 days diary summary",
    )
    def get(self, request):
        data = WeekSummarySerializer(get_week_summary_for_user(user=request.user)).data
        return Response({"data": data, "message": "Week summary retrieved."})


class DailyHealthLogView(DiaryAPIView):
    serializer_class = DailyHealthLogSerializer

    @extend_schema(
        responses={200: DailyHealthLogResponseSerializer},
        summary="Get daily health log for a date",
    )
    def get(self, request):
        date = get_requested_date(request)
        log, _ = DailyHealthLog.objects.get_or_create(user=request.user, date=date)
        serializer = DailyHealthLogSerializer(log, context={"request": request})
        return Response({"data": serializer.data, "message": "Health log retrieved."})

    @extend_schema(
        request=DailyHealthLogSerializer,
        responses={
            200: DailyHealthLogResponseSerializer,
            201: DailyHealthLogResponseSerializer,
        },
        summary="Create or update daily health log",
    )
    def post(self, request):
        serializer = DailyHealthLogSerializer(
            data=request.data, context={"request": request}
        )
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        date = serializer.validated_data.pop("date", timezone.localdate())
        log, created = save_health_log_for_user(
            user=request.user,
            date=date,
            validated_data=serializer.validated_data,
        )
        out = DailyHealthLogSerializer(log, context={"request": request})
        return Response(
            {"data": out.data, "message": "Health log saved."},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class DailyHealthLogWeekView(DiaryAPIView):
    serializer_class = DailyHealthLogSerializer

    @extend_schema(
        responses={200: DailyHealthLogWeekResponseSerializer},
        summary="Get last 7 days health logs",
    )
    def get(self, request):
        from datetime import timedelta

        today = timezone.localdate()
        start_date = today - timedelta(days=6)

        logs_by_date = {
            log.date: log
            for log in DailyHealthLog.objects.filter(
                user=request.user, date__range=(start_date, today)
            )
        }

        days = []
        glucose_values = []
        for offset in range(7):
            current_date = start_date + timedelta(days=offset)
            log = logs_by_date.get(current_date)
            if log:
                entry = DailyHealthLogSerializer(log, context={"request": request}).data
                if log.glucose_mg_dl is not None:
                    glucose_values.append(float(log.glucose_mg_dl))
            else:
                entry = {
                    "id": None,
                    "date": str(current_date),
                    "skin_status": None,
                    "glucose_mg_dl": None,
                    "energy_level": None,
                    "notes": "",
                    "created_at": None,
                    "updated_at": None,
                }
                if request.user.is_diabetica:
                    from collections import OrderedDict

                    reordered = OrderedDict()
                    reordered["glucose_mg_dl"] = None
                    for k, v in entry.items():
                        if k != "glucose_mg_dl":
                            reordered[k] = v
                    entry = reordered
            days.append(entry)

        response_data = {"days": days}
        if request.user.is_diabetica:
            response_data["avg_glucose"] = (
                round(sum(glucose_values) / len(glucose_values), 1)
                if glucose_values
                else None
            )

        return Response({"data": response_data, "message": "Health week retrieved."})
