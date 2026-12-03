import struct

import pytest

from lan_codex_share.word_preview import _body_text, _visible_text, read_word


def word_streams(text='接口文档\rHello API\r', *, compressed=False, flags=0):
    raw = text.encode('cp1252' if compressed else 'utf-16-le')
    chars = len(raw) if compressed else len(raw) // 2
    word = bytearray(4096)
    struct.pack_into('<HH', word, 0, 0xA5EC, 0xC1)
    struct.pack_into('<H', word, 10, flags)
    struct.pack_into('<H', word, 32, 14)
    struct.pack_into('<H', word, 62, 22)
    struct.pack_into('<I', word, 76, chars)
    struct.pack_into('<H', word, 152, 93)
    fc = 0x40000000 | 2048 if compressed else 1024
    plc = struct.pack('<IIHIH', 0, chars, 0, fc, 0)
    clx = b'\x02' + struct.pack('<I', len(plc)) + plc
    struct.pack_into('<II', word, 154 + 33 * 8, 0, len(clx))
    word[1024:1024 + len(raw)] = raw
    return bytes(word), clx.ljust(4096, b'\0')


def doc_bytes(text='接口文档\rHello API\r'):
    """Small synthetic OLE with two regular streams, no user data or Office dependency."""
    word, table = word_streams(text)
    end, free = 0xFFFFFFFE, 0xFFFFFFFF
    header = bytearray(512)
    header[:8] = bytes.fromhex('d0cf11e0a1b11ae1')
    struct.pack_into('<HHHHH', header, 24, 0x3E, 3, 0xFFFE, 9, 6)
    struct.pack_into('<IIIIIIIII', header, 40, 0, 1, 16, 0, 4096, end, 0, end, 0)
    struct.pack_into('<109I', header, 76, 17, *([free] * 108))
    directory = bytearray(512)
    for index, (name, kind, start, size, right, child) in enumerate([
        ('Root Entry', 5, end, 0, free, 1),
        ('WordDocument', 2, 0, 4096, 2, free),
        ('0Table', 2, 8, 4096, free, free),
    ]):
        pos = index * 128
        label = (name + '\0').encode('utf-16-le')
        directory[pos:pos + len(label)] = label
        struct.pack_into('<HBBIII', directory, pos + 64, len(label), kind, 1, free, right, child)
        struct.pack_into('<IQ', directory, pos + 116, start, size)
    fat = [free] * 128
    for first in (0, 8):
        for sector in range(first, first + 8):
            fat[sector] = sector + 1 if sector < first + 7 else end
    fat[16], fat[17] = end, 0xFFFFFFFD
    return bytes(header) + word + table + bytes(directory) + struct.pack('<128I', *fat)


def test_binary_doc_reads_unicode_and_field_results(tmp_path):
    path = tmp_path / '接口.doc'
    original = doc_bytes('接口说明\r\x13HYPERLINK hidden\x14公开文字\x15\rA\x07B\r')
    path.write_bytes(original)
    result = read_word(path)
    assert result['kind'] == 'document'
    assert result['content'] == '接口说明\n公开文字\nA\tB'
    assert '原始分页' in result['warning']
    assert path.read_bytes() == original


def test_compressed_doc_and_nested_fields():
    word, table = word_streams('API “example” ŠŒšœŸ\r', compressed=True)
    assert _body_text(word, table) == 'API “example” ŠŒšœŸ'
    assert _visible_text('a\x13code\x13nested\x14hidden\x15\x14visible\x15b') == 'avisibleb'


def test_mixed_pieces_only_return_main_document_and_skip_format_records():
    word, _ = word_streams()
    word = bytearray(word)
    word[1024:1028] = '正文'.encode('utf-16-le')
    word[1100:1107] = b' APIend'
    struct.pack_into('<I', word, 76, 6)  # Exclude trailing footnote characters.
    plc = struct.pack('<III', 0, 2, 9) + struct.pack('<HIH', 0, 1024, 0) + struct.pack('<HIH', 0, 0x40000000 | 2200, 0)
    clx = b'\x01\x02\x00xx' + b'\x02' + struct.pack('<I', len(plc)) + plc
    struct.pack_into('<II', word, 154 + 33 * 8, 0, len(clx))
    assert _body_text(word, clx) == '正文 API'


def test_rejects_reversed_piece_positions():
    word, table = map(bytearray, word_streams())
    struct.pack_into('<I', table, 5, 5)
    with pytest.raises(ValueError, match='片段顺序'):
        _body_text(word, table)


@pytest.mark.parametrize('change, message', [
    (lambda w, t: struct.pack_into('<H', w, 10, 0x100), '加密'),
    (lambda w, t: struct.pack_into('<I', w, 76, 100001), '100,000'),
    (lambda w, t: struct.pack_into('<I', t, 15, 0xFFFFFFFF), '片段地址'),
    (lambda w, t: struct.pack_into('<I', w, 154 + 33 * 8, 99999), '结构损坏'),
])
def test_rejects_encryption_oversize_and_invalid_offsets(change, message):
    w, t = map(bytearray, word_streams())
    change(w, t)
    with pytest.raises(ValueError, match=message):
        _body_text(w, t)


def test_docx_body_and_invalid_binary(tmp_path):
    from tests.test_document_store import docx_bytes
    path = tmp_path / '说明.docx'
    path.write_bytes(docx_bytes('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>正文 &lt;script&gt;</w:t></w:r></w:p></w:body></w:document>'))
    assert read_word(path)['content'] == '正文 <script>'
    path = tmp_path / '损坏.doc'
    path.write_bytes(b'not an OLE document')
    with pytest.raises(ValueError, match='损坏'):
        read_word(path)


def test_word_http_preview_failure_download_and_boundary(tmp_path):
    import json
    from urllib.parse import quote
    from tests.test_lan_web import start_app, request
    path = tmp_path / '接口.doc'
    path.write_bytes(doc_bytes())
    app, service, server, thread = start_app(tmp_path)
    try:
        url = '/api/files/view?path=' + quote(str(path))
        status, _, body = request(server, 'GET', url)
        assert status == 200
        assert json.loads(body)['content'] == '接口文档\nHello API'
        path.write_bytes(b'bad')
        status, _, body = request(server, 'GET', url)
        assert status == 200
        assert json.loads(body)['kind'] == 'download'
        assert '损坏' in json.loads(body)['warning']
        assert request(server, 'GET', '/api/files/download?path=' + quote(str(path)))[2] == b'bad'
        assert request(server, 'GET', '/api/files/view?path=' + quote(str(tmp_path.parent / 'outside.doc')))[0] == 404
    finally:
        server.shutdown()
        server.server_close()
        thread.join(2)
