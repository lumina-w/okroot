from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission

from apps.payments.services import get_subscription

PRO_REQUIRED_CODE = "pro_required"
PRO_REQUIRED_ERROR = "Función exclusiva de OKroot Pro."


class IsPro(BasePermission):
    """Allow only an active Pro plan. List it after ``IsAuthenticated``."""

    def has_permission(self, request, view):
        if get_subscription(request.user).is_pro:
            return True
        raise PermissionDenied(
            {
                "error": PRO_REQUIRED_ERROR,
                "detail": "Pásate a Pro para usar esta función.",
                "code": PRO_REQUIRED_CODE,
            }
        )
