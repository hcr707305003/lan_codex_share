"""Read-only Word body preview; no Office automation, macros or external resources."""
from io import StringIO
from pathlib import Path
import struct

from .document_extract import _docx

MAX_WORD_BYTES = 20 * 1024 * 1024
MAX_WORD_CHARS = 100_000
NOTE = '正文阅读预览，不还原原始分页、图片、样式、批注或修订；完整内容请下载原文件。'


def _slice(data, offset, size):
    if offset < 0 or size < 0 or offset + size > len(data):
        raise ValueError('Word 文档结构损坏或不完整')
    return data[offset:offset + size]


def _number(data, offset, fmt='<H'):
    return struct.unpack(fmt, _slice(data, offset, struct.calcsize(fmt)))[0]


def _body_text(word, table):
    # MS-DOC: FibBase, FibRgW, FibRgLw, FibRgFcLcb97 and CLX/PlcPcd.
    if _number(word, 0) != 0xA5EC or _number(word, 2) < 0xC1:
        raise ValueError('该旧版 DOC 格式暂不支持，请另存为 DOCX 后查看')
    flags = _number(word, 10)
    if flags & 0x0100:
        raise ValueError('加密 Word 文档无法预览，请先移除密码')
    lw = 34 + _number(word, 32) * 2
    count = _number(word, lw)
    if count < 4:
        raise ValueError('Word 文档缺少正文信息')
    chars = _number(word, lw + 2 + 3 * 4, '<I')
    if chars > MAX_WORD_CHARS:
        raise ValueError('Word 正文超过 100,000 字符预览范围，请下载原文件查看')
    pairs = lw + 2 + count * 4
    if _number(word, pairs) <= 33:
        raise ValueError('Word 文档缺少文本片段表')
    offset, size = struct.unpack('<II', _slice(word, pairs + 2 + 33 * 8, 8))
    clx = _slice(table, offset, size)
    pos = 0
    while pos < len(clx) and clx[pos] == 1:
        pos += 3 + _number(clx, pos + 1)
    if pos >= len(clx) or clx[pos] != 2:
        raise ValueError('Word 文档缺少有效的文本片段表')
    plc = _slice(clx, pos + 5, _number(clx, pos + 1, '<I'))
    if len(plc) < 4 or (len(plc) - 4) % 12:
        raise ValueError('Word 文本片段表长度无效')
    pieces = (len(plc) - 4) // 12
    cps = [_number(plc, index * 4, '<I') for index in range(pieces + 1)]
    if not cps or cps[0] != 0 or cps[-1] < chars or any(b < a for a, b in zip(cps, cps[1:])):
        raise ValueError('Word 文本片段顺序无效')
    blocks = []
    for index in range(pieces):
        start, end = cps[index:index + 2]
        if start >= chars:
            break
        length = min(end, chars) - start
        fc = _number(plc, 4 * (pieces + 1) + index * 8 + 2, '<I')
        if fc & 0x80000000:
            raise ValueError('Word 文本片段地址无效')
        compressed = bool(fc & 0x40000000)
        address = fc & 0x3FFFFFFF
        if compressed:
            if address % 2:
                raise ValueError('Word 文本片段地址无效')
            raw = _slice(word, address // 2, length)
            # FcCompressed uses these Windows-1252 substitutions, Latin-1 otherwise.
            text = ''.join(bytes([b]).decode('cp1252') if b in {
                0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8A, 0x8B, 0x8C,
                0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9A, 0x9B, 0x9C, 0x9F,
            } else chr(b) for b in raw)
        else:
            text = _slice(word, address, length * 2).decode('utf-16-le', errors='replace')
        blocks.append(text)
    return _visible_text(''.join(blocks))


def _visible_text(text):
    # Preserve field results, suppress instructions such as INCLUDETEXT/HYPERLINK.
    fields, result, hidden = [], [], 0
    for char in text:
        if char == '\x13':
            fields.append(False)
            hidden += 1
        elif char == '\x14' and fields:
            if not fields[-1]:
                hidden -= 1
            fields[-1] = True
        elif char == '\x15' and fields:
            if not fields.pop():
                hidden -= 1
        elif not hidden:
            if char in '\r\x0b\x0c':
                result.append('\n')
            elif char == '\x07':
                result.append('\t')
            elif char in '\n\t' or ord(char) >= 32:
                result.append(char)
    return ''.join(result).strip()


def read_word(path):
    path = Path(path)
    if not 0 < path.stat().st_size <= MAX_WORD_BYTES:
        raise ValueError('Word 文件为空或超过 20 MiB 预览范围，请下载原文件查看')
    if path.suffix.lower() == '.docx':
        text = _docx(path)
    else:
        from xlrd.compdoc import CompDoc
        try:
            compound = CompDoc(path.read_bytes(), logfile=StringIO())
            word = compound.get_named_stream('WordDocument')
            if word is None:
                raise ValueError('不是有效的 DOC Word 文档')
            if _number(word, 10) & 0x0100:
                raise ValueError('加密 Word 文档无法预览，请先移除密码')
            table = compound.get_named_stream('1Table' if _number(word, 10) & 0x0200 else '0Table')
            if table is None:
                raise ValueError('Word 文档缺少文本片段表，请另存为 DOCX 后查看')
            text = _body_text(word, table)
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError('DOC 文档损坏或格式暂不支持，请另存为 DOCX 后查看') from exc
    if not text.strip():
        raise ValueError('Word 文档没有可提取的正文，请下载原文件查看')
    return {'kind': 'document', 'content': text, 'warning': NOTE}
