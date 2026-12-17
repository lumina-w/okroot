from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.recipes.models import RecipeFavorite, ShoppingListItem
from apps.recipes.serializers import (
    RecipeFavoriteCreateSerializer,
    RecipeFavoriteResponseSerializer,
    RecipeFavoriteSerializer,
    RecipeFilterSerializer,
    RecipeRecommendationResponseSerializer,
    RecipeRecommendationSerializer,
    RecipeRecommendFilterSerializer,
    RecipeResponseSerializer,
    RecipeSerializer,
    RecipeShoppingListResponseSerializer,
    ShoppingListItemCreateSerializer,
    ShoppingListItemResponseSerializer,
    ShoppingListItemSerializer,
    ShoppingListItemsResponseSerializer,
    ShoppingListItemUpdateSerializer,
)
from apps.recipes.services import (
    RECOMMEND_LIMIT,
    create_shopping_item_for_user,
    favorite_recipe_for_user,
    filter_recipes,
    get_available_recipes_for_user,
    get_favorite_recipe_ids,
    get_shopping_items_for_user,
    get_shopping_list_for_user,
    recommend_recipes_for_user,
    update_shopping_item_for_user,
)

GLYCEMIC_NOTE = (
    "Las recetas mostradas son aptas para control glucémico. "
    "Consultá con tu médico para porciones exactas."
)


class RecipeListPagination(PageNumberPagination):
    page_size = 12


class RecipesAPIView(APIView):
    def handle_exception(self, exc):
        response = super().handle_exception(exc)
        if response is not None and not (
            isinstance(response.data, dict)
            and ("error" in response.data or "data" in response.data)
        ):
            response.data = {"error": "Request failed", "detail": response.data}
        return response


_PAGINATION_PARAMS = {"page", "page_size"}


class RecipeListView(RecipesAPIView):
    @extend_schema(
        parameters=[RecipeFilterSerializer],
        responses={200: RecipeSerializer(many=True)},
        summary="List available recipes",
    )
    def get(self, request):
        filter_data = {
            k: v for k, v in request.query_params.items() if k not in _PAGINATION_PARAMS
        }
        filter_serializer = RecipeFilterSerializer(data=filter_data)
        if not filter_serializer.is_valid():
            return Response(
                {"error": "Invalid filters", "detail": filter_serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        recipes = get_available_recipes_for_user(user=request.user)
        recipes = filter_recipes(
            recipes=recipes,
            user=request.user,
            filters=filter_serializer.validated_data,
        )

        paginator = RecipeListPagination()
        page = paginator.paginate_queryset(recipes, request)
        serializer = RecipeSerializer(
            page,
            many=True,
            context={
                "request": request,
                "favorite_recipe_ids": get_favorite_recipe_ids(user=request.user),
            },
        )
        response = paginator.get_paginated_response(serializer.data)

        if request.user.is_diabetica and recipes.exists():
            response["X-Glycemic-Note"] = GLYCEMIC_NOTE

        return response


class RecipeRecommendView(RecipesAPIView):
    serializer_class = RecipeRecommendationSerializer

    @extend_schema(
        parameters=[RecipeRecommendFilterSerializer],
        responses={200: RecipeRecommendationResponseSerializer},
        summary="Recommend top recipes filtered by restrictions and macros",
    )
    def get(self, request):
        filter_data = {
            k: v for k, v in request.query_params.items() if k not in _PAGINATION_PARAMS
        }
        filter_serializer = RecipeRecommendFilterSerializer(data=filter_data)
        if not filter_serializer.is_valid():
            return Response(
                {"error": "Invalid filters", "detail": filter_serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        filters = filter_serializer.validated_data
        recipes = recommend_recipes_for_user(
            user=request.user,
            restrictions=filters.get("restrictions"),
            macros=filters.get("macros"),
            difficulty=filters.get("difficulty"),
            meal_type=filters.get("meal_type"),
            limit=filters.get("limit", RECOMMEND_LIMIT),
        )
        serializer = RecipeRecommendationSerializer(
            recipes,
            many=True,
            context={
                "request": request,
                "favorite_recipe_ids": get_favorite_recipe_ids(user=request.user),
            },
        )
        return Response({"data": serializer.data, "message": "Top recommendations."})


class RecipeDetailView(RecipesAPIView):
    @extend_schema(
        responses={200: RecipeResponseSerializer},
        summary="Get recipe detail",
    )
    def get(self, request, pk):
        recipe = get_object_or_404(
            get_available_recipes_for_user(user=request.user), pk=pk
        )
        serializer = RecipeSerializer(
            recipe,
            context={
                "request": request,
                "favorite_recipe_ids": get_favorite_recipe_ids(user=request.user),
            },
        )
        return Response({"data": serializer.data, "message": "Recipe retrieved."})


class RecipeFavoriteView(RecipesAPIView):
    serializer_class = RecipeFavoriteSerializer

    def _get_recipe(self, request, pk):
        return get_object_or_404(
            get_available_recipes_for_user(user=request.user), pk=pk
        )

    @extend_schema(
        request=RecipeFavoriteCreateSerializer,
        responses={
            200: RecipeFavoriteResponseSerializer,
            201: RecipeFavoriteResponseSerializer,
        },
        summary="Add recipe to favorites",
    )
    def post(self, request, pk):
        recipe = self._get_recipe(request, pk)
        in_serializer = RecipeFavoriteCreateSerializer(data=request.data or {})
        in_serializer.is_valid(raise_exception=True)
        favorite, created = favorite_recipe_for_user(
            user=request.user,
            recipe=recipe,
            idempotency_key=in_serializer.validated_data.get("idempotency_key"),
        )
        data = RecipeFavoriteSerializer(favorite).data
        if created:
            return Response(
                {"data": data, "message": "Agregado a favoritos."},
                status=status.HTTP_201_CREATED,
            )
        return Response(
            {"data": data, "message": "Ya está en favoritos."},
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        responses={204: None, 404: None},
        summary="Remove recipe from favorites",
    )
    def delete(self, request, pk):
        recipe = self._get_recipe(request, pk)
        deleted, _ = RecipeFavorite.objects.filter(
            user=request.user, recipe=recipe
        ).delete()
        if not deleted:
            return Response(
                {
                    "error": "No encontrado.",
                    "detail": "Esta receta no está en tus favoritos.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class RecipeShoppingListView(RecipesAPIView):
    serializer_class = RecipeShoppingListResponseSerializer

    @extend_schema(
        responses={200: RecipeShoppingListResponseSerializer},
        summary="Get shopping list from favorites and recent diary entries",
    )
    def get(self, request):
        data = get_shopping_list_for_user(user=request.user)
        return Response({"data": data, "message": "Shopping list generated."})


class ShoppingListItemView(RecipesAPIView):
    """
    GET  /api/recipes/shopping-list/items/  — list the user's items.
    POST /api/recipes/shopping-list/items/  — create one item (idempotent).
    """

    serializer_class = ShoppingListItemSerializer

    @extend_schema(
        responses={200: ShoppingListItemsResponseSerializer},
        summary="List the user's persisted shopping-list items",
    )
    def get(self, request):
        items = get_shopping_items_for_user(user=request.user)
        serializer = ShoppingListItemSerializer(items, many=True)
        return Response(
            {"data": {"items": serializer.data}, "message": "Shopping list items."}
        )

    @extend_schema(
        request=ShoppingListItemCreateSerializer,
        responses={201: ShoppingListItemResponseSerializer},
        summary="Create a shopping-list item (idempotent on idempotency_key)",
    )
    def post(self, request):
        serializer = ShoppingListItemCreateSerializer(data=request.data or {})
        serializer.is_valid(raise_exception=True)
        validated = dict(serializer.validated_data)
        idempotency_key = validated.pop("idempotency_key")
        item, created = create_shopping_item_for_user(
            user=request.user,
            validated_data=validated,
            idempotency_key=idempotency_key,
        )
        data = ShoppingListItemSerializer(item).data
        message = "Item agregado." if created else "Item ya existe."
        return Response(
            {"data": data, "message": message},
            status=status.HTTP_201_CREATED,
        )


class ShoppingListItemDetailView(RecipesAPIView):
    """
    PATCH  /api/recipes/shopping-list/items/<pk>/  — partial update.
    DELETE /api/recipes/shopping-list/items/<pk>/  — hard delete, idempotent.
    """

    serializer_class = ShoppingListItemSerializer

    @extend_schema(
        request=ShoppingListItemUpdateSerializer,
        responses={200: ShoppingListItemResponseSerializer},
        summary="Update a shopping-list item",
    )
    def patch(self, request, pk):
        item = get_object_or_404(ShoppingListItem, pk=pk, user=request.user)
        serializer = ShoppingListItemUpdateSerializer(
            data=request.data or {}, partial=True
        )
        serializer.is_valid(raise_exception=True)
        item = update_shopping_item_for_user(
            user=request.user,
            item=item,
            validated_data=dict(serializer.validated_data),
        )
        data = ShoppingListItemSerializer(item).data
        return Response({"data": data, "message": "Item actualizado."})

    @extend_schema(
        responses={204: None},
        summary="Hard delete a shopping-list item (idempotent)",
    )
    def delete(self, request, pk):
        # Idempotent hard delete: deleting an already-gone item still 204s.
        ShoppingListItem.objects.filter(pk=pk, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
