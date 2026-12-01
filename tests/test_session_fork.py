import json
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest

from lan_codex_share.session_migration import SessionMigration
from lan_codex_share.session_tasks import SessionTasks
from tests.test_lan_web import start_app, request


def setup(tmp_path):
    project = tmp_path / 'project'; project.mkdir()
    home = tmp_path / 'codex'
    source = home / 'sessions' / 'source.jsonl'; source.parent.mkdir(parents=True)
    sid = str(uuid4())
    rows = [{'type': 'session_meta', 'payload': {'id': sid, 'timestamp': '2026-12-01T08:00:00Z', 'cwd': str(project)}},
            {'type': 'event_msg', 'payload': {'type': 'user_message', 'message': '保留历史'}},
            {'type': 'response_item', 'payload': {'type': 'message', 'role': 'assistant', 'content': []}}]
    source.write_text(''.join(json.dumps(row) + '\n' for row in rows), encoding='utf-8')
    entries = {sid: {'id': sid, 'name': '源会话', 'cwd': str(project), 'path': str(source)}}
    client = Mock(sandbox_mode='read-only')
    client.read_thread_metadata.side_effect = lambda key: entries[key]
    client.list_threads.side_effect = lambda **kw: list(entries.values())
    def rpc(method, params, **kw):
        key = params['threadId']
        if method == 'thread/resume':
            entries[key] = {'id': key, 'name': '新会话', 'cwd': params['cwd'], 'path': params['path']}
        return {'thread': entries[key]}
    client.rpc.request.side_effect = rpc
    shared = {sid: entries[sid]}
    tasks = SessionTasks(tmp_path/'shared.json', client, project, lambda entry: shared.update({entry['id']: entry}), lambda: tuple(shared))
    migration = SessionMigration(tasks, home)
    return migration, tasks, client, shared, source


def test_fork_history_native_registration_and_concurrent_retry(tmp_path):
    migration, tasks, client, shared, source = setup(tmp_path)
    original = source.read_bytes(); sid = next(iter(shared)); rid = str(uuid4())
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: migration.fork(sid, rid), range(2)))
    new_id = results[0]['session_id']
    assert results[1]['session_id'] == new_id and new_id != sid
    assert set(shared) == {sid, new_id} and source.read_bytes() == original
    path = next(migration.home.rglob('*' + new_id + '*.jsonl'))
    copied = [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()]
    assert copied[0]['payload']['id'] == new_id
    assert copied[1:] == [json.loads(line) for line in original.decode().splitlines()][1:]
    client.rename_thread.assert_called_once_with(new_id, '源会话（分叉）')
    assert sum(call.args[0] == 'thread/resume' for call in client.rpc.request.call_args_list) == 1
    client.rpc.request.assert_any_call('thread/unsubscribe', {'threadId': new_id}, timeout=15)
    # Persisted request IDs also prevent copies after restarting the service.
    again = SessionTasks(tasks.path, client, tasks.workspace, tasks.register, tasks.shared_ids)
    assert SessionMigration(again, migration.home).fork(sid, rid)['session_id'] == new_id
    client.create_thread.assert_not_called()


def test_unshared_busy_and_mismatched_request_rejected(tmp_path):
    migration, tasks, client, shared, _ = setup(tmp_path)
    sid = next(iter(shared)); rid = str(uuid4())
    with pytest.raises(ValueError, match='共享任务'): migration.fork(str(uuid4()), rid)
    tasks.hub = SimpleNamespace(session_summaries=lambda: [{'thread_id': sid, 'status': 'processing'}])
    with pytest.raises(ValueError, match='队列完成'): migration.fork(sid, rid)
    assert not tasks._state['requests']
    tasks.hub = None
    tasks._state['requests'][rid] = {'project': str(tasks.workspace)}
    with pytest.raises(ValueError, match='不一致'): migration.fork(sid, rid)
    client.rpc.request.assert_not_called()


def test_uncertain_registration_not_replayed_and_temp_cleaned(tmp_path, monkeypatch):
    migration, tasks, client, shared, _ = setup(tmp_path)
    sid = next(iter(shared)); rid = str(uuid4()); packages = []
    export = migration.export
    def capture(value):
        path = export(value); packages.append(path); return path
    monkeypatch.setattr(migration, 'export', capture)
    client.rpc.request.side_effect = TimeoutError('timeout')
    with pytest.raises(ValueError, match='登记或共享未完成'): migration.fork(sid, rid)
    with pytest.raises(ValueError, match='不会自动重复创建'): migration.fork(sid, rid)
    assert len(packages) == 1 and not packages[0].exists()
    assert len(list(migration.home.rglob('*.jsonl'))) == 2


def test_fork_route_auth_csrf_and_result(tmp_path):
    app, service, server, worker = start_app(tmp_path, password='secret')
    service.migration = SimpleNamespace(fork=Mock(return_value={'session_id': 'new'}))
    origin = f'http://127.0.0.1:{server.server_port}'
    headers = {'Origin': origin, 'X-CSRF-Token': app.csrf_token, 'Content-Type': 'application/json'}
    payload = json.dumps({'session_id': 'source', 'request_id': 'request', 'confirm_selected': True})
    try:
        assert request(server, 'POST', '/api/sessions/fork', payload, headers)[0] == 401
        _, h, _ = request(server, 'POST', '/api/auth/login', json.dumps({'password': 'secret'}), headers)
        headers['Cookie'] = dict(h)['Set-Cookie'].split(';')[0]
        bad = {k: v for k, v in headers.items() if k != 'X-CSRF-Token'}
        assert request(server, 'POST', '/api/sessions/fork', payload, bad)[0] == 403
        assert request(server, 'POST', '/api/sessions/fork', payload, dict(headers, Origin='http://evil.test'))[0] == 403
        service.migration.fork.assert_not_called()
        status, _, body = request(server, 'POST', '/api/sessions/fork', payload, headers)
        assert status == 200 and json.loads(body)['session_id'] == 'new'
        service.migration.fork.assert_called_once_with('source', 'request', True)
    finally:
        server.shutdown(); server.server_close(); worker.join(2)
