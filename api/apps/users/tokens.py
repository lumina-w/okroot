"""Token generators for the users app.

The email-confirmation flow reuses Django's :class:`PasswordResetTokenGenerator`
machinery — same HMAC-of-user-state design that the password reset already
relies on — but with its own salt and timeout so a confirmation link can never
double as a reset link and vice versa.
"""

from django.conf import settings
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.utils.crypto import constant_time_compare
from django.utils.http import base36_to_int


class EmailConfirmationTokenGenerator(PasswordResetTokenGenerator):
    """Single-use, time-limited token for confirming a user's email address.

    ``is_email_verified`` is folded into the hash, so the moment the address is
    confirmed the token stops validating — no separate revocation needed. The
    timeout is read from ``settings.EMAIL_CONFIRMATION_TIMEOUT`` (seconds)
    instead of ``PASSWORD_RESET_TIMEOUT`` so the two flows expire independently.
    """

    key_salt = "apps.users.tokens.EmailConfirmationTokenGenerator"

    def _make_hash_value(self, user, timestamp):
        return (
            f"{user.pk}{user.password}{timestamp}{user.is_email_verified}{user.email}"
        )

    def check_token(self, user, token):
        """Same as the base implementation but uses EMAIL_CONFIRMATION_TIMEOUT.

        The base class hardcodes ``settings.PASSWORD_RESET_TIMEOUT`` in its
        expiry comparison, so the timeout check is reimplemented here against
        our own setting. Everything else (HMAC + constant-time compare) is
        delegated to the inherited helpers.
        """
        if not (user and token):
            return False
        try:
            ts_b36, _ = token.split("-")
        except ValueError:
            return False
        try:
            ts = base36_to_int(ts_b36)
        except ValueError:
            return False

        for secret in [self.secret, *self.secret_fallbacks]:
            if constant_time_compare(
                self._make_token_with_timestamp(user, ts, secret),
                token,
            ):
                break
        else:
            return False

        if (self._num_seconds(self._now()) - ts) > settings.EMAIL_CONFIRMATION_TIMEOUT:
            return False

        return True


email_confirmation_token_generator = EmailConfirmationTokenGenerator()
