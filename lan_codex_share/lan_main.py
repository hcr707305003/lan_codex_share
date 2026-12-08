from __future__ import annotations

from uuid import UUID

import argparse
from contextlib import AbstractContextManager
import hashlib
import importlib
import logging
from logging.handlers import RotatingFileHandler
import os
from pathlib import Path
import shutil
import socket
import sys
import threading
import time

import psutil

from .codex_client import CodexClient, CodexClientError
from .lan_app_server import AppServerHost, AppServerHostError
from .lan_access import is_lan_client
from .lan_config import LanConfigError, load_lan_config
from .lan_service import LanChatService
from .lan_store import ImageStore
from .document_store import DocumentStore, MAX_TOTAL_BYTES
from .lan_web import LanWebApplication
from .session_hub import LanSessionHub
from .session_tasks import SessionTasks
from .project_profiles import ProjectProfiles
from .session_projection import SessionProjection
from .state_store import StateStore
from .share_instance import write_instance, remove_instance


def _lock_stream(stream, platform_name: str | None = None) -> None:
    platform_name = platform_name or os.name
    if platform_name == "nt":
        lock_module = importlib.import_module("msvcrt")
        stream.seek(0)
        lock_module.locking(stream.fileno(), lock_module.LK_NBLCK, 1)
        return
    lock_module = importlib.import_module("fcntl")
    lock_module.flock(stream.fileno(), lock_module.LOCK_EX | lock_module.LOCK_NB)


def _unlock_stream(stream, platform_name: str | None = None) -> None:
    platform_name = platform_name or os.name
    if platform_name == "nt":
        lock_module = importlib.import_module("msvcrt")
        stream.seek(0)
        lock_module.locking(stream.fileno(), lock_module.LK_UNLCK, 1)
        return
    lock_module = importlib.import_module("fcntl")
    lock_module.flock(stream.fileno(), lock_module.LOCK_UN)


class SingleInstanceLock(AbstractContextManager):
    def __init__(self, path: Path):
        self.path = path
        self._stream = None

    def __enter__(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._stream = self.path.open("a+b")
        if self._stream.seek(0, 2) == 0:
            self._stream.write(b"0")
            self._stream.flush()
        self._stream.seek(0)
        try:
            _lock_stream(self._stream)
        except OSError as exc:
            self._stream.close()
            self._stream = None
            raise RuntimeError("局域网共享 Codex 会话服务已经在运行") from exc
        return self

    def __exit__(self, exc_type, exc, traceback):
        if self._stream:
            try:
                _unlock_stream(self._stream)
            finally:
                self._stream.close()
                self._stream = None
        return False


def _configure_logging(runtime: Path, level: str) -> None:
    runtime.mkdir(parents=True, exist_ok=True)
    file_handler = RotatingFileHandler(runtime / "server.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8")
    console = logging.StreamHandler()
    logging.basicConfig(
        level=getattr(logging, level, logging.INFO),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
        handlers=[file_handler, console],
        force=True,
    )


def local_private_addresses() -> set[str]:
    addresses = {"127.0.0.1", "::1"}
    for entries in psutil.net_if_addrs().values():
        for entry in entries:
            value = str(entry.address).split("%", 1)[0]
            if entry.family in {socket.AF_INET, socket.AF_INET6} and is_lan_client(value):
                addresses.add(value)
    return addresses


def _share_urls(addresses, port: int) -> list[str]:
    return [f"http://{address}:{port}/" for address in sorted(set(addresses)) if ":" not in address and address != "127.0.0.1"] or [
        f"http://127.0.0.1:{port}/"
    ]


def _session_state_path(runtime: Path, session_id: str | None) -> Path:
    if not session_id:
        return runtime / "state.json"
    digest = hashlib.sha256(session_id.encode("utf-8")).hexdigest()[:16]
    return runtime / "sessions" / f"{digest}.json"


def _chat_service(
    config,
    runtime: Path,
    image_store: ImageStore,
    session_id: str | None,
    *,
    workspace: Path | None = None,
    label: str = "局域网共享 Codex 会话",
    logger_name: str = "lan.service",
    document_store=None,
) -> LanChatService:
    state = StateStore(_session_state_path(runtime, session_id))
    if session_id:
        state.set_thread_id(session_id)
    projection = SessionProjection(image_store.directory, document_store=document_store)
    codex = CodexClient(
        workspace or config.workspace,
        state,
        config.turn_timeout_seconds,
        thread_name=label,
        remote_url=None if session_id and ((runtime / "imported_sessions" / session_id).is_file() or UUID(session_id).version == 4) else f"ws://127.0.0.1:{config.app_server_port}",
        strict_resume=True,
        sandbox_mode=config.permission_mode,
    )
    service = LanChatService(codex, projection, logging.getLogger(logger_name), document_store=document_store)
    service.thread_id = session_id
    return service


def _build_session_hub(config, runtime: Path, image_store: ImageStore, document_store=None) -> LanSessionHub:
    hub = _initial_session_hub(config, runtime, image_store, document_store)
    hub.profiles = ProjectProfiles(runtime / 'project_profiles.json')
    client = CodexClient(
        config.workspace, StateStore(runtime / 'tasks-client.json'), config.turn_timeout_seconds,
        remote_url=f'ws://127.0.0.1:{config.app_server_port}', strict_resume=True,
        sandbox_mode=config.permission_mode,
    )

    def factory(entry):
        raw = entry.get('cwd')
        if not isinstance(raw, str) or not raw.strip() or not Path(raw).is_dir():
            raise ValueError('Session 工作目录不存在')
        return _chat_service(config, runtime, image_store, entry['id'], workspace=Path(raw).resolve(),
                             label=entry.get('name') or 'Codex Session', document_store=document_store)

    from .config_write import SessionConfigStore
    tasks = SessionTasks(runtime / 'shared_sessions.json', client, config.workspace,
                         hub.register_session, lambda: hub.thread_ids,
                         config_store=SessionConfigStore(config.config_path) if config.config_path else None,
                         hub=hub)
    from .session_migration import SessionMigration
    hub.migration = SessionMigration(tasks, ownership_dir=runtime / 'imported_sessions',
        registration_client_factory=lambda: CodexClient(config.workspace,
            StateStore(runtime / 'migration-client.json'), sandbox_mode=config.permission_mode))
    hub.configure_tasks(tasks, factory)
    from .history_edit import HistoryEditor
    hub.history_editor = HistoryEditor(hub, hub.migration)
    return hub


def _initial_session_hub(config, runtime: Path, image_store: ImageStore, document_store=None) -> LanSessionHub:
    if config.discover_all_sessions:
        catalog = CodexClient(
            config.workspace,
            StateStore(runtime / "catalog.json"),
            config.turn_timeout_seconds,
            remote_url=f"ws://127.0.0.1:{config.app_server_port}",
            strict_resume=True,
            sandbox_mode=config.permission_mode,
            logger=logging.getLogger("lan.catalog.client"),
        )

        def create_service(metadata):
            session_id = str(metadata.get("id") or "").strip()
            raw_cwd = metadata.get("cwd")
            if not session_id or not isinstance(raw_cwd, str) or not raw_cwd.strip():
                raise ValueError("Session 目录缺少 ID 或工作目录")
            workspace = Path(raw_cwd).expanduser().resolve()
            if not workspace.is_dir():
                raise ValueError(f"Session 工作目录不存在：{workspace}")
            label = str(metadata.get("name") or metadata.get("preview") or "Codex Session")
            return _chat_service(
                config,
                runtime,
                image_store,
                session_id,
                workspace=workspace,
                label=label,
                logger_name=f"lan.service.{hashlib.sha256(session_id.encode('utf-8')).hexdigest()[:8]}",
                document_store=document_store,
            )

        return LanSessionHub(
            catalog_client=catalog,
            service_factory=create_service,
            logger=logging.getLogger("lan.sessions"),
        )

    configured_sessions: tuple[str | None, ...] = (
        (None,) if config.auto_session else (config.session_ids or ())
    )
    services = [
        _chat_service(
            config,
            runtime,
            image_store,
            session_id,
            label=f"局域网共享 Codex 会话 {index}" if len(configured_sessions) > 1 else "局域网共享 Codex 会话",
            logger_name=f"lan.service.{index}",
            document_store=document_store,
        )
        for index, session_id in enumerate(configured_sessions, start=1)
    ]
    return LanSessionHub(services, logging.getLogger("lan.sessions"),
                         session_init_workers=config.session_init_workers)


def run(config_path: str | Path, *, stop_event=None, on_ready=None, on_owned=None) -> int:
    config_path = Path(config_path).expanduser().resolve()
    runtime = config_path.parent / "runtime" / "lan"
    try:
        config = load_lan_config(config_path)
    except LanConfigError as exc:
        print(f"配置错误：{exc}", file=sys.stderr)
        print(f"请将 lan_config.example.toml 复制为：{config_path}", file=sys.stderr)
        return 2

    _configure_logging(runtime, config.log_level)
    if not (shutil.which("codex.cmd") or shutil.which("codex.exe") or shutil.which("codex")):
        logging.error("找不到 codex 命令，请先安装并登录 Codex CLI")
        return 3

    addresses = local_private_addresses()
    allowed_hosts = set(addresses) | {"localhost", socket.gethostname().lower()}
    if config.host not in {"0.0.0.0", "::"}:
        allowed_hosts.add(config.host)

    image_store = ImageStore(runtime / "uploads", config.max_image_bytes, config.max_images)
    document_store = DocumentStore(runtime / 'documents', config.max_document_bytes, config.max_documents)
    app_server = AppServerHost(
        "127.0.0.1",
        config.app_server_port,
        cwd=config.workspace,
        logger=logging.getLogger("lan.app_server"),
        hide_console=stop_event is not None,
    )
    hub = _build_session_hub(config, runtime, image_store, document_store)
    request_limit = config.max_images * ((config.max_image_bytes + 2) // 3 * 4) + 1024 * 1024
    request_limit = min(256 * 1024 * 1024, request_limit + (min(MAX_TOTAL_BYTES, config.max_documents * config.max_document_bytes) + 2) // 3 * 4 + config.max_documents * 4)
    server = None
    try:
        with SingleInstanceLock(runtime / "server.lock"):
            try:
                app = LanWebApplication(
                    hub,
                    image_store,
                    allowed_hosts,
                    max_request_bytes=request_limit,
                    document_store=document_store,
                    workspace=config.workspace,
                    preview_roots=config.preview_roots,
                    password=config.password,
                    auth_state_path=runtime / "auth.json",
                    public_origin=config.public_origin,
                    cloudflare_origin=config.cloudflare_origin,
                    frp_origin=config.frp_origin,
                    app_server_port=config.app_server_port,
                    notify_on_task_complete=config.notify_on_task_complete,
                    logger=logging.getLogger("lan.web"),
                )
                app_server.start()
                try:
                    write_instance(config_path, app_server, config.port)
                except (OSError, ValueError, psutil.Error):
                    logging.warning('无法记录本地实例信息；桌面客户端将仅使用实时进程信息识别 Share')
                if on_owned is not None:
                    on_owned(app_server._owned_processes)
                started = time.monotonic()
                logging.info('正在初始化共享会话（最多 %s 个线程并行）…', config.session_init_workers)
                hub.start()
                logging.info('共享会话初始化结束：%.2f 秒', time.monotonic() - started)
                server = app.create_server(config.host, config.port)
                actual_port = int(server.server_address[1])
                print("=" * 72)
                print("局域网共享 Codex 会话已启动")
                print("动态反代：在分享地址后添加 /proxy/localhost:端口/ 或 /proxy/内网IP:端口/，无需登记服务。")
                if not config.password:
                    logging.warning("动态反代未设置项目密码：访问者可操作可达的本机及内网 HTTP 服务；这些操作不受 Codex permission_mode 限制。")
                for label, entry in (("Cloudflare", config.cloudflare_origin), ("frp", config.frp_origin), ("兼容入口", config.public_origin)):
                    if entry:
                        print(f"{label} 公网分享地址：{entry}/")
                if config.public_origins:
                    if any(entry.startswith("http://") for entry in config.public_origins):
                        logging.warning("HTTP 公网入口未加密浏览器到服务器的密码、Cookie 和会话内容；frp TLS 只保护 frpc/frps 链路，敏感使用请配置 HTTPS。")
                    if config.password:
                        print("公网访问保护：项目密码登录")
                    else:
                        logging.warning("公网入口未设置项目密码：任何访问者均可查看会话、读取授权文件、发送任务，并按 %s 权限操作本机。请尽快设置 password 后重启。", config.permission_mode)
                for url in _share_urls(addresses, actual_port):
                    print(f"分享地址：{url}")
                print(f"共享模式：{'全部 Session（项目分组）' if config.discover_all_sessions else '固定/自动 Session'}")
                print(f"Session 数量：{len(hub.thread_ids)}")
                for index, thread_id in enumerate(hub.thread_ids, start=1):
                    print(f"Session {index}：{thread_id}")
                if getattr(sys, "frozen", False):
                    cli_command = f'"{sys.executable}" cli --config="{config_path}"'
                else:
                    cli_command = f'python -m lan_codex_share cli --config="{config_path}"'
                print(f"本机 CLI：{cli_command}（连接 127.0.0.1:{config.app_server_port}）")
                print(f"工作目录：{config.workspace}")
                print(f"权限：{config.permission_mode} / approval never")
                visitors = "项目密码登录后的访问者" if config.password else "任何访问者（无需登录）"
                if config.permission_mode == "danger-full-access":
                    print(f"警告：{visitors}可以修改本机项目和工作区外文件。")
                elif config.permission_mode == "workspace-write":
                    print(f"警告：{visitors}可以修改工作区文件。")
                else:
                    print(f"提示：{visitors}可以读取授权范围内的文件。")
                print("若其他设备无法连接，请检查操作系统防火墙，并允许 Python/Codex 访问局域网。")
                print("按 Ctrl+C 停止服务。")
                print("=" * 72)
                logging.info("LAN Shared Codex Session listening on %s:%s", config.host, actual_port)
                finished = threading.Event()

                def watch_stop():
                    while not finished.is_set():
                        if stop_event.wait(0.2):
                            if not finished.is_set():
                                server.shutdown()
                            return

                watcher = None
                if stop_event is not None:
                    watcher = threading.Thread(target=watch_stop, daemon=True)
                    watcher.start()
                try:
                    if on_ready is not None:
                        on_ready()
                    server.serve_forever(poll_interval=0.5)
                finally:
                    finished.set()
            except KeyboardInterrupt:
                logging.info("正在关闭局域网共享 Codex 会话服务")
            except (OSError, ValueError, CodexClientError, AppServerHostError) as exc:
                logging.error("启动失败：%s", exc)
                return 4
            finally:
                remove_instance(config_path)
                if server:
                    server.stopping.set()  # type: ignore[attr-defined]
                    server.server_close()
                hub.close()
                app_server.close()
    except RuntimeError as exc:
        logging.error("%s", exc)
        return 5
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="局域网共享 Codex 会话")
    parser.add_argument("--config", default="lan_config.toml")
    args = parser.parse_args(argv)
    config_path = Path(args.config).expanduser()
    if not config_path.is_absolute():
        config_path = Path.cwd() / config_path
    return run(config_path)


if __name__ == "__main__":
    raise SystemExit(main())
