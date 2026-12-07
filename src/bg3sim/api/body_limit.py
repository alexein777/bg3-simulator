"""
A cap on a request's body size (roadmap L1b), checked before the app parses
it. The body is read here, up to the cap, and handed on to the app; over the
cap, the answer is a 413 with the API's error shape. A ``Content-Length``
over the cap is refused without reading anything.
"""

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send


class BodySizeLimit:
    """ASGI middleware: refuse HTTP request bodies larger than ``max_bytes``."""

    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope['type'] != 'http':
            await self.app(scope, receive, send)
            return
        declared = _content_length(scope)
        if declared is not None and declared > self.max_bytes:
            await self._refuse(scope, receive, send)
            return

        body = bytearray()
        while True:
            message = await receive()
            if message['type'] == 'http.disconnect':
                return  # The client left: there's no one to answer.
            body += message.get('body', b'')
            if len(body) > self.max_bytes:
                await self._refuse(scope, receive, send)
                return
            if not message.get('more_body', False):
                break

        replayed = False

        async def replay() -> Message:
            # The whole body once, then the client's own messages (a disconnect).
            nonlocal replayed
            if replayed:
                return await receive()
            replayed = True
            return {'type': 'http.request', 'body': bytes(body), 'more_body': False}

        await self.app(scope, replay, send)

    async def _refuse(self, scope: Scope, receive: Receive, send: Send) -> None:
        kilobytes = self.max_bytes // 1024
        message = f'The request is too large: the most is {kilobytes:,} KB.'
        response = JSONResponse(
            status_code=413,
            content={'error': {'code': 'request_too_large', 'message': message}},
        )
        await response(scope, receive, send)


def _content_length(scope: Scope) -> int | None:
    for name, value in scope['headers']:
        if name == b'content-length':
            text = value.decode('latin-1').strip()
            return int(text) if text.isdigit() else None
    return None
