"""ReliefGrid core URL configuration."""
from django.contrib import admin
from django.urls import path
from django.views.generic import RedirectView

from dispatch import views

admin.site.site_header = "ReliefGrid Core"
admin.site.site_title = "ReliefGrid Core"
admin.site.index_title = "Teams, resources and dispatch log"

urlpatterns = [
    path("", RedirectView.as_view(url="/admin/", permanent=False)),
    path("admin/", admin.site.urls),
    path("api/health", views.health),
    path("api/teams", views.teams),
    path("api/resources", views.resources),
    path("api/assignments", views.assignments),
]
