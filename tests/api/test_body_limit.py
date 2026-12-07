"""
The body size cap's ASGI middleware (api/body_limit.py, roadmap L1b), driven
directly, for what an HTTP client can't easily send: a body in chunks with
no Content-Length, a client that leaves mid-body, and non-HTTP scopes.
"""

import asyncio
import json
from collections.abc import Sequence
from typing import Any

from starlette.types import Message, Receive, Scope, Send

from bg3sim.api.body_limit import BodySizeLimit


class _App:
    """Reads the whole body, answers 200, then waits for one more message."""

    def __init__(self) -> None:
        self.body: bytes | None = None
        self.after: Message | None = None

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope['type'] != 'http':
            self.after = await receive()
            return
        body = b''
        while True:
            message = await receive()
            body += message.get('body', b'')
            if not message.get('more_body', False):
                break
        self.body = body
        await send({'type': 'http.response.start', 'status': 200, 'headers': []})
        await send({'type': 'http.response.body', 'body': b''})
        self.after = await receive()


def _drive(
    messages: Sequence[Message],
    headers: Sequence[tuple[bytes, bytes]] = (),
    scope_type: str = 'http',
) -> tuple[_App, list[Message]]:
    """Run the middleware, capped at 10 bytes: the app, and what was sent."""
    app = _App()
    queue = list(messages)
    sent: list[Message] = []

    async def receive() -> Message:
        return queue.pop(0) if queue else {'type': 'http.disconnect'}

    async def send(message: Message) -> None:
        sent.append(message)

    scope: dict[str, Any] = {'type': scope_type, 'headers': list(headers)}
    asyncio.run(BodySizeLimit(app, max_bytes=10)(scope, receive, send))
    return app, sent


def _chunk(body: bytes, more: bool) -> Message:
    return {'type': 'http.request', 'body': body, 'more_body': more}


def test_a_chunked_body_within_the_cap_reaches_the_app_whole_and_once() -> None:
    app, sent = _drive([_chunk(b'12345', True), _chunk(b'67890', False)])

    assert app.body == b'1234567890'
    assert sent[0]['status'] == 200
    # After the body, the app gets the client's own messages again.
    assert app.after == {'type': 'http.disconnect'}


def test_a_chunked_body_over_the_cap_is_refused_without_calling_the_app() -> None:
    app, sent = _drive([_chunk(b'123456', True), _chunk(b'78901', False)])

    assert app.body is None
    assert sent[0]['status'] == 413
    assert json.loads(sent[1]['body'])['error']['code'] == 'request_too_large'


def test_a_declared_length_over_the_cap_is_refused_before_reading() -> None:
    app, sent = _drive([], headers=[(b'content-length', b'11')])

    assert app.body is None
    assert sent[0]['status'] == 413


def test_an_unreadable_length_is_ignored_and_the_body_counted() -> None:
    app, sent = _drive([_chunk(b'12345', False)], headers=[(b'content-length', b'x')])

    assert app.body == b'12345'
    assert sent[0]['status'] == 200


def test_a_client_that_leaves_mid_body_gets_no_answer() -> None:
    app, sent = _drive([_chunk(b'123', True), {'type': 'http.disconnect'}])

    assert app.body is None
    assert sent == []


def test_other_scopes_pass_through_untouched() -> None:
    app, sent = _drive([{'type': 'lifespan.startup'}], scope_type='lifespan')

    assert app.after == {'type': 'lifespan.startup'}
    assert sent == []
