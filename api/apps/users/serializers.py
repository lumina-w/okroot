import base64
import io
import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import extend_schema_field
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers
from rest_framework.validators import UniqueTogetherValidator

from apps.payments.constants import FREE_MONTHLY_SCAN_LIMIT
from apps.users.models import User, UserTrigger
from apps.users.utils import (
    calculate_calorie_target,
    calculate_tdee,
    macro_targets_for_user,
)

MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB
_AVATAR_DATA_URI_RE = re.compile(
    r"^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$",
    re.IGNORECASE,
)
_ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ["email", "name", "password"]

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            email=validated_data["email"],
            name=validated_data["name"],
            password=validated_data["password"],
        )


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField()


class GoogleAuthSerializer(serializers.Serializer):
    credential = serializers.CharField(trim_whitespace=True)


class AppleAuthSerializer(serializers.Serializer):
    identity_token = serializers.CharField(trim_whitespace=True)
    nonce = serializers.CharField(trim_whitespace=True, max_length=256)
    # Apple sends the user's name only on the first authorization, to the
    # client, never inside the token.
    name = serializers.CharField(
        required=False, allow_blank=True, max_length=150, default=""
    )
    # One-time code from the native flow. The backend exchanges it for a
    # refresh token so the grant can be revoked when the account is deleted.
    authorization_code = serializers.CharField(
        required=False, allow_blank=True, max_length=2048, default=""
    )


class MacroTargetsSerializer(serializers.Serializer):
    protein_g = serializers.IntegerField()
    carbs_g = serializers.IntegerField()
    fat_g = serializers.IntegerField()


class UserProfileSerializer(serializers.ModelSerializer):
    macro_targets = serializers.SerializerMethodField()
    free_monthly_scan_limit = serializers.SerializerMethodField()
    # False for accounts created through Google/Apple until they set one; the
    # app blocks every screen behind a "create your password" step until then.
    has_password = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "name",
            "avatar_url",
            "is_celiaca",
            "is_diabetica",
            "is_lactosa",
            "fit_goal",
            "weight_kg",
            "height_cm",
            "birth_date",
            "age",
            "activity_level",
            "tdee_kcal",
            "daily_calorie_target",
            "macro_targets",
            "is_pro",
            "prefer_local_ingredients",
            "onboarding_complete",
            "is_email_verified",
            "date_joined",
            "free_monthly_scan_limit",
            "has_password",
        ]
        read_only_fields = [
            "id",
            "tdee_kcal",
            "daily_calorie_target",
            "date_joined",
            "is_pro",
            "is_email_verified",
        ]

    @extend_schema_field(MacroTargetsSerializer(allow_null=True))
    def get_macro_targets(self, obj):
        return macro_targets_for_user(obj)

    def get_free_monthly_scan_limit(self, obj) -> int:
        return FREE_MONTHLY_SCAN_LIMIT

    def get_has_password(self, obj) -> bool:
        return obj.has_usable_password()


class TokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    account_reactivated = serializers.BooleanField()
    user = UserProfileSerializer()


class UserProfileResponseSerializer(serializers.Serializer):
    data = UserProfileSerializer()
    message = serializers.CharField()


class EmptyDataResponseSerializer(serializers.Serializer):
    data = serializers.JSONField(allow_null=True)
    message = serializers.CharField()


class ErrorResponseSerializer(serializers.Serializer):
    error = serializers.CharField()
    detail = serializers.JSONField()


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class SetPasswordSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, min_length=8)

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return value


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, max_length=128)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return value


class DeleteAccountSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, max_length=128)


class AccountDeletionSerializer(serializers.Serializer):
    deletion_scheduled_for = serializers.DateTimeField()


class AccountDeletionResponseSerializer(serializers.Serializer):
    data = AccountDeletionSerializer()
    message = serializers.CharField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return value


class EmailConfirmationSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()


class ResendConfirmationSerializer(serializers.Serializer):
    sent = serializers.BooleanField()


class ResendConfirmationResponseSerializer(serializers.Serializer):
    data = ResendConfirmationSerializer()
    message = serializers.CharField()


class OnboardingSerializer(serializers.Serializer):
    weight_kg = serializers.FloatField(min_value=1)
    height_cm = serializers.FloatField(min_value=1)
    age = serializers.IntegerField(min_value=1)
    activity_level = serializers.ChoiceField(
        choices=[c[0] for c in User.ACTIVITY_CHOICES]
    )
    fit_goal = serializers.ChoiceField(choices=[c[0] for c in User.FIT_GOAL_CHOICES])
    is_celiaca = serializers.BooleanField(default=False)
    is_diabetica = serializers.BooleanField(default=False)
    is_lactosa = serializers.BooleanField(default=False)


class UserTriggerSerializer(serializers.ModelSerializer):
    user = serializers.HiddenField(default=serializers.CurrentUserDefault())

    class Meta:
        model = UserTrigger
        fields = [
            "id",
            "user",
            "ingredient_name",
            "condition",
            "confirmed",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
        validators = [
            UniqueTogetherValidator(
                queryset=UserTrigger.objects.all(),
                fields=["user", "ingredient_name", "condition"],
                message="Ya tenés un trigger para este ingrediente y condición.",
            )
        ]


class UserTriggerListResponseSerializer(serializers.Serializer):
    data = UserTriggerSerializer(many=True)
    message = serializers.CharField()


class UserTriggerResponseSerializer(serializers.Serializer):
    data = UserTriggerSerializer()
    message = serializers.CharField()


class ProfileUpdateSerializer(serializers.ModelSerializer):
    weight_kg = serializers.FloatField(required=False, allow_null=True, min_value=1)
    height_cm = serializers.FloatField(required=False, allow_null=True, min_value=1)
    birth_date = serializers.DateField(required=False, allow_null=True)
    age = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    avatar_url = serializers.CharField(required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            "name",
            "email",
            "avatar_url",
            "weight_kg",
            "height_cm",
            "birth_date",
            "age",
            "activity_level",
            "fit_goal",
            "is_celiaca",
            "is_diabetica",
            "is_lactosa",
            "prefer_local_ingredients",
        ]

    def validate_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El nombre no puede estar vacío.")
        return cleaned

    def validate_email(self, value):
        normalized = User.objects.normalize_email(value).strip()
        if not normalized:
            raise serializers.ValidationError("El correo no puede estar vacío.")
        if (
            User.objects.filter(email__iexact=normalized)
            .exclude(pk=self.instance.pk)
            .exists()
        ):
            raise serializers.ValidationError("Ya existe una cuenta con este correo.")
        return normalized

    def validate_avatar_url(self, value):
        cleaned = value.strip()
        if not cleaned:
            return ""
        if cleaned.startswith("https://res.cloudinary.com/"):
            return cleaned
        match = _AVATAR_DATA_URI_RE.match(cleaned)
        if not match:
            raise serializers.ValidationError(
                "Formato de imagen inválido. Solo se permiten JPG, PNG o WebP."
            )
        try:
            raw = base64.b64decode(match.group(2), validate=True)
        except Exception as exc:
            raise serializers.ValidationError("Imagen corrupta o inválida.") from exc
        if len(raw) > MAX_AVATAR_BYTES:
            raise serializers.ValidationError(
                "La imagen supera el tamaño máximo permitido de 5 MB."
            )
        try:
            with Image.open(io.BytesIO(raw)) as img:
                img.verify()
                if img.format not in _ALLOWED_PIL_FORMATS:
                    raise serializers.ValidationError(
                        "Solo se permiten imágenes JPG, PNG o WebP."
                    )
        except (UnidentifiedImageError, OSError, SyntaxError) as exc:
            raise serializers.ValidationError(
                "El archivo no corresponde a una imagen válida (JPG, PNG o WebP)."
            ) from exc
        return cleaned

    def validate_birth_date(self, value):
        if value is None:
            return None
        from datetime import date

        today = date.today()
        if value > today:
            raise serializers.ValidationError(
                "La fecha de nacimiento no puede ser futura."
            )
        age = (
            today.year
            - value.year
            - ((today.month, today.day) < (value.month, value.day))
        )
        if age < 13 or age > 120:
            raise serializers.ValidationError(
                "Debes tener al menos 13 años para usar OKroot."
            )
        return value

    def update(self, instance, validated_data):
        from datetime import date

        avatar_url = validated_data.get("avatar_url")
        if avatar_url and avatar_url.startswith("data:image/"):
            uploaded = _upload_avatar_to_cloudinary(avatar_url, instance.pk)
            if uploaded:
                validated_data["avatar_url"] = uploaded

        if "birth_date" in validated_data and validated_data["birth_date"] is not None:
            bday = validated_data["birth_date"]
            today = date.today()
            validated_data["age"] = (
                today.year
                - bday.year
                - ((today.month, today.day) < (bday.month, bday.day))
            )

        tdee_fields = {
            "weight_kg",
            "height_cm",
            "birth_date",
            "age",
            "activity_level",
            "fit_goal",
        }
        recalculate = any(field in validated_data for field in tdee_fields)

        # A change of letter case is still the same mailbox.
        new_email = validated_data.get("email", instance.email)
        if new_email.lower() != instance.email.lower():
            instance.is_email_verified = False

        for field, value in validated_data.items():
            setattr(instance, field, value)

        if recalculate and all([instance.weight_kg, instance.height_cm, instance.age]):
            instance.tdee_kcal = calculate_tdee(
                instance.weight_kg,
                instance.height_cm,
                instance.age,
                instance.activity_level,
            )
            instance.daily_calorie_target = calculate_calorie_target(
                instance.tdee_kcal,
                instance.fit_goal,
            )

        instance.save()
        return instance


def _upload_avatar_to_cloudinary(data_uri: str, user_id: int) -> str:
    """Upload a base64 avatar data URI to Cloudinary when configured."""
    import os
    import sys

    from django.conf import settings as django_settings

    if "test" in sys.argv:
        return ""
    if not (
        os.environ.get("CLOUDINARY_URL")
        or getattr(django_settings, "CLOUDINARY_URL", "")
    ):
        return ""
    try:
        import cloudinary.uploader

        result = cloudinary.uploader.upload(
            data_uri,
            folder="okroot/avatars",
            public_id=f"user_{user_id}",
            overwrite=True,
            resource_type="image",
        )
        return str(result.get("secure_url") or "")
    except Exception:
        return ""
