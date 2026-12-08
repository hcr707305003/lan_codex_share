from types import SimpleNamespace
import json

import pytest

from lan_codex_share.codex_client import CodexClient, CodexClientError
from lan_codex_share.jsonrpc import JsonRpcError
from lan_codex_share.state_store import StateStore
from tests.test_lan_service import make_service
from tests.test_lan_web import start_app, request, mutation_headers


def client_with_rpc(tmp_path, rpc):
    state = StateStore(tmp_path / 'state.json')
    state.set_thread_id('fixed')
    client = CodexClient(tmp_path, state, strict_resume=True)
    client.start = lambda: None
    client.rpc = rpc
    return client


def test_startup_reads_all_pages_and_never_requests_full_history(tmp_path):
    calls = []
    class RPC:
        def request(self, method, params, timeout=30):
            calls.append((method, params, timeout))
            if method == 'thread/resume':
                assert params['excludeTurns'] is True
                return {'thread': {'id': 'fixed'}}
            if method == 'thread/read':
                assert params['includeTurns'] is False
                return {'thread': {'id': 'fixed', 'name': 'Preserved', 'turns': []}}
            assert method == 'thread/turns/list'
            assert params['itemsView'] == 'full' and params['sortDirection'] == 'asc'
            assert params['limit'] == 20
            if 'cursor' not in params:
                return {'data': [{'id': 'a', 'items': [{'type': 'agentMessage', 'text': 'old'}]}], 'nextCursor': 'next'}
            assert params['cursor'] == 'next'
            return {'data': [{'id': 'b', 'items': [{'type': 'agentMessage', 'text': 'new'}]}], 'nextCursor': None}
    thread = client_with_rpc(tmp_path, RPC()).read_thread()
    assert thread['name'] == 'Preserved'
    assert [turn['id'] for turn in thread['turns']] == ['a', 'b']
    assert thread['turns'][0]['items'][0]['text'] == 'old'


def test_preflight_is_read_only_and_resume_reports_invalid_native_lineage(tmp_path):
    calls = []
    class RPC:
        def request(self, method, params, **kwargs):
            calls.append((method, params))
            raise JsonRpcError(-32600, 'invalid paginated history lineage: cutoff byte offset is past the end of source rollout')
    client = client_with_rpc(tmp_path, RPC())
    with pytest.raises(CodexClientError, match='尚未加入共享'):
        client.check_thread_history('fixed')
    assert calls == [('thread/turns/list', {'threadId':'fixed', 'itemsView':'notLoaded', 'limit':1})]
    with pytest.raises(CodexClientError, match='原生分页历史引用无效'):
        client.ensure_thread()


def test_legacy_pagination_falls_back_only_when_method_is_missing(tmp_path):
    class RPC:
        def request(self, method, params, timeout=30):
            if method == 'thread/turns/list':
                raise JsonRpcError(-32601, 'Method not found')
            return {'thread': {'id': 'fixed', 'turns': [{'id': 'old'}]}}
    assert client_with_rpc(tmp_path, RPC()).read_thread()['turns'] == [{'id': 'old'}]


@pytest.mark.parametrize('pages', [
    [{'data': [{'id': 'a'}], 'nextCursor': 'same'}, {'data': [{'id': 'b'}], 'nextCursor': 'same'}],
    [{'data': [{'id': 'a'}, {'id': 'a'}]}],
    [{'data': 'bad'}],
])
def test_corrupt_pagination_is_not_reported_as_success(tmp_path, pages):
    class RPC:
        def request(self, method, params, timeout=30):
            if method == 'thread/turns/list': return pages.pop(0)
            return {'thread': {'id': 'fixed'}}
    with pytest.raises(CodexClientError, match='分页'):
        client_with_rpc(tmp_path, RPC()).read_thread()


def test_compaction_uses_native_method_and_tracks_status(tmp_path):
    calls = []
    client = client_with_rpc(tmp_path, SimpleNamespace(request=lambda method, params, **kw: calls.append((method, params))))
    client.compact_thread()
    assert calls == [('thread/compact/start', {'threadId': 'fixed'})]
    assert client.thread_busy
    client._on_notification('thread/status/changed', {'threadId': 'other', 'status': {'type': 'idle'}})
    assert client.thread_busy
    client._on_notification('thread/status/changed', {'threadId': 'fixed', 'status': {'type': 'idle'}})
    assert not client.thread_busy


def test_compact_rejection_does_not_leave_fake_busy_state(tmp_path):
    class RPC:
        def request(self, *a, **kw): raise JsonRpcError(-32601, 'missing')
    client = client_with_rpc(tmp_path, RPC())
    with pytest.raises(CodexClientError, match='不支持'):
        client.compact_thread()
    assert not client.thread_busy


def test_service_compact_refuses_busy_queued_or_released_state(tmp_path):
    service, codex = make_service(tmp_path)
    calls = []
    codex.compact_thread = lambda: calls.append(True)
    try:
        codex.thread_busy = True
        with pytest.raises(ValueError, match='等待'): service.compact_session('test')
        codex.thread_busy = False
        service._queued_tasks['one'] = {}
        with pytest.raises(ValueError, match='等待'): service.compact_session('test')
        service._queued_tasks.clear()
        assert service.compact_session('test')
        assert calls == [True]
        service._released = True
        with pytest.raises(ValueError, match='释放'): service.compact_session('test')
    finally:
        service.close()


def test_compact_route_validates_csrf_and_selected_session(tmp_path):
    app, service, server, thread = start_app(tmp_path)
    calls = []
    service.compact_session = lambda sid, ip: calls.append((sid, ip)) or True
    body = json.dumps({'session_id': 'thread-web'})
    try:
        assert request(server, 'POST', '/api/session/compact', body, {'Content-Type': 'application/json'})[0] == 403
        status, _, data = request(server, 'POST', '/api/session/compact', body, mutation_headers(server, app.csrf_token))
        assert status == 200 and json.loads(data)['started'] is True
        assert calls == [('thread-web', '127.0.0.1')]
    finally:
        server.shutdown(); server.server_close(); thread.join(2)
