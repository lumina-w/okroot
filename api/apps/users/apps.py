from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.users"

    def ready(self):
        # drf-spectacular finds OpenAPI extensions by import.
        from apps.users import schema  # noqa: F401
