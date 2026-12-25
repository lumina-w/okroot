from django.urls import path

from apps.payments import views

urlpatterns = [
    path(
        "checkout/stripe/",
        views.StripeCheckoutView.as_view(),
        name="payments-checkout-stripe",
    ),
    path(
        "webhook/stripe/",
        views.StripeWebhookView.as_view(),
        name="payments-webhook-stripe",
    ),
    path(
        "subscription/",
        views.SubscriptionView.as_view(),
        name="payments-subscription",
    ),
    path(
        "subscription/cancel/",
        views.SubscriptionCancelView.as_view(),
        name="payments-subscription-cancel",
    ),
    path(
        "subscription/resume/",
        views.SubscriptionResumeView.as_view(),
        name="payments-subscription-resume",
    ),
]
