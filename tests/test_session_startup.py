import logging
import threading

import pytest

from lan_codex_share.lan_config import LanConfig, LanConfigError, load_lan_config
from lan_codex_share.lan_main import _initial_session_hub
from lan_codex_share.lan_service import LanChatService
from lan_codex_share.session_hub import LanSessionHub
from lan_codex_share.session_projection import SessionProjection
from tests.test_lan_config import write_config
from tests.test_lan_service import FakeCodex, wait_until
from tests.test_session_hub import FakeSessionService


@pytest.mark.parametrize('value', [0, -1, True, 1.5, '4'])
def test_invalid_worker_count_is_rejected(tmp_path, value):
    import json
    path = tmp_path / 'lan.toml'
    write_config(path, tmp_path, f'session_init_workers = {json.dumps(value)}\n')
    with pytest.raises(LanConfigError, match='session_init_workers'):
        load_lan_config(path)


@pytest.mark.parametrize('configured, expected', [('', 4), ('session_init_workers = 1', 1),
                                                 ('session_init_workers = 7', 7)])
def test_configured_count_reaches_real_hub(tmp_path, configured, expected):
    from types import SimpleNamespace
    path = tmp_path / 'lan.toml'
    write_config(path, tmp_path, configured)
    config = load_lan_config(path)
    assert config.session_init_workers == expected
    hub = _initial_session_hub(config, tmp_path, SimpleNamespace(directory=tmp_path / 'uploads'))
    assert hub._session_init_workers == expected
    assert LanConfig(workspace=tmp_path).session_init_workers == 4


@pytest.mark.parametrize('workers', [1, 2, 4, 10])
def test_parallel_start_respects_limit_waits_and_preserves_order(workers):
    release, wave = threading.Event(), threading.Event()
    lock = threading.Lock()
    calls, errors = [], []
    limit = min(workers, 6)
    class Slow(FakeSessionService):
        def start(self):
            with lock:
                calls.append(self.thread_id)
                if len(calls) == limit:
                    wave.set()
            assert release.wait(5)
    hub = LanSessionHub([Slow(str(i), str(i)) for i in range(6)], session_init_workers=workers)
    def start():
        try:
            hub.start()
        except BaseException as exc:
            errors.append(exc)
    thread = threading.Thread(target=start)
    thread.start()
    try:
        assert wave.wait(3)
        assert thread.is_alive()  # Web startup must continue waiting.
        assert len(calls) == limit
        assert hub.thread_ids == ()
    finally:
        release.set()
        thread.join(5)
        hub.close()
    assert not thread.is_alive() and not errors
    assert len(calls) == 6
    assert hub.thread_ids == tuple(str(i) for i in range(6))


def test_failed_session_does_not_abort_other_sessions_and_logs_progress(caplog):
    class Broken(FakeSessionService):
        def start(self):
            raise ValueError('broken native history')
    hub = LanSessionHub([Broken('bad', 'Bad'), FakeSessionService('good', 'Good')],
                        logging.getLogger('startup-test'))
    try:
        with caplog.at_level(logging.INFO):
            hub.start()
        assert hub.thread_ids == ('bad', 'good')
        assert hub.snapshot()['selected_session_id'] == 'good'
        assert 'broken native history' in hub.snapshot('bad')['last_error']
        assert hub.session_summaries()[0]['connection'] == 'error'
        with pytest.raises(ValueError, match='broken native history'):
            hub.submit('bad', 'hello', [], 'test')
        assert hub.submit('good', 'hello', [], 'test') == 'message-good'
        assert '共享会话加载 2/2' in caplog.text
        hub.remove_shared('bad', 'test', lambda: None, ['good'])
        assert hub.thread_ids == ('good',)
    finally:
        hub.close()


def test_slow_model_query_does_not_block_history_readiness(tmp_path):
    entered, unblock = threading.Event(), threading.Event()
    class SlowModels(FakeCodex):
        def list_models(self):
            entered.set()
            assert unblock.wait(5)
            return super().list_models()
    service = LanChatService(SlowModels(), SessionProjection(tmp_path / 'uploads'))
    hub = LanSessionHub([service])
    try:
        hub.start()
        assert entered.wait(2)
        view = hub.snapshot()
        assert view['connection'] == 'connected'
        assert view['thread']['turns']
        assert view['model_catalog']  # Presets usable before upstream responds.
        assert service._worker.is_alive()
        unblock.set()
        wait_until(lambda: bool(service._model_catalog))
    finally:
        unblock.set()
        hub.close()


def test_failed_model_query_keeps_session_connected(tmp_path):
    class BrokenModels(FakeCodex):
        def list_models(self):
            raise ValueError('upstream unavailable')
    service = LanChatService(BrokenModels(), SessionProjection(tmp_path / 'uploads'))
    hub = LanSessionHub([service])
    try:
        hub.start()
        assert hub.snapshot()['connection'] == 'connected'
        assert hub.snapshot()['model_catalog']
    finally:
        hub.close()
