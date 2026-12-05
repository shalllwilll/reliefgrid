"""Django admin for coordinators."""
from django.contrib import admin

from .models import Assignment, Resource, Team


class AssignmentInline(admin.TabularInline):
    """Show a team's recent assignments on its page."""

    model = Assignment
    extra = 0
    readonly_fields = ("ticket", "status", "created", "updated")


@admin.register(Team)
class TeamAdmin(admin.ModelAdmin):
    """Rescue teams."""

    list_display = ("code", "name", "kind", "base", "capacity", "status", "ticket")
    list_filter = ("kind", "status")
    search_fields = ("code", "name", "base")
    inlines = [AssignmentInline]


@admin.register(Resource)
class ResourceAdmin(admin.ModelAdmin):
    """Relief supply stocks."""

    list_display = ("code", "name", "category", "available", "total", "unit")


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    """Dispatch log."""

    list_display = ("ticket", "team", "status", "created", "updated")
    list_filter = ("status",)
