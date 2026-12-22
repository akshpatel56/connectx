from django.urls import path
from . import consumers

websocket_urlpatterns = [
    path("ws/connectx/", consumers.ConnectXConsumer.as_asgi()),
]
