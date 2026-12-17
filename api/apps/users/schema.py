"""OpenAPI extensions for the users app's authentication classes."""

from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme


class ActiveAccountJWTScheme(SimpleJWTScheme):
    """Documents ActiveAccountJWTAuthentication as the same bearer JWT.

    It only adds a server-side check on top of SimpleJWT, so the scheme the
    client sees is SimpleJWT's. Without it drf-spectacular cannot resolve the
    authenticator and leaves every protected endpoint without security.
    """

    target_class = "apps.users.authentication.ActiveAccountJWTAuthentication"
