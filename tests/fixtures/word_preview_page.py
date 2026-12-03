"""Temporary Word UI samples; fake conversations, no live Codex connection."""
from pathlib import Path
import sys
import tempfile
import threading
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from tests.test_lan_web import FakeService
from tests.test_word_preview import doc_bytes
from tests.test_document_store import docx_bytes
from lan_codex_share.lan_web import LanWebApplication
from lan_codex_share.lan_store import ImageStore


def main():
    with tempfile.TemporaryDirectory(prefix='word-preview-ui-') as temporary:
        root = Path(temporary)
        (root / '接口说明.doc').write_bytes(doc_bytes('企业服务 API 文档\r\r一、接口概览\r本文展示企业列表和详情接口。\r\r二、请求示例\rGET /api/companies\rAuthorization: Bearer example\r\r三、返回字段\r企业名称\x07企业状态\r演示企业\x07已启用\r\r' + '这是用于检查换行和阅读行距的合成文档内容。' * 30))
        (root / '说明.docx').write_bytes(docx_bytes('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>DOCX 正文预览</w:t></w:r></w:p></w:body></w:document>'))
        (root / '旧文件.doc').write_bytes(b'bad')
        class Service(FakeService):
            def snapshot(self, *args, **kwargs):
                value = super().snapshot(*args, **kwargs)
                value['thread'] = {'id': 'thread-web', 'name': 'Word 文档预览（模拟会话）',
                    'turns': [{'id': 'turn', 'status': 'completed', 'items': [
                        {'id': 'answer', 'type': 'agentMessage', 'text': '\n\n'.join(
                            f'[{name}]({(root / name).as_posix()})' for name in ['接口说明.doc', '说明.docx', '旧文件.doc'])}]}]}
                return value
        app = LanWebApplication(Service(), ImageStore(root / 'images', 10485760, 4),
            {'127.0.0.1', 'localhost'}, max_request_bytes=2 * 1024 * 1024, workspace=root)
        server = app.create_server('127.0.0.1', 0)
        stop = root / 'stop'
        print(f'PREVIEW_URL=http://127.0.0.1:{server.server_port}\nSTOP_FILE={stop}', flush=True)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 900
            while time.monotonic() < deadline and not stop.exists():
                time.sleep(.5)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(2)


if __name__ == '__main__':
    from multiprocessing import freeze_support
    freeze_support()
    main()
