from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed


class ActiveAccountJWTAuthentication(JWTAuthentication):
    """JWT auth that also rejects accounts with a pending deletion.

    Refresh tokens are blacklisted when deletion is requested, but an access
    token stays valid until it expires; this closes that window. Signing in
    again (which cancels the deletion) issues fresh tokens.
    """

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if user.deletion_requested_at is not None:
            raise AuthenticationFailed(
                "La cuenta está programada para eliminarse.",
                code="account_pending_deletion",
            )
        return user
