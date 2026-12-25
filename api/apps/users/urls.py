from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from apps.users import views

urlpatterns = [
    path("register/", views.RegisterView.as_view(), name="auth-register"),
    path(
        "confirm-email/",
        views.ConfirmEmailView.as_view(),
        name="auth-confirm-email",
    ),
    path(
        "resend-confirmation/",
        views.ResendConfirmationView.as_view(),
        name="auth-resend-confirmation",
    ),
    path("login/", views.LoginView.as_view(), name="auth-login"),
    path("google/", views.GoogleAuthView.as_view(), name="auth-google"),
    path("apple/", views.AppleAuthView.as_view(), name="auth-apple"),
    path("refresh/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("logout/", views.LogoutView.as_view(), name="auth-logout"),
    path(
        "password-reset/",
        views.PasswordResetRequestView.as_view(),
        name="auth-password-reset",
    ),
    path(
        "password-reset-confirm/",
        views.PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("set-password/", views.SetPasswordView.as_view(), name="auth-set-password"),
    path(
        "change-password/",
        views.ChangePasswordView.as_view(),
        name="auth-change-password",
    ),
    path(
        "delete-account/",
        views.DeleteAccountView.as_view(),
        name="auth-delete-account",
    ),
    path("profile/", views.ProfileUpdateView.as_view(), name="auth-profile"),
    path("onboarding/", views.OnboardingView.as_view(), name="auth-onboarding"),
    path("triggers/", views.UserTriggerListCreateView.as_view(), name="user-triggers"),
    path(
        "triggers/<int:pk>/",
        views.UserTriggerDeleteView.as_view(),
        name="user-trigger-detail",
    ),
]
