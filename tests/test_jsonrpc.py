from io import StringIO

import pytest

from lan_codex_share.jsonrpc import JsonRpcConnection, JsonRpcError


def test_dispatch_response_and_error():
    connection = JsonRpcConnection(StringIO(), StringIO())
    from concurrent.futures import Future

    ok = Future()
    bad = Future()
    connection._pending[1] = ok
    connection._pending[2] = bad
    connection._dispatch({"id": 1, "result": {"ok": True}})
    connection._dispatch({"id": 2, "error": {"code": 7, "message": "bad"}})
    assert ok.result() == {"ok": True}
    with pytest.raises(JsonRpcError, match="bad"):
        bad.result()


def test_dispatch_notification():
    connection = JsonRpcConnection(StringIO(), StringIO())
    received = []
    connection.add_notification_handler(lambda method, params: received.append((method, params)))
    connection._dispatch({"method": "turn/completed", "params": {"x": 1}})
    assert received == [("turn/completed", {"x": 1})]


def test_request_timeout_names_method_and_clears_pending():
    from lan_codex_share.jsonrpc import JsonRpcTimeout
    connection = JsonRpcConnection(StringIO(), StringIO())
    with pytest.raises(JsonRpcTimeout, match='thread/resume.*超时'):
        connection.request('thread/resume', {'secret': 'not-in-error'}, timeout=.001)
    assert not connection._pending


def test_failed_send_clears_pending():
    class BrokenWriter:
        def write(self, value):
            raise BrokenPipeError('closed')
    connection = JsonRpcConnection(StringIO(), BrokenWriter())
    with pytest.raises(BrokenPipeError):
        connection.request('thread/read', {})
    assert not connection._pending
