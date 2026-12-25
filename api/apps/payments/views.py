import logging

import stripe
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.payments.serializers import (
    CheckoutRequestSerializer,
    CheckoutResponseSerializer,
    PaymentErrorResponseSerializer,
    SubscriptionResponseSerializer,
    SubscriptionSerializer,
)
from apps.payments.services import (
    AlreadyPro,
    SubscriptionNotManageable,
    create_stripe_checkout,
    get_subscription,
    process_stripe_webhook,
    reset_scan_period_if_needed,
    set_subscription_renewal,
    verify_and_parse_stripe_event,
)

logger = logging.getLogger("apps.payments.services")


_CHECKOUT_SCHEMA = {
    "request": CheckoutRequestSerializer,
    "responses": {
        200: CheckoutResponseSerializer,
        400: PaymentErrorResponseSerializer,
        409: PaymentErrorResponseSerializer,
        502: PaymentErrorResponseSerializer,
    },
}


class _CheckoutView(APIView):
    """Shared checkout flow; subclasses plug in the provider's service fn."""

    checkout_fn = None
    provider = ""

    def post(self, request):
        serializer = CheckoutRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Datos inválidos.", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            checkout_url = self.checkout_fn(
                user=request.user, plan=serializer.validated_data["plan"]
            )
        except AlreadyPro:
            return Response(
                {
                    "error": "Ya tienes OKroot Pro.",
                    "detail": "Tu plan Pro está activo: no necesitas pagar de nuevo.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        except Exception as exc:
            logger.error(
                "payments.checkout.%s.failed user=%s error=%s",
                self.provider,
                request.user.pk,
                exc,
            )
            return Response(
                {
                    "error": "No se pudo iniciar el checkout.",
                    "detail": "El proveedor de pagos no está disponible.",
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return Response(
            {"data": {"checkout_url": checkout_url}, "message": "Checkout creado."}
        )


class StripeCheckoutView(_CheckoutView):
    provider = "stripe"
    checkout_fn = staticmethod(create_stripe_checkout)

    @extend_schema(summary="Create a Stripe Pro checkout", **_CHECKOUT_SCHEMA)
    def post(self, request):
        return super().post(request)


class StripeWebhookView(APIView):
    """Stripe events. Public; verified by the endpoint signing secret."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        summary="Stripe webhook",
        request=None,
        responses={200: None, 400: None, 500: None},
    )
    def post(self, request):
        event = verify_and_parse_stripe_event(
            payload=request.body,
            sig_header=request.headers.get("stripe-signature"),
        )
        if event is None:
            return Response(
                {"error": "Firma inválida."}, status=status.HTTP_400_BAD_REQUEST
            )

        event_type = event.get("type") if isinstance(event, dict) else event["type"]
        logger.info("payments.webhook.stripe.received event=%s", event_type)
        try:
            process_stripe_webhook(event=event)
        except Exception:
            logger.exception(
                "payments.webhook.stripe.process_error event=%s", event_type
            )
            # Stripe retries for up to three days on anything but a 2xx.
            return Response(
                {
                    "error": "No se pudo procesar el evento.",
                    "detail": "Stripe lo enviará de nuevo.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response({"received": True}, status=status.HTTP_200_OK)


class SubscriptionView(APIView):
    @extend_schema(
        summary="Get current user's subscription",
        responses={200: SubscriptionResponseSerializer},
    )
    def get(self, request):
        return _subscription_response(
            get_subscription(request.user), "Suscripción obtenida."
        )


def _subscription_response(subscription, message):
    # Roll the monthly counter over before reporting remaining quota.
    reset_scan_period_if_needed(subscription)
    return Response(
        {"data": SubscriptionSerializer(subscription).data, "message": message}
    )


_RENEWAL_SCHEMA = {
    "request": None,
    "responses": {
        200: SubscriptionResponseSerializer,
        409: PaymentErrorResponseSerializer,
        502: PaymentErrorResponseSerializer,
    },
}


class _SubscriptionRenewalView(APIView):
    cancel = None
    message = ""

    def post(self, request):
        try:
            subscription = set_subscription_renewal(request.user, cancel=self.cancel)
        except SubscriptionNotManageable:
            return Response(
                {
                    "error": "No hay una suscripción que gestionar.",
                    "detail": "Tu cuenta no tiene un plan Pro activo pagado en la app.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        except stripe.StripeError as exc:
            logger.error(
                "payments.subscription.renewal_failed user=%s cancel=%s error=%s",
                request.user.pk,
                self.cancel,
                type(exc).__name__,
            )
            return Response(
                {
                    "error": "No se pudo actualizar tu suscripción.",
                    "detail": (
                        "El proveedor de pagos no está disponible. Intenta de nuevo."
                    ),
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return _subscription_response(subscription, self.message)


class SubscriptionCancelView(_SubscriptionRenewalView):
    cancel = True
    message = "Renovación cancelada."

    @extend_schema(
        summary="Cancel the Pro renewal at the end of the period", **_RENEWAL_SCHEMA
    )
    def post(self, request):
        return super().post(request)


class SubscriptionResumeView(_SubscriptionRenewalView):
    cancel = False
    message = "Renovación reanudada."

    @extend_schema(summary="Resume a cancelled Pro renewal", **_RENEWAL_SCHEMA)
    def post(self, request):
        return super().post(request)
