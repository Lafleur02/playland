"""Libère la place des téléphones qui disparaissent (réseau coupé, appli fermée).

Sans cela, le serveur attend leur réponse pour toujours : les places se remplissent
une à une, puis plus personne ne peut ouvrir le site."""
import socket
import struct

import simple_websocket
from engineio.async_drivers import _websocket_wsgi

SILENCE_MAX = 25    # secondes ; un téléphone connecté répond au moins toutes les 10 secondes


def _attendre(self):
    try:
        message = self.ws.receive(timeout=SILENCE_MAX)
    except simple_websocket.ConnectionClosed:
        message = None
    if message is None:
        _couper(self)
    return message


def _couper(self):
    try:
        # un envoi ne doit pas bloquer non plus
        self.ws.sock.setsockopt(socket.SOL_SOCKET, socket.SO_SNDTIMEO, struct.pack("ll", 3, 0))
        if self.ws.connected:
            self.ws.close()
    except (OSError, simple_websocket.ConnectionClosed):
        pass
    self.ws.connected = False
    self.ws.event.set()
    try:
        self.ws.sock.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass


def installer():
    _websocket_wsgi.SimpleWebSocketWSGI.wait = _attendre
    _websocket_wsgi.SimpleWebSocketWSGI.close = _couper
