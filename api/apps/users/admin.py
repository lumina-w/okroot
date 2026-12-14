from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.users.models import SocialAccount, User, UserTrigger


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ["email", "name", "is_staff", "is_active", "date_joined"]
    list_filter = [
        "is_staff",
        "is_active",
        "is_email_verified",
        "is_celiaca",
        "is_diabetica",
        "is_lactosa",
        "is_pro",
        "prefer_local_ingredients",
    ]
    search_fields = ["email", "name"]
    ordering = ["email"]

    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Personal info", {"fields": ("name",)}),
        (
            "Dietary conditions",
            {"fields": ("is_celiaca", "is_diabetica", "is_lactosa")},
        ),
        (
            "TDEE",
            {
                "fields": (
                    "weight_kg",
                    "height_cm",
                    "age",
                    "activity_level",
                    "fit_goal",
                    "tdee_kcal",
                    "daily_calorie_target",
                )
            },
        ),
        ("Plan", {"fields": ("is_pro", "prefer_local_ingredients")}),
        (
            "Permissions",
            {
                "fields": (
                    "is_active",
                    "is_staff",
                    "is_superuser",
                    "groups",
                    "user_permissions",
                )
            },
        ),
        (
            "Metadata",
            {"fields": ("date_joined", "onboarding_complete", "is_email_verified")},
        ),
    )

    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "name", "password1", "password2"),
            },
        ),
    )

    readonly_fields = ["date_joined"]


@admin.register(UserTrigger)
class UserTriggerAdmin(admin.ModelAdmin):
    list_display = ["user", "ingredient_name", "condition", "confirmed", "created_at"]
    list_filter = ["condition", "confirmed"]
    search_fields = ["ingredient_name", "user__email"]


@admin.register(SocialAccount)
class SocialAccountAdmin(admin.ModelAdmin):
    list_display = ["user", "provider", "created_at"]
    list_filter = ["provider"]
    search_fields = ["user__email"]
    readonly_fields = ["user", "provider", "subject", "created_at"]
