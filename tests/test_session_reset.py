from types import SimpleNamespace as NS
import json
import pytest
from lan_codex_share.session_hub import LanSessionHub
from tests.test_session_hub import FakeSessionService
from tests.test_lan_web import start_app, request, mutation_headers


class Service(FakeSessionService):
    connection = 'released'
    status = 'idle'
    queue_size = 0
    def start(self):
        self.connection = 'connected'
    def summary(self):
        return dict(super().summary(), connection=self.connection,
                    status=self.status, queue_size=self.queue_size)


def fixture_hub(tmp_path):
    old = Service('same', 'Same')
    hub = LanSessionHub([old])
    hub.start()
    old.connection = 'released'
    created = []
    metadata = {'id':'same', 'name':'Same', 'cwd':str(tmp_path)}
    def factory(row):
        fresh = Service(row['id'], row['name'])
        created.append(fresh)
        return fresh
    hub.configure_tasks(NS(client=NS(read_thread_metadata=lambda sid:dict(metadata)),
                           restore=lambda:None, close=lambda:None), factory)
    return hub, old, created


def test_reset_rebuilds_released_service_preserving_id_and_shared_membership(tmp_path):
    hub, old, created = fixture_hub(tmp_path)
    try:
        assert hub.reset_session('same', 'test')
        assert old.closed and len(created) == 1
        assert hub.thread_ids == ('same',)
        assert hub._services_by_id['same'] is created[0]
        assert hub.submit('same', 'new task', [], 'test') == 'message-same'
        assert not hub.reset_session('same', 'test')
        assert len(created) == 1
    finally: hub.close()
    assert created[0].closed


@pytest.mark.parametrize('condition', ['busy', 'queued', 'editing'])
def test_reset_refuses_active_work_without_closing_it(tmp_path, condition):
    hub, old, created = fixture_hub(tmp_path)
    if condition == 'busy': old.status = 'processing'
    if condition == 'queued': old.queue_size = 1
    if condition == 'editing': hub.history_editor = NS(is_busy=lambda sid:True)
    try:
        with pytest.raises(ValueError): hub.reset_session('same', 'test')
        assert not old.closed and not created
    finally: hub.close()


def test_reset_failed_service_clears_error_only_after_success_and_can_retry(tmp_path):
    hub, old, created = fixture_hub(tmp_path)
    hub._session_errors['same'] = 'previous failure'
    good_factory = hub._added_factory
    class Broken(Service):
        def start(self): raise ValueError('still broken')
    broken = Broken('same', 'Same')
    hub._added_factory = lambda row:broken
    try:
        with pytest.raises(ValueError, match='still broken'): hub.reset_session('same', 'test')
        assert broken.closed
        assert 'still broken' in hub.snapshot('same')['last_error']
        hub._added_factory = good_factory
        assert hub.reset_session('same', 'test')
        assert 'same' not in hub._session_errors
        assert hub.thread_ids == ('same',)
    finally: hub.close()


def test_reset_route_requires_csrf_and_confirmation(tmp_path):
    app, service, server, thread = start_app(tmp_path)
    calls = []
    service.reset_session = lambda sid, ip:calls.append(sid) or True
    body = json.dumps({'session_id':'thread-web','confirmed':True})
    try:
        assert request(server,'POST','/api/session/reset',body,{'Content-Type':'application/json'})[0] == 403
        headers = mutation_headers(server,app.csrf_token)
        assert request(server,'POST','/api/session/reset',json.dumps({'session_id':'thread-web'}),headers)[0] == 400
        status,_,data = request(server,'POST','/api/session/reset',body,headers)
        assert status == 200 and json.loads(data)['reset'] is True
        assert calls == ['thread-web']
    finally: server.shutdown(); server.server_close(); thread.join(2)
