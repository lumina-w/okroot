from django.urls import path

from apps.recipes import views

urlpatterns = [
    path("", views.RecipeListView.as_view(), name="recipe-list"),
    path("recommend/", views.RecipeRecommendView.as_view(), name="recipe-recommend"),
    path(
        "shopping-list/",
        views.RecipeShoppingListView.as_view(),
        name="recipe-shopping-list",
    ),
    path(
        "shopping-list/items/",
        views.ShoppingListItemView.as_view(),
        name="shopping-list-items",
    ),
    path(
        "shopping-list/items/<int:pk>/",
        views.ShoppingListItemDetailView.as_view(),
        name="shopping-list-item-detail",
    ),
    path("<int:pk>/", views.RecipeDetailView.as_view(), name="recipe-detail"),
    path(
        "<int:pk>/favorite/", views.RecipeFavoriteView.as_view(), name="recipe-favorite"
    ),
]
