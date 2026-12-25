import hashlib
import hmac
import logging
import time
from datetime import timedelta
from smtplib import SMTPException

import jwt
import requests
import stripe
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from apps.payments.services import cancel_stripe_renewal
from apps.users import crypto
from apps.users.models import SocialAccount, User
from apps.users.tokens import email_confirmation_token_generator

logger = logging.getLogger(__name__)

APPLE_ISSUER = "https://appleid.apple.com"
APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"
APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token"
APPLE_REVOKE_URL = "https://appleid.apple.com/auth/revoke"
APPLE_HTTP_TIMEOUT = 10

# Cached across requests: PyJWKClient keeps Apple's signing keys in memory and
# only refetches when a token names an unknown key id.
_apple_jwks_client = jwt.PyJWKClient(APPLE_JWKS_URL, cache_keys=True, timeout=5)


class GoogleAuthenticationError(Exception):
    """Raised when a Google credential cannot be trusted."""


class GoogleAuthenticationUnavailable(GoogleAuthenticationError):
    """Raised when Google authentication cannot be reached or configured."""


def _google_audiences():
    """Client IDs a Google ID token may be issued to: web plus native apps."""
    audiences = [settings.GOOGLE_CLIENT_ID] if settings.GOOGLE_CLIENT_ID else []
    audiences += [
        c for c in settings.GOOGLE_NATIVE_CLIENT_IDS if c and c not in audiences
    ]
    return audiences


def authenticate_google_user(*, credential):
    """Verify a Google ID token and return the matching local user."""
    audiences = _google_audiences()
    if not audiences:
        logger.error("google_auth.missing_client_id")
        raise GoogleAuthenticationUnavailable(
            "Google authentication is not configured."
        )

    try:
        claims = google_id_token.verify_oauth2_token(
            credential,
            google_requests.Request(),
            audiences,
        )
    except TransportError as exc:
        logger.warning("google_auth.provider_unavailable")
        raise GoogleAuthenticationUnavailable(
            "Google authentication is temporarily unavailable."
        ) from exc
    except (ValueError, GoogleAuthError) as exc:
        logger.info("google_auth.invalid_credential")
        raise GoogleAuthenticationError("Invalid Google credential.") from exc

    email = claims.get("email")
    if not email or claims.get("email_verified") is not True:
        raise GoogleAuthenticationError("Google email is not verified.")

    name = (claims.get("name") or email.split("@", 1)[0]).strip()
    user = User.objects.filter(email__iexact=email).first()
    if user is None:
        user = User.objects.create_user(
            email=email,
            name=name,
            password=None,
            is_email_verified=True,
        )
        logger.info("google_auth.user_created user_id=%s", user.pk)
        return user

    update_fields = []
    if not user.is_email_verified:
        user.is_email_verified = True
        update_fields.append("is_email_verified")
    if not user.name and name:
        user.name = name
        update_fields.append("name")
    if update_fields:
        user.save(update_fields=update_fields)

    logger.info("google_auth.success user_id=%s", user.pk)
    return user


class AppleAuthenticationError(Exception):
    """Raised when an Apple identity token cannot be trusted."""


class AppleAuthenticationUnavailable(AppleAuthenticationError):
    """Raised when Apple authentication cannot be reached or configured."""


def _apple_nonce_matches(claimed, raw_nonce):
    """Apple echoes the nonce the client sent, which by convention is the
    SHA-256 hex of the raw nonce. Accept either form, compared in constant
    time, so the check does not depend on whether the native SDK hashes it."""
    if not isinstance(claimed, str) or not raw_nonce:
        return False
    hashed = hashlib.sha256(raw_nonce.encode()).hexdigest()
    return hmac.compare_digest(claimed, hashed) or hmac.compare_digest(
        claimed, raw_nonce
    )


def _verify_apple_identity_token(identity_token):
    try:
        signing_key = _apple_jwks_client.get_signing_key_from_jwt(identity_token)
    except jwt.PyJWKClientConnectionError as exc:
        logger.warning("apple_auth.provider_unavailable")
        raise AppleAuthenticationUnavailable(
            "Apple authentication is temporarily unavailable."
        ) from exc
    except jwt.PyJWTError as exc:
        logger.info("apple_auth.invalid_credential")
        raise AppleAuthenticationError("Invalid Apple credential.") from exc

    try:
        return jwt.decode(
            identity_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=settings.APPLE_CLIENT_IDS,
            issuer=APPLE_ISSUER,
            options={"require": ["exp", "iat", "iss", "aud", "sub"]},
        )
    except jwt.PyJWTError as exc:
        logger.info("apple_auth.invalid_credential")
        raise AppleAuthenticationError("Invalid Apple credential.") from exc


def authenticate_apple_user(*, identity_token, nonce, name="", authorization_code=""):
    """Verify a Sign in with Apple identity token and return the local user.

    The user is matched by Apple's stable ``sub`` first. On the first sign-in
    the account is linked by verified email (creating the user if needed).
    ``name`` comes from the client because Apple only sends it once, on the
    first authorization, and never inside the token.
    """
    if not settings.APPLE_CLIENT_IDS:
        logger.error("apple_auth.missing_client_id")
        raise AppleAuthenticationUnavailable("Apple authentication is not configured.")

    claims = _verify_apple_identity_token(identity_token)
    if not _apple_nonce_matches(claims.get("nonce"), nonce):
        logger.info("apple_auth.nonce_mismatch")
        raise AppleAuthenticationError("Invalid Apple credential.")

    subject = claims["sub"]
    account = (
        SocialAccount.objects.select_related("user")
        .filter(provider=SocialAccount.PROVIDER_APPLE, subject=subject)
        .first()
    )
    if account is not None:
        _store_apple_refresh_token(account, authorization_code)
        logger.info("apple_auth.success user_id=%s", account.user_id)
        return account.user

    email = claims.get("email")
    # Apple has sent email_verified both as a boolean and as the string "true".
    email_verified = claims.get("email_verified") in (True, "true")
    if not email or not email_verified:
        raise AppleAuthenticationError("Apple email is not verified.")

    name = (name or "").strip()[:150] or email.split("@", 1)[0]
    with transaction.atomic():
        user = User.objects.filter(email__iexact=email).first()
        created = user is None
        if created:
            user = User.objects.create_user(
                email=email,
                name=name,
                password=None,
                is_email_verified=True,
            )
        elif not user.is_email_verified:
            user.is_email_verified = True
            user.save(update_fields=["is_email_verified"])
        account = SocialAccount.objects.create(
            user=user, provider=SocialAccount.PROVIDER_APPLE, subject=subject
        )
    _store_apple_refresh_token(account, authorization_code)

    logger.info(
        "apple_auth.%s user_id=%s", "user_created" if created else "linked", user.pk
    )
    return user


def _apple_client_id():
    return settings.APPLE_CLIENT_IDS[0] if settings.APPLE_CLIENT_IDS else ""


def _apple_client_secret():
    """Signed JWT Apple requires as ``client_secret`` on /auth/token and
    /auth/revoke. Returns "" when the Sign in with Apple key is not set."""
    client_id = _apple_client_id()
    if not (
        settings.APPLE_TEAM_ID
        and settings.APPLE_KEY_ID
        and settings.APPLE_PRIVATE_KEY
        and client_id
    ):
        return ""
    now = int(time.time())
    return jwt.encode(
        {
            "iss": settings.APPLE_TEAM_ID,
            "iat": now,
            "exp": now + 300,
            "aud": APPLE_ISSUER,
            "sub": client_id,
        },
        settings.APPLE_PRIVATE_KEY,
        algorithm="ES256",
        headers={"kid": settings.APPLE_KEY_ID},
    )


def _store_apple_refresh_token(account, authorization_code):
    """Exchange the one-time authorization code for a refresh token and keep
    it (encrypted) so the grant can be revoked when the account is deleted.

    Never blocks sign-in: a missing key or a failed exchange is only logged.
    """
    if not authorization_code:
        return
    client_secret = _apple_client_secret()
    if not client_secret:
        logger.warning("apple_auth.token_exchange_skipped reason=missing_key")
        return
    try:
        response = requests.post(
            APPLE_TOKEN_URL,
            data={
                "client_id": _apple_client_id(),
                "client_secret": client_secret,
                "code": authorization_code,
                "grant_type": "authorization_code",
            },
            timeout=APPLE_HTTP_TIMEOUT,
        )
        response.raise_for_status()
        refresh_token = response.json().get("refresh_token", "")
    except (requests.RequestException, ValueError) as exc:
        logger.warning("apple_auth.token_exchange_failed error=%s", type(exc).__name__)
        return
    if refresh_token:
        account.refresh_token_encrypted = crypto.encrypt(refresh_token)
        account.save(update_fields=["refresh_token_encrypted"])


def revoke_apple_tokens(user):
    """Revoke the user's Sign in with Apple grant, as Apple requires on
    account deletion. Returns the number of grants revoked; failures are
    logged and never block the deletion."""
    revoked = 0
    accounts = SocialAccount.objects.filter(
        user=user, provider=SocialAccount.PROVIDER_APPLE
    )
    for account in accounts:
        token = crypto.decrypt(account.refresh_token_encrypted)
        if not token:
            logger.warning(
                "account_deletion.apple_revoke_skipped user=%s reason=no_token",
                user.pk,
            )
            continue
        client_secret = _apple_client_secret()
        if not client_secret:
            logger.warning(
                "account_deletion.apple_revoke_skipped user=%s reason=missing_key",
                user.pk,
            )
            continue
        try:
            response = requests.post(
                APPLE_REVOKE_URL,
                data={
                    "client_id": _apple_client_id(),
                    "client_secret": client_secret,
                    "token": token,
                    "token_type_hint": "refresh_token",
                },
                timeout=APPLE_HTTP_TIMEOUT,
            )
            response.raise_for_status()
        except requests.RequestException as exc:
            logger.warning(
                "account_deletion.apple_revoke_failed user=%s error=%s",
                user.pk,
                type(exc).__name__,
            )
            continue
        revoked += 1
    return revoked


# ---------------------------------------------------------------------------
# Password for social sign-in accounts
# ---------------------------------------------------------------------------


class PasswordAlreadySet(Exception):
    """Raised when a user who already has a password tries to set one."""


def set_initial_password(*, user, password):
    """Give a Google/Apple account its first password.

    Accounts created through social sign-in have no usable password; the app
    requires one so destructive actions (account deletion) can be confirmed.
    Changing an existing password still goes through the reset flow.
    """
    if user.has_usable_password():
        raise PasswordAlreadySet("La cuenta ya tiene contraseña.")
    user.set_password(password)
    user.save(update_fields=["password"])
    logger.info("users.password.initial_set user=%s", user.pk)
    return user


# ---------------------------------------------------------------------------
# Account deletion (grace period)
# ---------------------------------------------------------------------------


class AccountDeletionError(Exception):
    """Raised when a deletion request cannot be accepted."""


class AccountDeletionUnavailable(AccountDeletionError):
    """Raised when a provider call needed for the deletion failed."""


def deletion_scheduled_for(user):
    if user.deletion_requested_at is None:
        return None
    return user.deletion_requested_at + timedelta(
        days=settings.ACCOUNT_DELETION_GRACE_DAYS
    )


def _blacklist_refresh_tokens(user):
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


def request_account_deletion(*, user, password):
    """Schedule ``user`` for deletion after the grace period.

    Confirms with the password, stops Stripe renewals (no refund), and
    blacklists every refresh token so all sessions end. The data stays until
    ``purge_deleted_accounts`` runs past the grace window; signing in again
    before that cancels the request (see ``cancel_account_deletion``).
    """
    if not user.has_usable_password() or not user.check_password(password):
        raise AccountDeletionError("La contraseña no es correcta.")

    try:
        cancel_stripe_renewal(user)
    except stripe.StripeError as exc:
        logger.error(
            "account_deletion.stripe_cancel_failed user=%s error=%s",
            user.pk,
            type(exc).__name__,
        )
        raise AccountDeletionUnavailable(
            "No pudimos cancelar la renovación de tu plan. Intenta de nuevo."
        ) from exc

    with transaction.atomic():
        user.deletion_requested_at = timezone.now()
        user.save(update_fields=["deletion_requested_at"])
        _blacklist_refresh_tokens(user)

    logger.info(
        "account_deletion.requested user=%s purge_after=%s",
        user.pk,
        deletion_scheduled_for(user).isoformat(),
    )
    return deletion_scheduled_for(user)


def cancel_account_deletion(user):
    """Clear a pending deletion. Called on every successful sign-in.

    Returns True when a pending deletion was cancelled. A Stripe renewal
    cancelled by the request stays cancelled: the user renews Pro on the web.
    """
    if user.deletion_requested_at is None:
        return False
    user.deletion_requested_at = None
    user.save(update_fields=["deletion_requested_at"])
    logger.info("account_deletion.cancelled user=%s", user.pk)
    return True


def purge_deleted_accounts(*, now=None):
    """Permanently delete accounts whose grace period has ended.

    Revokes Sign in with Apple grants first, then deletes the user; every
    related row cascades. Returns the number of accounts deleted.
    """
    now = now or timezone.now()
    cutoff = now - timedelta(days=settings.ACCOUNT_DELETION_GRACE_DAYS)
    due = User.objects.filter(
        deletion_requested_at__isnull=False, deletion_requested_at__lte=cutoff
    )
    count = 0
    for user in due:
        revoke_apple_tokens(user)
        user_id = user.pk
        user.delete()
        count += 1
        logger.info("account_deletion.purged user=%s", user_id)
    logger.info("account_deletion.purge_run count=%s", count)
    return count


class EmailDeliveryError(Exception):
    """Raised when the mail server does not accept a message."""


def send_email_confirmation(*, user):
    """Email ``user`` a link to confirm their current address.

    Builds a single-use token via :data:`email_confirmation_token_generator`
    and points it at the frontend confirm page, which reads ``uid``/``token``
    from the querystring and POSTs them to /api/auth/confirm-email/. Raises
    :class:`EmailDeliveryError` when the message cannot be sent.
    """
    uidb64 = urlsafe_base64_encode(force_bytes(user.pk))
    token = email_confirmation_token_generator.make_token(user)
    confirm_link = f"{settings.FRONTEND_EMAIL_CONFIRM_URL}?uid={uidb64}&token={token}"

    try:
        send_mail(
            subject="Confirmá tu email · OKroot",
            message=(
                f"Hola {user.name},\n\n"
                "¡Bienvenido/a a OKroot! Para activar tu cuenta confirmá tu email "
                f"entrando a este link:\n\n{confirm_link}\n\n"
                "El link vence en 24 horas. Si no creaste esta cuenta, ignorá "
                "este mensaje."
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except (SMTPException, OSError) as exc:
        logger.error(
            "email_confirmation.send_failed user_id=%s error=%s",
            user.pk,
            type(exc).__name__,
        )
        raise EmailDeliveryError("The confirmation email could not be sent.") from exc
    logger.info("email_confirmation.sent user_id=%s", user.pk)


def try_send_email_confirmation(*, user) -> bool:
    """Send the confirmation after an account action that is already saved.

    A mail failure (logged by the sender) must not undo or fail that action;
    the user can ask for the email again.
    """
    try:
        send_email_confirmation(user=user)
    except EmailDeliveryError:
        return False
    return True


def resend_email_confirmation(*, user) -> bool:
    """Send the confirmation again; False when the email is already verified."""
    if user.is_email_verified:
        return False
    send_email_confirmation(user=user)
    return True


def confirm_email(*, uidb64, token):
    """Validate ``token`` for the user in ``uidb64`` and mark the email verified.

    Returns the user on success. The flow is idempotent: a user whose email is
    already verified is returned without re-checking the token, so a repeated
    click (or a stale-but-already-used link) still yields 200. Returns ``None``
    when the uid is malformed, the user is gone, or the token is invalid/expired
    — the view turns that into a 400.
    """
    try:
        uid = force_str(urlsafe_base64_decode(uidb64))
        user = User.objects.get(pk=uid)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return None

    if user.is_email_verified:
        logger.info("email_confirmation.already_verified user_id=%s", user.pk)
        return user

    if not email_confirmation_token_generator.check_token(user, token):
        return None

    user.is_email_verified = True
    user.save(update_fields=["is_email_verified"])
    logger.info("email_confirmation.success user_id=%s", user.pk)
    return user


def request_password_reset(*, email):
    """Send a password reset email if an active account matches ``email``.

    Returns nothing and never reveals whether the email exists: the view always
    responds 200 so the endpoint can't be used to enumerate accounts. A failed
    send is only logged, because an error would happen for real accounts alone.
    """
    user = User.objects.filter(email__iexact=email, is_active=True).first()
    if user is None:
        logger.info("password_reset.request.no_match")
        return

    uidb64 = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    reset_link = f"{settings.FRONTEND_PASSWORD_RESET_URL}?uid={uidb64}&token={token}"

    try:
        send_mail(
            subject="Restablecé tu contraseña · OKroot",
            message=(
                f"Hola {user.name},\n\n"
                "Recibimos un pedido para restablecer tu contraseña. Entrá a este "
                f"link para elegir una nueva:\n\n{reset_link}\n\n"
                "Si no fuiste vos, ignorá este mensaje y tu contraseña seguirá igual."
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except (SMTPException, OSError) as exc:
        logger.error(
            "password_reset.request.send_failed user_id=%s error=%s",
            user.pk,
            type(exc).__name__,
        )
        return
    logger.info("password_reset.request.sent user_id=%s", user.pk)


def confirm_password_reset(*, uidb64, token, new_password):
    """Validate ``token`` for the user encoded in ``uidb64`` and set the password.

    Returns the updated user on success, or ``None`` if the uid is malformed,
    the user no longer exists, or the token is invalid/expired. Setting the
    password rotates the token, so each reset link works only once.
    """
    try:
        uid = force_str(urlsafe_base64_decode(uidb64))
        user = User.objects.get(pk=uid)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return None

    if not default_token_generator.check_token(user, token):
        return None

    user.set_password(new_password)
    user.save(update_fields=["password"])
    logger.info("password_reset.confirm.success user_id=%s", user.pk)
    return user


def build_apple_app_site_association():
    """Universal Links manifest for the iOS app, or None if not configured.

    Every app path opens in the app except the API, admin and static files.
    """
    if not settings.APPLE_TEAM_ID or not settings.NATIVE_APP_ID:
        return None
    return {
        "applinks": {
            "details": [
                {
                    "appIDs": [f"{settings.APPLE_TEAM_ID}.{settings.NATIVE_APP_ID}"],
                    "components": [
                        {"/": "/api/*", "exclude": True},
                        {"/": "/admin/*", "exclude": True},
                        {"/": "/static/*", "exclude": True},
                        {"/": "/*"},
                    ],
                }
            ]
        }
    }


def build_android_asset_links():
    """Android App Links statement list, or None if not configured."""
    if not settings.ANDROID_SHA256_CERT_FINGERPRINTS or not settings.NATIVE_APP_ID:
        return None
    return [
        {
            "relation": ["delegate_permission/common.handle_all_urls"],
            "target": {
                "namespace": "android_app",
                "package_name": settings.NATIVE_APP_ID,
                "sha256_cert_fingerprints": settings.ANDROID_SHA256_CERT_FINGERPRINTS,
            },
        }
    ]
