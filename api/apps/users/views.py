from django.contrib.auth import authenticate
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import (  # noqa: F401 — re-exported for urls
    TokenRefreshView,
)

from apps.users.models import UserTrigger
from apps.users.serializers import (
    AccountDeletionResponseSerializer,
    AppleAuthSerializer,
    ChangePasswordSerializer,
    DeleteAccountSerializer,
    EmailConfirmationSerializer,
    EmptyDataResponseSerializer,
    ErrorResponseSerializer,
    GoogleAuthSerializer,
    LoginSerializer,
    LogoutSerializer,
    OnboardingSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    ResendConfirmationResponseSerializer,
    SetPasswordSerializer,
    TokenResponseSerializer,
    UserProfileResponseSerializer,
    UserProfileSerializer,
    UserTriggerListResponseSerializer,
    UserTriggerResponseSerializer,
    UserTriggerSerializer,
)
from apps.users.services import (
    AccountDeletionError,
    AccountDeletionUnavailable,
    AppleAuthenticationError,
    AppleAuthenticationUnavailable,
    EmailDeliveryError,
    GoogleAuthenticationError,
    GoogleAuthenticationUnavailable,
    PasswordAlreadySet,
    authenticate_apple_user,
    authenticate_google_user,
    build_android_asset_links,
    build_apple_app_site_association,
    cancel_account_deletion,
    confirm_email,
    confirm_password_reset,
    request_account_deletion,
    request_password_reset,
    resend_email_confirmation,
    set_initial_password,
    try_send_email_confirmation,
)
from apps.users.utils import calculate_calorie_target, calculate_tdee


def _token_response(user):
    # Every sign-in path (password, Google, Apple) lands here, so this is
    # where a pending account deletion is cancelled.
    reactivated = cancel_account_deletion(user)
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "user": UserProfileSerializer(user).data,
        "account_reactivated": reactivated,
    }


class ConfirmationEmailThrottle(UserRateThrottle):
    """Confirmation emails one account may trigger, by resend or email change.

    The address is chosen by the user, so without it an account could be used
    to flood somebody else's inbox.
    """

    scope = "confirmation_email"


class RegisterView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=RegisterSerializer,
        responses={201: TokenResponseSerializer, 400: ErrorResponseSerializer},
        summary="Register a new user",
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Registration failed", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = serializer.save()
        try_send_email_confirmation(user=user)
        return Response(_token_response(user), status=status.HTTP_201_CREATED)


class ConfirmEmailView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=EmailConfirmationSerializer,
        responses={200: EmptyDataResponseSerializer, 400: ErrorResponseSerializer},
        summary="Confirm a user's email address with a token",
    )
    def post(self, request):
        serializer = EmailConfirmationSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        data = serializer.validated_data
        user = confirm_email(uidb64=data["uid"], token=data["token"])
        if user is None:
            return Response(
                {
                    "error": "Invalid or expired token",
                    "detail": "El link de confirmación no es válido o expiró.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"data": None, "message": "Email confirmed successfully."})


class ResendConfirmationView(APIView):
    throttle_classes = [
        *api_settings.DEFAULT_THROTTLE_CLASSES,
        ConfirmationEmailThrottle,
    ]

    @extend_schema(
        request=None,
        responses={
            200: ResendConfirmationResponseSerializer,
            401: ErrorResponseSerializer,
            502: ErrorResponseSerializer,
        },
        summary="Send the email confirmation link again",
    )
    def post(self, request):
        try:
            sent = resend_email_confirmation(user=request.user)
        except EmailDeliveryError:
            return Response(
                {
                    "error": "Email not sent",
                    "detail": "No pudimos enviar el correo. Intenta de nuevo en unos minutos.",
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )
        message = "Confirmation email sent." if sent else "Email already verified."
        return Response({"data": {"sent": sent}, "message": message})


class LoginView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=LoginSerializer,
        responses={
            200: TokenResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
        },
        summary="Log in with email and password",
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid request", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        email = serializer.validated_data["email"]
        password = serializer.validated_data["password"]
        user = authenticate(request, email=email, password=password)
        if not user:
            return Response(
                {
                    "error": "Invalid credentials",
                    "detail": "Email or password is incorrect.",
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )
        return Response(_token_response(user))


class GoogleAuthView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=GoogleAuthSerializer,
        responses={
            200: TokenResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
            503: ErrorResponseSerializer,
        },
        summary="Log in or register with a Google ID token",
    )
    def post(self, request):
        serializer = GoogleAuthSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid request", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            user = authenticate_google_user(
                credential=serializer.validated_data["credential"]
            )
        except GoogleAuthenticationUnavailable as exc:
            return Response(
                {"error": "Google authentication failed", "detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except GoogleAuthenticationError as exc:
            return Response(
                {"error": "Google authentication failed", "detail": str(exc)},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        return Response(_token_response(user))


class AppleAuthView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=AppleAuthSerializer,
        responses={
            200: TokenResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
            503: ErrorResponseSerializer,
        },
        summary="Log in or register with a Sign in with Apple identity token",
    )
    def post(self, request):
        serializer = AppleAuthSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid request", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            user = authenticate_apple_user(**serializer.validated_data)
        except AppleAuthenticationUnavailable as exc:
            return Response(
                {"error": "Apple authentication failed", "detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except AppleAuthenticationError as exc:
            return Response(
                {"error": "Apple authentication failed", "detail": str(exc)},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        return Response(_token_response(user))


def _well_known_json(payload):
    # These files are read by Apple and Google crawlers, which expect the raw
    # document, so they skip the {"data": ...} envelope.
    if payload is None:
        raise Http404
    return JsonResponse(payload, safe=False)


def apple_app_site_association_view(request):
    return _well_known_json(build_apple_app_site_association())


def android_asset_links_view(request):
    return _well_known_json(build_android_asset_links())


class LogoutView(APIView):
    @extend_schema(
        request=LogoutSerializer,
        responses={200: EmptyDataResponseSerializer, 400: ErrorResponseSerializer},
        summary="Log out and blacklist refresh token",
    )
    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {
                    "error": "Refresh token required",
                    "detail": "Provide 'refresh' in request body.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except TokenError as e:
            return Response(
                {"error": "Invalid token", "detail": str(e)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"data": None, "message": "Logged out successfully."})


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=PasswordResetRequestSerializer,
        responses={200: EmptyDataResponseSerializer, 400: ErrorResponseSerializer},
        summary="Request a password reset email",
    )
    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid request", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request_password_reset(email=serializer.validated_data["email"])
        # Always 200, regardless of whether the email exists, to avoid
        # leaking which addresses have accounts.
        return Response(
            {
                "data": None,
                "message": (
                    "If an account exists for that email, a reset link has been sent."
                ),
            }
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=PasswordResetConfirmSerializer,
        responses={200: EmptyDataResponseSerializer, 400: ErrorResponseSerializer},
        summary="Confirm a password reset with a token",
    )
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        data = serializer.validated_data
        user = confirm_password_reset(
            uidb64=data["uid"],
            token=data["token"],
            new_password=data["new_password"],
        )
        if user is None:
            return Response(
                {
                    "error": "Invalid or expired token",
                    "detail": "El link de restablecimiento no es válido o expiró.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"data": None, "message": "Password reset successful."})


class SetPasswordView(APIView):
    @extend_schema(
        request=SetPasswordSerializer,
        responses={
            200: UserProfileResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
            409: ErrorResponseSerializer,
        },
        summary="Set the first password of a Google/Apple account",
    )
    def post(self, request):
        serializer = SetPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            user = set_initial_password(
                user=request.user, password=serializer.validated_data["password"]
            )
        except PasswordAlreadySet as exc:
            return Response(
                {"error": "Password already set", "detail": str(exc)},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(
            {"data": UserProfileSerializer(user).data, "message": "Password set."}
        )


class ChangePasswordView(APIView):
    @extend_schema(
        request=ChangePasswordSerializer,
        responses={
            200: UserProfileResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
        },
        summary="Change the authenticated user's password",
    )
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = request.user
        current_password = serializer.validated_data["current_password"]
        if not user.has_usable_password() or not user.check_password(current_password):
            return Response(
                {
                    "error": "Invalid password",
                    "detail": "La contraseña actual es incorrecta.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response(
            {
                "data": UserProfileSerializer(user).data,
                "message": "Contraseña actualizada.",
            }
        )


class DeleteAccountView(APIView):
    @extend_schema(
        request=DeleteAccountSerializer,
        responses={
            202: AccountDeletionResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
            403: ErrorResponseSerializer,
            503: ErrorResponseSerializer,
        },
        summary="Schedule the current account for deletion",
    )
    def post(self, request):
        serializer = DeleteAccountSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            scheduled_for = request_account_deletion(
                user=request.user, password=serializer.validated_data["password"]
            )
        except AccountDeletionUnavailable as exc:
            return Response(
                {"error": "Account deletion failed", "detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except AccountDeletionError as exc:
            return Response(
                {"error": "Invalid password", "detail": str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(
            {
                "data": {"deletion_scheduled_for": scheduled_for},
                "message": "Account scheduled for deletion.",
            },
            status=status.HTTP_202_ACCEPTED,
        )


class MeView(APIView):
    @extend_schema(
        responses={200: UserProfileResponseSerializer, 401: ErrorResponseSerializer},
        summary="Get current user profile",
    )
    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response({"data": serializer.data, "message": "User profile retrieved."})


class ProfileUpdateView(APIView):
    @extend_schema(
        request=ProfileUpdateSerializer,
        responses={
            200: UserProfileResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
        },
        summary="Update current user profile",
    )
    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        previous_email = request.user.email
        user = serializer.save()
        # Past the limit the change still goes through, just without an email.
        if (
            user.email.lower() != previous_email.lower()
            and ConfirmationEmailThrottle().allow_request(request, self)
        ):
            try_send_email_confirmation(user=user)
        return Response(
            {
                "data": UserProfileSerializer(user).data,
                "message": "Profile updated successfully.",
            }
        )


class UserTriggerListCreateView(APIView):
    serializer_class = UserTriggerSerializer

    @extend_schema(
        responses={200: UserTriggerListResponseSerializer},
        summary="List current user triggers",
    )
    def get(self, request):
        triggers = UserTrigger.objects.filter(user=request.user)
        return Response(
            {
                "data": UserTriggerSerializer(
                    triggers, many=True, context={"request": request}
                ).data,
                "message": "Triggers retrieved.",
            }
        )

    @extend_schema(
        request=UserTriggerSerializer,
        responses={
            201: UserTriggerResponseSerializer,
            400: ErrorResponseSerializer,
        },
        summary="Create a user trigger",
    )
    def post(self, request):
        serializer = UserTriggerSerializer(
            data=request.data, context={"request": request}
        )
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer.save()
        return Response(
            {"data": serializer.data, "message": "Trigger created."},
            status=status.HTTP_201_CREATED,
        )


class UserTriggerDeleteView(APIView):
    serializer_class = UserTriggerSerializer

    @extend_schema(
        responses={204: None, 404: ErrorResponseSerializer},
        summary="Delete a user trigger",
    )
    def delete(self, request, pk):
        trigger = get_object_or_404(UserTrigger, pk=pk, user=request.user)
        trigger.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OnboardingView(APIView):
    @extend_schema(
        request=OnboardingSerializer,
        responses={
            200: UserProfileResponseSerializer,
            400: ErrorResponseSerializer,
            401: ErrorResponseSerializer,
        },
        summary="Complete nutritional onboarding",
    )
    def post(self, request):
        serializer = OnboardingSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid data", "detail": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )
        data = serializer.validated_data
        user = request.user

        for field, value in data.items():
            setattr(user, field, value)

        user.tdee_kcal = calculate_tdee(
            user.weight_kg,
            user.height_cm,
            user.age,
            user.activity_level,
        )
        user.daily_calorie_target = calculate_calorie_target(
            user.tdee_kcal, user.fit_goal
        )
        user.onboarding_complete = True
        user.save()

        return Response(
            {
                "data": UserProfileSerializer(user).data,
                "message": "Onboarding complete.",
            }
        )
