import os
from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve


def health_check(_request):
    return JsonResponse({"status": "ok", "service": "ConnectX Backend"})


urlpatterns = [
    path("", health_check),
    path("health/", health_check),
    path("admin/", admin.site.urls),
    path("api/", include("chat.urls")),
]

# Serve uploaded media locally or on single-instance hosts (disable when using S3/Cloudinary)
if settings.DEBUG or os.getenv("SERVE_MEDIA", "True").lower() in ("true", "1", "yes"):
    urlpatterns += [
        re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
    ]
