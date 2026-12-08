'use strict';

let csrf = document.querySelector('meta[name="csrf-token"]').content;
const authGate = document.getElementById('auth-gate');
const authForm = document.getElementById('auth-form');
const authPassword = document.getElementById('auth-password');
const authMessage = document.getElementById('auth-message');
const authSubmit = document.getElementById('auth-submit');
const timeline = document.getElementById('timeline');
const scrollToBottomButton = document.getElementById('scroll-to-bottom');
const input = document.getElementById('input');
const imageInput = document.getElementById('images');
const previews = document.getElementById('previews');
const composer = document.querySelector('.composer');
const composerRegion = document.querySelector('.composer-region');
const taskNotifications = new TaskNotifications(document.getElementById('task-notifications'));
const notice = document.getElementById('notice');
const queueNode = document.getElementById('queue');
const sendButton = document.getElementById('send');
const connectionPill = document.getElementById('connection-pill');
const connectionLabel = document.getElementById('connection-label');
const processingBanner = document.getElementById('processing-banner');
const queuePanel = document.getElementById('queue-panel');
const queueCount = document.getElementById('queue-count');
const queueList = document.getElementById('queue-list');
const sessionControl = document.getElementById('session-control');
const sessionSelect = document.getElementById('session-select');
const projectList = document.getElementById('project-list');
const modelControl = document.getElementById('model-control');
const modelToggle = document.getElementById('model-toggle');
const modelPanel = document.getElementById('model-panel');
const modelCurrent = document.getElementById('model-current');
const modelSelect = document.getElementById('model-select');
const effortSelect = document.getElementById('effort-select');
const speedSelect = document.getElementById('speed-select');
const modelHelp = document.getElementById('model-help');
const modelApply = document.getElementById('model-apply');
const sidebarThread = document.getElementById('sidebar-thread');
const sidebarTitle = document.getElementById('sidebar-title');
const threadTitle = document.getElementById('thread-title');
const workspacePath = document.getElementById('workspace-path');
const workspaceName = document.getElementById('workspace-name');
const menuToggle = document.getElementById('menu-toggle');
const taskMenu = document.getElementById('task-menu');
const clearQueueButton = document.getElementById('clear-queue');
const releaseSessionButton = document.getElementById('release-session');
const reconnectSessionButton = document.getElementById('reconnect-session');
const resyncButton = document.getElementById('resync');
const cancelButton = document.getElementById('cancel');
const sidebar = document.getElementById('sidebar');
const mobileScrim = document.getElementById('mobile-scrim');
const appShell = document.querySelector('.app-shell');
const mainPanel = document.querySelector('.main-panel');
const filePreview = document.getElementById('file-preview');
const filePreviewTitle = document.getElementById('file-preview-title');
const filePreviewPath = document.getElementById('file-preview-path');
const filePreviewBody = document.getElementById('file-preview-body');
const filePreviewDownload = document.getElementById('file-preview-download');
const imageLightbox = document.getElementById('image-lightbox');
const imageLightboxTitle = document.getElementById('image-lightbox-title');
const imageLightboxStage = document.getElementById('image-lightbox-stage');
const imageLightboxImage = document.getElementById('image-lightbox-image');
const imageLightboxError = document.getElementById('image-lightbox-error');
const imageLightboxClose = document.getElementById('image-lightbox-close');

let selectedFiles = [];
const sessionDrafts = new Map();
let sendingMessage = false;
let previewObjectUrls = [];
let lastVersion = -1;
let latestSnapshot = null;
let selectedSessionId = new URL(window.location.href).searchParams.get('session') || '';
let projectNavigationSignature = '';
let selectionGeneration = 0;
let composing = false;
let refreshing = false;
let refreshQueued = false;
let refreshController = null;
let refreshTimer = null;
let dragDepth = 0;
let currentFileReference = null;
let previewReturnFocus = null;
let previewRequestId = 0;
let lightboxReturnFocus = null;
let events = null;
let deltaStreamReady = false;
let streamRevision = 0;
let appAuthenticated = false;
const manuallyExpanded = new Set();
const manuallyCollapsed = new Set();
const collapsedProjects = new Set();
const allowedImageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
let maxImageBytes = 10 * 1024 * 1024;
let maxImages = 4;
let maxDocumentBytes = 20 * 1024 * 1024;
let maxDocuments = 5;
let maxRequestBytes = 256 * 1024 * 1024;
const documentExtensions = new Set(['md', 'txt', 'html', 'htm', 'css', 'js', 'ts', 'jsx', 'tsx', 'vue', 'py', 'java', 'go', 'php', 'sh', 'ps1', 'json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'sql', 'log', 'svg', 'zip', 'tar.gz', 'docx', 'pdf', 'xlsx', 'xls']);
const maxRenderedJson = 100 * 1024;
const bottomRevealThreshold = 160;
const historyTimeline = new HistoryTimeline({
  root: timeline, renderTurn,
  fetchPage: (before, signal) => fetchHistoryPage(before, signal),
  onError: error => setNotice(error.message, true),
});

function timelineBottomDistance() {
  return Math.max(0, timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight);
}

function syncScrollToBottomButton() {
  const scrollable = timeline.scrollHeight > timeline.clientHeight + 1;
  scrollToBottomButton.hidden = !scrollable || timelineBottomDistance() <= bottomRevealThreshold;
}

function scrollTimelineToBottom() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  timeline.scrollTo({top: timeline.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth'});
}

function openImageLightbox(src, name, trigger) {
  lightboxReturnFocus = trigger;
  const label = name || '会话图片';
  imageLightboxTitle.textContent = label;
  imageLightboxImage.alt = label;
  imageLightboxImage.hidden = false;
  imageLightboxError.hidden = true;
  imageLightboxImage.src = src;
  if (!imageLightbox.open) imageLightbox.showModal();
  imageLightboxClose.focus({preventScroll: true});
}

function closeImageLightbox({restoreFocus = true} = {}) {
  if (!imageLightbox.open) return;
  const returnFocus = lightboxReturnFocus;
  lightboxReturnFocus = null;
  imageLightbox.close();
  imageLightboxImage.removeAttribute('src');
  imageLightboxError.hidden = true;
  if (!restoreFocus) return;
  const target = returnFocus?.isConnected ? returnFocus : timeline;
  if (target === timeline) timeline.tabIndex = -1;
  target.focus({preventScroll: true});
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function icon(name, className = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (className) svg.setAttribute('class', className);
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

function statusValue(status) {
  if (status && typeof status === 'object') return String(status.type || status.status || '');
  return String(status || '');
}

function stateLabel(status) {
  const value = statusValue(status);
  return ({
    queued: '排队中', processing: '处理中', streaming: '生成中', inProgress: '处理中',
    completed: '已完成', failed: '失败', interrupted: '已中断', cancelled: '已取消', idle: '空闲',
    released: '已释放',
  })[value] || value || '等待中';
}

function setNotice(text, isError = false) {
  notice.textContent = text;
  notice.classList.toggle('error', isError);
}

function showAuthentication(message = '', isError = false) {
  taskNotifications.reset();
  appAuthenticated = false;
  publicEntryItems = [];
  renderPublicEntries();
  refreshQueued = false;
  selectionGeneration += 1;
  refreshController?.abort();
  clearTimeout(refreshTimer); refreshTimer = null;
  historyTimeline.reset();
  latestSnapshot = null; lastVersion = -1;
  if (events) { events.close(); events = null; }
  deltaStreamReady = false;
  appShell.inert = true;
  appShell.setAttribute('aria-hidden', 'true');
  authGate.hidden = false;
  authMessage.textContent = message;
  authMessage.classList.toggle('error', isError);
  requestAnimationFrame(() => authPassword.focus({preventScroll: true}));
}

function hideAuthentication() {
  authGate.hidden = true;
  appShell.inert = false;
  appShell.removeAttribute('aria-hidden');
  authMessage.textContent = '';
  authMessage.classList.remove('error');
  authPassword.value = '';
}

function handleUnauthorized(response) {
  if (response.status !== 401) return false;
  showAuthentication('登录状态已失效，请重新输入密码。', true);
  return true;
}

async function authenticationStatus() {
  const response = await fetch('/api/auth/status', {cache: 'no-store'});
  let result = {};
  try { result = await response.json(); } catch (_) { /* use generic error */ }
  if (!response.ok) throw new Error(result.error || '无法检查登录状态');
  const currentCsrf = response.headers.get('X-CSRF-Token');
  if (currentCsrf) csrf = currentCsrf;
  taskNotifications.setEnabled(result.notify_on_task_complete === true && result.authenticated === true);
  const limits = result.upload_limits;
  if (limits) {
    maxImageBytes = limits.max_image_bytes;
    maxImages = limits.max_images;
    maxDocumentBytes = limits.max_document_bytes;
    maxDocuments = limits.max_documents;
    maxRequestBytes = limits.max_request_bytes;
  }
  return result;
}

function displayTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('zh-CN', {hour: '2-digit', minute: '2-digit'}).format(date);
}

function shortId(value) {
  const id = String(value || '');
  return id.length > 18 ? `${id.slice(0, 8)}…${id.slice(-6)}` : id;
}

function sessionStatusLabel(session) {
  if (session.connection === 'error') return '加载失败';
  if (session.connection === 'released') return '已释放';
  if (session.status === 'processing') return '处理中';
  const queued = Number(session.queue_size || 0);
  if (queued) return `排队 ${queued}`;
  if (session.connection === 'not_loaded') return '未连接';
  if (session.connection !== 'connected') return '连接中断';
  return '空闲';
}

function sessionNavigationState(session) {
  if (session.connection === 'error') return 'error';
  if (session.connection === 'released') return 'released';
  if (session.status === 'processing') return 'processing';
  if (session.connection === 'not_loaded') return 'not-loaded';
  if (session.connection !== 'connected') return 'disconnected';
  return 'idle';
}

function renderProjectNavigation(snapshot, selected) {
  sessionControl.hidden = true;
  const projects = Array.isArray(snapshot.projects) && snapshot.projects.length ? snapshot.projects : [
    {id: 'shared', name: '共享会话', sessions: snapshot.sessions || []},
  ];
  const signature = JSON.stringify([selected, projects.map(project => [
    project.id, project.name, project.cwd, project.revision,
    (project.sessions || []).map(session => [
      session.thread_id, session.name, session.status, session.connection, session.queue_size, session.error,
    ]),
  ])]);
  if (signature === projectNavigationSignature) return;
  projectNavigationSignature = signature;
  const fragment = document.createDocumentFragment();
  for (const project of projects) {
    const projectId = String(project.id || project.cwd || project.name || 'project');
    const sessions = Array.isArray(project.sessions) ? project.sessions : [];
    const details = el('details', 'project-group');
    details.open = !collapsedProjects.has(projectId);
    const summary = document.createElement('summary');
    summary.title = String(project.cwd || project.name || 'Codex 项目');
    summary.append(icon('chevron'));
    summary.append(el('span', 'project-heading', project.name || '未分配项目'));
    summary.append(el('span', 'project-count', String(sessions.length)));
    if (project.cwd) {
      const info = el('button', 'project-info-button', '说明');
      info.type = 'button'; info.title = `项目说明：${project.name}`;
      info.setAttribute('aria-label', info.title);
      info.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); projectProfiles.open(project); closeSidebar(); });
      summary.append(info);
    }
    details.append(summary);
    const sessionNodes = el('div', 'project-sessions');
    for (const session of sessions) {
      const id = String(session.thread_id || '');
      if (!id) continue;
      const row = el('div', 'task-entry-row');
      const button = el('button', `task-entry${id === selected ? ' active' : ''}`);
      button.type = 'button';
      button.dataset.sessionId = id;
      button.dataset.state = sessionNavigationState(session);
      if (id === selected) button.setAttribute('aria-current', 'page');
      const name = String(session.name || id);
      const status = sessionStatusLabel(session);
      button.title = `${name}\n${id}\n${status}`;
      button.append(el('span', 'task-name', name));
      button.append(el('span', 'task-id', `${shortId(id)} · ${status}`));
      button.addEventListener('click', () => {
        selectSession(id);
        closeSidebar();
      });
      row.append(button);
      const connection = String(session.connection || '');
      if (id) {
        const reconnect = false;
        const action = el('button', 'session-connection-action');
        action.type = 'button';
        action.dataset.action = reconnect ? 'reconnect' : 'release';
        const blocked = !reconnect && (session.status === 'processing' || Number(session.queue_size || 0) > 0);
        action.disabled = blocked;
        action.title = blocked
          ? '任务与队列结束后才可移出共享'
          : '移出共享并释放 Session';
        action.setAttribute('aria-label', `${action.title}：${name}`);
        action.append(icon(reconnect ? 'link' : 'unlink'));
        action.addEventListener('click', event => {
          event.stopPropagation();
          changeSessionConnection(id, reconnect, action);
        });
        row.append(action);
      }
      sessionNodes.append(row);
    }
    details.append(sessionNodes);
    details.addEventListener('toggle', () => {
      if (details.open) collapsedProjects.delete(projectId);
      else collapsedProjects.add(projectId);
    });
    fragment.append(details);
  }
  if (!projects.length) fragment.append(el('div', 'empty-state sidebar-empty', '没有可共享的 Codex Session'));
  projectList.replaceChildren(fragment);
}

function renderSessionSelector(snapshot) {
  const selected = String(snapshot.selected_session_id || snapshot.thread_id || '');
  if (selected !== (selectedSessionId || '')) {
    sessionDrafts.set(selectedSessionId, {text: input.value, files: [...selectedFiles]});
    const draft = sessionDrafts.get(selected);
    input.value = draft?.text || ''; selectedFiles = [...(draft?.files || [])]; renderPreviews();
  }
  renderProjectNavigation(snapshot, selected);
  {
    selectedSessionId = selected;
    const url = new URL(window.location.href);
    if (selected) url.searchParams.set('session', selected);
    else url.searchParams.delete('session');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
}

function clipText(value, limit = maxRenderedJson) {
  const text = String(value ?? '');
  return text.length > limit ? `${text.slice(0, limit)}\n…[浏览器显示已截断]` : text;
}

function safeJson(value) {
  try { return clipText(JSON.stringify(value, null, 2)); }
  catch (_) { return '[无法序列化内容]'; }
}

function parseLocalFileTarget(value) {
  let target = String(value || '').trim();
  if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1).trim();
  try { target = decodeURIComponent(target); } catch (_) { /* preserve malformed input */ }
  if (/^file:\/\/\/[a-z]:[\\/]/i.test(target)) target = target.slice(8);
  let path = target;
  let line = null;
  let column = null;
  const position = target.match(/^(.*?):(\d+)(?::(\d+))?$/);
  if (position) {
    path = position[1];
    line = Number(position[2]);
    column = position[3] ? Number(position[3]) : null;
  }
  if (!/^[a-z]:[\\/]/i.test(path)) return null;
  return {path, line, column};
}

function appendLink(parent, label, rawTarget, originalToken) {
  const target = String(rawTarget || '').replace(/^<|>$/g, '').trim();
  const local = parseLocalFileTarget(target);
  if (local) {
    const link = el('a', 'local-file-link', label);
    link.href = '#';
    link.title = `在右侧查看 ${local.path}`;
    link.addEventListener('click', event => {
      event.preventDefault();
      openFilePreview(local);
    });
    parent.append(link);
    return;
  }
  if (/^https?:\/\//i.test(target)) {
    const link = el('a', '', label);
    link.href = target;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    parent.append(link);
    return;
  }
  parent.append(document.createTextNode(originalToken));
}

function appendInline(parent, text, allowLineBreaks = false) {
  const source = String(text || '');
  const pattern = /(`[^`]+`|\[([^\]]+)\]\((<[^>\n]+>|[^)\n]+)\)|\*\*([^\n]+?)\*\*|:{1,3}codex-file-citation\{[^}]*\}|<br\s*\/?>)/gi;
  let cursor = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index > cursor) parent.append(document.createTextNode(source.slice(cursor, match.index)));
    const token = match[0];
    if (/^:{1,3}codex-file-citation\{/i.test(token)) {
      const attribute = token.match(/(?:\{|\s)path\s*=\s*"([^"\r\n]+)"/);
      const local = attribute && parseLocalFileTarget(attribute[1]);
      if (local && !/[\r\n<>"|?*]/.test(local.path)) {
        const card = el('span', 'file-citation');
        const name = local.path.split(/[\\/]/).pop() || local.path;
        appendLink(card, name, attribute[1], token);
        card.append(document.createTextNode(' · '));
        const download = el('a', 'file-citation-download', '下载');
        download.href = `/api/files/download?path=${encodeURIComponent(local.path)}`;
        download.setAttribute('download', name);
        card.append(download);
        parent.append(card);
      } else {
        parent.append(document.createTextNode(token));
      }
    } else if (token.startsWith('`')) {
      const value = token.slice(1, -1);
      const local = parseLocalFileTarget(value);
      // Standalone inline file references are common in Codex answers. Keep
      // commands and fenced code inert; server preview roots still gate access.
      if (local && !/[\r\n<>"|?*]/.test(local.path) && /\.[a-z0-9]{1,12}$/i.test(local.path)) {
        const code = el('code');
        appendLink(code, value, value, value);
        parent.append(code);
      } else {
        parent.append(el('code', '', value));
      }
    } else if (token.startsWith('**')) {
      const strong = el('strong');
      appendInline(strong, match[4], allowLineBreaks);
      parent.append(strong);
    } else if (/^<br\s*\/?>$/i.test(token)) {
      parent.append(allowLineBreaks ? el('br') : document.createTextNode(token));
    } else {
      appendLink(parent, match[2], match[3], token);
    }
    cursor = match.index + token.length;
  }
  if (cursor < source.length) parent.append(document.createTextNode(source.slice(cursor)));
}

function splitTableRow(line) {
  const cells = [''];
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '\\' && i + 1 < line.length) {
      const next = line[++i];
      cells[cells.length - 1] += next === '|' ? '|' : `\\${next}`;
    } else if (char === '|') {
      cells.push('');
    } else {
      cells[cells.length - 1] += char;
    }
  }
  if (cells.length === 1) return null;
  if (!cells[0].trim()) cells.shift();
  if (cells.length && !cells[cells.length - 1].trim()) cells.pop();
  return cells.length ? cells.map(cell => cell.trim()) : null;
}

function tableHeaderAt(lines, index) {
  const headers = splitTableRow(lines[index]);
  const delimiters = splitTableRow(lines[index + 1] || '');
  if (!headers || !delimiters || headers.length !== delimiters.length
      || !delimiters.every(cell => /^:?-{3,}:?$/.test(cell))) return null;
  return {
    headers,
    alignments: delimiters.map(cell => cell.endsWith(':') ? (cell.startsWith(':') ? 'center' : 'right') : 'left'),
  };
}

function appendTableRow(section, cells, alignments, isHeader = false) {
  const row = el('tr');
  alignments.forEach((alignment, index) => {
    const cell = el(isHeader ? 'th' : 'td');
    if (isHeader) cell.scope = 'col';
    cell.style.textAlign = alignment;
    // Only this explicit line-break token is supported; arbitrary HTML stays text.
    appendInline(cell, cells[index] || '', true);
    row.append(cell);
  });
  section.append(row);
}

function renderMarkdown(text) {
  const root = el('div', 'answer');
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let paragraph = [];
  let list = null;
  let inFence = false;
  let fenceLines = [];
  let fenceLanguage = '';

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = el('p');
    appendInline(p, paragraph.join('\n'));
    root.append(p);
    paragraph = [];
  };
  const flushList = () => { list = null; };
  const flushFence = () => {
    const pre = el('pre');
    pre.append(el('code', fenceLanguage ? `language-${fenceLanguage}` : '', fenceLines.join('\n')));
    root.append(pre);
    fenceLines = [];
    fenceLanguage = '';
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fence = line.match(/^```\s*([^\s]*)/);
    if (fence) {
      flushParagraph(); flushList();
      if (inFence) flushFence();
      else fenceLanguage = fence[1] || '';
      inFence = !inFence;
      continue;
    }
    if (inFence) { fenceLines.push(line); continue; }
    const tableHeader = tableHeaderAt(lines, index);
    if (tableHeader) {
      flushParagraph(); flushList();
      const wrapper = el('div', 'markdown-table-scroll');
      wrapper.tabIndex = 0;
      wrapper.setAttribute('role', 'region');
      wrapper.setAttribute('aria-label', '表格，可横向滚动');
      const table = el('table');
      const head = el('thead');
      const body = el('tbody');
      appendTableRow(head, tableHeader.headers, tableHeader.alignments, true);
      index += 1; // Skip the Markdown delimiter row.
      while (index + 1 < lines.length) {
        const next = lines[index + 1];
        if (/^\s*(?:```|#{1,6}\s|>|[-*+]\s|\d+[.)]\s)/.test(next)) break;
        const cells = splitTableRow(next);
        if (!cells) break;
        appendTableRow(body, cells, tableHeader.alignments);
        index += 1;
      }
      table.append(head, body);
      wrapper.append(table);
      root.append(wrapper);
      continue;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    const quote = line.match(/^>\s?(.*)$/);
    if (heading) {
      flushParagraph(); flushList();
      const h = el(`h${heading[1].length}`); appendInline(h, heading[2]); root.append(h);
    } else if (bullet || numbered) {
      flushParagraph();
      const kind = bullet ? 'ul' : 'ol';
      if (!list || list.tagName.toLowerCase() !== kind) { list = el(kind); root.append(list); }
      const li = el('li'); appendInline(li, (bullet || numbered)[1]); list.append(li);
    } else if (quote) {
      flushParagraph(); flushList();
      const block = el('blockquote'); appendInline(block, quote[1]); root.append(block);
    } else if (!line.trim()) {
      flushParagraph(); flushList();
    } else {
      flushList(); paragraph.push(line);
    }
  }
  if (inFence) flushFence();
  flushParagraph();
  return root;
}

function fileEndpoint(path) {
  const params = new URLSearchParams({path});
  return `/api/files/view?${params}`;
}

let archiveViewer = null;
function stopArchivePreview() {
  archiveViewer?.close();
  archiveViewer = null;
}

function fileDownloadEndpoint(path) {
  const params = new URLSearchParams({path});
  return `/api/files/download?${params}`;
}

function documentEndpoint(reference, preview = false) {
  const params = new URLSearchParams({session_id: reference.sessionId});
  if (preview && reference.sheet !== undefined) params.set('sheet', String(reference.sheet));
  return `/api/documents/${encodeURIComponent(reference.documentId)}${preview ? '/preview' : ''}?${params}`;
}

function setFileDownload(reference = null) {
  if (!reference?.path && !reference?.documentId) {
    filePreviewDownload.removeAttribute('href');
    filePreviewDownload.setAttribute('aria-disabled', 'true');
    filePreviewDownload.tabIndex = -1;
    return;
  }
  filePreviewDownload.href = reference.documentId ? documentEndpoint(reference) : fileDownloadEndpoint(reference.path);
  filePreviewDownload.setAttribute('aria-disabled', 'false');
  filePreviewDownload.removeAttribute('tabindex');
}

function previewState(message, isError = false) {
  filePreviewBody.replaceChildren(el('div', `file-preview-state${isError ? ' error' : ''}`, message));
}

function previewWarning(message) {
  return el('div', 'file-preview-warning', message);
}

function formatBytes(size) {
  const value = Number(size || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MiB`;
}

function renderCodePreview(content, reference) {
  const scroll = el('div', 'code-view');
  const fragment = document.createDocumentFragment();
  const lines = String(content || '').replace(/\r\n?/g, '\n').split('\n');
  const targetLine = reference.line ? Math.min(Math.max(reference.line, 1), lines.length) : null;
  lines.forEach((text, index) => {
    const number = index + 1;
    const row = el('div', `code-line${number === targetLine ? ' target-line' : ''}`);
    row.dataset.line = String(number);
    row.append(el('span', 'line-number', number), el('span', 'line-content', text || ' '));
    fragment.append(row);
  });
  scroll.append(fragment);
  filePreviewBody.append(scroll);
  if (targetLine) {
    requestAnimationFrame(() => {
      const target = scroll.querySelector(`[data-line="${targetLine}"]`);
      if (target) {
        const previewRect = filePreviewBody.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const centeredTop = filePreviewBody.scrollTop
          + targetRect.top - previewRect.top
          - (filePreviewBody.clientHeight - targetRect.height) / 2;
        filePreviewBody.scrollTop = Math.max(0, centeredTop);
      }
      if (reference.column) filePreviewBody.scrollLeft = Math.max(0, (reference.column - 1) * 8 - 120);
    });
  }
}

function resetOuterLayoutScroll() {
  for (const element of [appShell, mainPanel, document.documentElement, document.body]) {
    if (!element) continue;
    element.scrollLeft = 0;
    element.scrollTop = 0;
  }
}

async function openFilePreview(reference) {
  if (!projectProfiles.leave()) return;
  stopArchivePreview();
  document.getElementById('file-preview-refresh').hidden = false;
  filePreviewDownload.hidden = false;
  if (!appShell.classList.contains('preview-open')) {
    const active = document.activeElement;
    previewReturnFocus = active instanceof HTMLElement && !filePreview.contains(active) ? active : null;
  }
  currentFileReference = reference;
  const requestId = ++previewRequestId;
  setFileDownload();
  appShell.classList.add('preview-open');
  resetOuterLayoutScroll();
  filePreview.setAttribute('aria-hidden', 'false');
  const filename = reference.documentId ? reference.name : reference.path.split(/[\\/]/).pop() || '文件预览';
  filePreviewTitle.textContent = filename;
  filePreviewPath.textContent = reference.documentId ? `上传附件 · ${formatBytes(reference.size)}` : reference.path;
  previewState('正在读取文件…');
  try {
    const endpoint = reference.documentId ? documentEndpoint(reference, true) : fileEndpoint(reference.path) + (reference.sheet === undefined ? "" : `&sheet=${Number(reference.sheet)}`);
    const response = await fetch(endpoint, {cache: 'no-store'});
    if (requestId !== previewRequestId) return;
    if (handleUnauthorized(response)) throw new Error('需要密码登录');
    if (!response.ok) {
      let message = '无法读取文件';
      try { message = (await response.json()).error || message; } catch (_) { /* keep generic error */ }
      throw new Error(message);
    }
    const contentType = response.headers.get('Content-Type') || '';
    filePreviewBody.replaceChildren();
    if (contentType.includes('application/json')) {
      const data = await response.json();
      if (requestId !== previewRequestId) return;
      filePreviewTitle.textContent = data.name || filename;
      filePreviewPath.textContent = `${reference.documentId ? '上传附件' : data.relativePath || reference.path} · ${formatBytes(data.size)}`;
      const isWordDocument = data.kind === 'document' || (reference.documentId && /\.docx$/i.test(data.name || filename));
      if (data.encodingWarning) filePreviewBody.append(previewWarning('文件不是有效 UTF-8，无法解码的字节已替换显示。'));
      if (data.warning && data.kind !== 'download' && !isWordDocument) filePreviewBody.append(previewWarning(data.warning));
      if (data.kind === 'archive') {
        setFileDownload(reference);
        archiveViewer = ArchivePreview.createArchivePreview({container: filePreviewBody,
          renderMarkdown, onUnauthorized: handleUnauthorized});
        await archiveViewer.open(reference);
        if (requestId !== previewRequestId) return;
      } else if (data.kind === 'spreadsheet') {
        const label = el('label', 'archive-sheet-label', '工作表 ');
        const select = el('select');
        select.setAttribute('aria-label', '选择工作表');
        (data.sheets || []).forEach((name, index) => {
          const option = el('option', '', name); option.value = String(index); select.append(option);
        });
        select.value = String(data.sheet);
        select.addEventListener('change', () => openFilePreview({...reference, sheet: Number(select.value)}));
        label.append(select); filePreviewBody.append(label);
        if (data.truncated) filePreviewBody.append(previewWarning('表格内容已截断，请下载原文件查看全部数据。'));
        const scroll = el('div', 'archive-table-scroll'); scroll.tabIndex = 0;
        const table = el('table');
        table.append(el('caption', '', data.sheets?.[data.sheet] || '工作表'));
        const tbody = el('tbody');
        for (const values of (data.rows || []).slice(0, 200)) {
          const row = el('tr');
          for (const value of values.slice(0, 50)) row.append(el('td', '', String(value ?? '')));
          tbody.append(row);
        }
        table.append(tbody); scroll.append(table); filePreviewBody.append(scroll);
      } else if (data.kind === 'download') {
        const card = el('section', 'file-download-card');
        card.append(el('span', 'file-format-badge', (data.name || filename).split('.').pop().toUpperCase()),
          el('h3', '', '下载后查看完整文件'),
          el('p', '', data.warning || '此格式暂不支持在线预览，可下载到本机使用对应应用打开。'));
        const download = el('a', 'file-download-action', '下载原文件');
        download.href = reference.documentId ? documentEndpoint(reference) : fileDownloadEndpoint(reference.path);
        download.download = data.name || filename;
        card.append(download, el('small', '', '也可使用右上角下载按钮，原文件内容不会改变。'));
        filePreviewBody.append(card);
      } else if (isWordDocument) {
        const reader = el('article', 'word-reader');
        const header = el('header', 'word-reader-heading');
        header.append(el('span', 'file-format-badge', (data.name || filename).split('.').pop().toUpperCase()),
          el('span', '', '正文预览'));
        reader.append(header, el('p', 'word-reader-note', data.warning || '正文阅读预览；完整排版请下载原文件。'),
          el('div', 'word-reader-content', data.content || ''));
        filePreviewBody.append(reader);
      } else if (data.kind === 'markdown') {
        const markdown = renderMarkdown(data.content || '');
        markdown.classList.add('file-markdown');
        filePreviewBody.append(markdown);
      } else if (reference.documentId) {
        filePreviewBody.append(el('pre', 'document-text-preview', data.content || ''));
      } else {
        renderCodePreview(data.content || '', reference);
      }
    } else {
      if (contentType.startsWith('image/')) {
        const image = document.createElement('img');
        image.className = 'file-preview-image';
        image.src = endpoint;
        image.alt = filename;
        filePreviewBody.append(image);
      } else if (contentType.includes('application/pdf')) {
        // The embedded viewer makes its own request; do not download a second copy here.
        response.body?.cancel().catch(() => {});
        filePreviewBody.append(previewWarning('若浏览器无法内嵌显示 PDF，请使用右上角下载按钮查看原文件。'));
        const object = document.createElement('object');
        object.className = 'file-preview-pdf';
        object.data = endpoint;
        object.type = 'application/pdf';
        object.append(el('p', '', '当前浏览器无法内嵌显示 PDF。'));
        filePreviewBody.append(object);
      } else {
        throw new Error('此文件类型不支持浏览器预览');
      }
    }
    setFileDownload(reference);
    filePreviewBody.focus({preventScroll: true});
  } catch (error) {
    if (requestId === previewRequestId) previewState(error.message || '无法读取文件', true);
  }
}

function closeFilePreview() {
  if (!projectProfiles.leave()) return;
  stopArchivePreview();
  if (!appShell.classList.contains('preview-open')) return;
  previewRequestId += 1;
  const returnFocus = previewReturnFocus;
  previewReturnFocus = null;
  currentFileReference = null;
  setFileDownload();
  filePreviewBody.blur();
  filePreviewBody.replaceChildren();
  appShell.classList.remove('preview-open');
  filePreview.setAttribute('aria-hidden', 'true');
  resetOuterLayoutScroll();
  requestAnimationFrame(() => {
    const target = returnFocus?.isConnected ? returnFocus : timeline;
    if (target === timeline) timeline.tabIndex = -1;
    target.focus({preventScroll: true});
    resetOuterLayoutScroll();
  });
}

function userText(item) {
  if (typeof item.text === 'string') return item.text;
  return (item.content || []).filter(part => part?.type === 'text').map(part => part.text || '').join('\n');
}

function imageRecords(item) {
  const result = [];
  const seen = new Set();
  for (const image of item.images || []) {
    if (!image?.id || seen.has(image.id)) continue;
    seen.add(image.id);
    result.push({id: image.id, name: image.name || '上传图片'});
  }
  for (const part of item.content || []) {
    if (part?.type !== 'localImage' || !part.imageId || seen.has(part.imageId)) continue;
    seen.add(part.imageId);
    result.push({id: part.imageId, name: part.name || '图片'});
  }
  return result;
}

function renderGallery(images) {
  const gallery = el('div', 'gallery');
  for (const image of images) {
    const src = `/api/images/${encodeURIComponent(image.id)}`;
    const label = image.name || '会话图片';
    const button = el('button', 'gallery-image');
    button.type = 'button';
    button.setAttribute('aria-label', `放大查看 ${label}`);
    const img = document.createElement('img');
    img.src = src;
    img.alt = label;
    img.loading = 'lazy';
    img.decoding = 'async';
    button.append(img);
    button.addEventListener('click', () => openImageLightbox(src, label, button));
    gallery.append(button);
  }
  return gallery;
}

function renderUserMessage(item) {
  const article = el('article', 'message user');
  const meta = el('div', 'message-meta');
  meta.append(el('span', '', item.sourceIp || '用户'));
  const time = el('time', '', displayTime(item.createdAt));
  if (item.createdAt) time.dateTime = item.createdAt;
  meta.append(time);
  article.append(meta);
  const text = userText(item);
  if (text) article.append(el('div', 'user-bubble', text));
  const images = imageRecords(item);
  if (images.length) article.append(renderGallery(images));
  if (item.documents?.length) {
    const files = el('div', 'document-gallery');
    for (const record of item.documents) {
      const reference = {documentId: record.id, sessionId: selectedSessionId || latestSnapshot?.thread_id || '', name: record.name, size: record.size};
      const card = documentCard(record, () => openFilePreview(reference));
      if (record.missing) card.append(el('span', 'document-warning', '文件已不存在'));
      else {
        const download = el('a', 'document-download', '下载原文件');
        download.href = documentEndpoint(reference);
        download.download = record.name;
        download.setAttribute('aria-label', `下载 ${record.name}`);
        card.append(download);
      }
      files.append(card);
    }
    article.append(files);
  }
  if (item.status && statusValue(item.status) !== 'completed') {
    const footer = el('div', 'message-pending-footer');
    footer.append(el('span', `message-state ${statusValue(item.status)}`, stateLabel(item.status)));
    article.append(footer);
  }
  return article;
}

function renderQueue(pending) {
  const items = Array.isArray(pending) ? pending.filter(item => statusValue(item.status) === 'queued') : [];
  queuePanel.hidden = items.length === 0;
  queueCount.textContent = `${items.length} 条消息`;
  if (!items.length) {
    queueList.replaceChildren();
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((item, index) => {
    const row = el('article', 'queue-item');
    row.setAttribute('role', 'listitem');
    row.append(el('span', 'queue-position', String(index + 1)));

    const content = el('div', 'queue-content');
    const text = userText(item).trim();
    const images = imageRecords(item);
    const documents = item.documents || [];
    content.append(el('div', 'queue-text', text || (documents.length ? documents.map(file => file.name).join('、') : images.length ? `图片消息（${images.length} 张）` : '空消息')));
    const meta = el('div', 'queue-meta');
    meta.append(el('span', 'queue-source', item.sourceIp || '用户'));
    if (item.createdAt) meta.append(el('span', '', displayTime(item.createdAt)));
    if (images.length) meta.append(el('span', '', `${images.length} 张图片`));
    if (documents.length) meta.append(el('span', '', `${documents.length} 个文档`));
    content.append(meta);
    row.append(content);

    const cancel = el('button', 'queue-cancel', '取消');
    cancel.type = 'button';
    cancel.setAttribute('aria-label', `取消第 ${index + 1} 条排队消息`);
    cancel.addEventListener('click', () => cancelQueuedMessage(String(item.id || ''), cancel));
    row.append(cancel);
    fragment.append(row);
  });
  queueList.replaceChildren(fragment);
}

async function cancelQueuedMessage(messageId, button) {
  if (!messageId) return setNotice('消息 ID 无效。', true);
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const result = await mutate('/api/queue/cancel', {message_id: messageId});
    setNotice(result.cancelled ? '已取消排队消息。' : '消息已经开始处理或不在队列中。');
    await refresh();
  } catch (error) {
    setNotice(error.message, true);
  } finally {
    button.removeAttribute('aria-busy');
    if (button.isConnected) button.disabled = false;
  }
}

const activityInfo = {
  reasoning: ['brain', '思考摘要'], plan: ['file', '计划'], commandExecution: ['terminal', '命令'],
  fileChange: ['file', '文件修改'], mcpToolCall: ['tool', 'MCP 工具'], dynamicToolCall: ['tool', '工具调用'],
  collabAgentToolCall: ['tool', '协作 Agent'], subAgentActivity: ['tool', '子 Agent 活动'],
  webSearch: ['search', '网页搜索'], imageView: ['image', '查看图片'], imageGeneration: ['image', '生成图片'],
  sleep: ['tool', '等待'], planUpdate: ['file', '计划更新'], contextCompaction: ['tool', '上下文压缩'],
  enteredReviewMode: ['search', '进入审查'], exitedReviewMode: ['search', '结束审查'],
  agentMessage: ['brain', '过程说明'], turnDiff: ['file', '任务 Diff'],
};

function activityTitle(item) {
  const type = item.type || 'activity';
  if (type === 'commandExecution') return Array.isArray(item.command) ? item.command.join(' ') : item.command || '执行命令';
  if (type === 'mcpToolCall') return [item.server, item.tool].filter(Boolean).join(' · ') || 'MCP 工具调用';
  if (type === 'dynamicToolCall') return item.tool || item.name || '工具调用';
  if (type === 'webSearch') return item.query || item.action?.query || '网页搜索';
  if (type === 'fileChange') return `${(item.changes || []).length || ''} 个文件修改`.trim();
  if (type === 'reasoning') return '思考摘要';
  if (type === 'plan') return '执行计划';
  if (type === 'agentMessage') return '过程说明';
  if (type === 'turnDiff') return '任务产生的 Diff';
  return activityInfo[type]?.[1] || type;
}

async function copyActivityText(text) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return; }
  } catch (_) { /* HTTP LAN and denied clipboard permissions use selection fallback. */ }
  const previous = document.activeElement;
  const input = el('textarea', 'clipboard-fallback');
  input.value = text;
  document.body.append(input);
  try {
    input.focus(); input.select();
    if (!document.execCommand('copy')) throw new Error('复制失败，请手动选择文本复制');
  } finally { input.remove(); previous?.focus(); }
}

function activityMatches(text, query) {
  const matches = [];
  if (!query) return matches;
  let offset = 0;
  while (offset <= text.length - query.length) {
    const index = text.indexOf(query, offset);
    if (index < 0) break;
    matches.push(index); offset = index + query.length;
  }
  return matches;
}

let closeActivityMenu = null;
function showActivityMenu(event, pre, actions) {
  if (event.shiftKey) return; // Shift + right click keeps the browser menu.
  event.preventDefault();
  closeActivityMenu?.();
  const selection = window.getSelection();
  const selectedText = selection && pre.contains(selection.anchorNode) && pre.contains(selection.focusNode)
    ? selection.toString() : '';
  const menu = el('div', 'activity-context-menu');
  menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', '内容快捷操作');
  const controller = new AbortController();
  const previous = document.activeElement;
  const close = (restore = false) => {
    controller.abort(); menu.remove();
    if (closeActivityMenu === close) closeActivityMenu = null;
    if (restore && previous?.isConnected) previous.focus();
  };
  closeActivityMenu = close;
  const entries = [
    [selectedText ? '在会话中搜索选中文字' : '搜索当前会话', () => actions.search(selectedText)],
    ['复制选中文字', () => actions.copy(selectedText), !selectedText],
    ['复制本块已显示内容', () => actions.copy(actions.text)],
  ];
  if (actions.manageHistory) entries.push(['多选删除记录…', actions.manageHistory]);
  for (const [label, action, disabled] of entries) {
    const button = el('button', '', label); button.type = 'button'; button.disabled = Boolean(disabled);
    button.setAttribute('role', 'menuitem');
    button.addEventListener('click', () => { close(true); action(); });
    menu.append(button);
  }
  document.body.append(menu);
  const bounds = pre.getBoundingClientRect();
  const x = event.clientX || bounds.left, y = event.clientY || bounds.top;
  menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;
  const buttons = [...menu.querySelectorAll('button:not(:disabled)')];
  buttons[0].focus();
  menu.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const index = buttons.indexOf(document.activeElement);
      buttons[(index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus();
    }
  });
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target)) close(); }, {capture:true, signal:controller.signal});
  document.addEventListener('scroll', () => close(), {capture:true, signal:controller.signal});
  window.addEventListener('resize', () => close(), {signal:controller.signal});
  window.addEventListener('blur', () => close(), {signal:controller.signal});
}

function enhanceActivityPre(pre) {
  if (pre.dataset.searchReady) return;
  pre.dataset.searchReady = 'true';
  const text = pre.textContent;
  const toolbar = el('div', 'activity-text-tools');
  const search = el('input', 'activity-text-search');
  search.type = 'search'; search.placeholder = '搜索已显示内容（区分大小写）';
  search.setAttribute('aria-label', search.placeholder);
  const count = el('span', 'secondary', ''); count.setAttribute('aria-live', 'polite');
  const prev = el('button', '', '上一处'); const next = el('button', '', '下一处');
  const copy = el('button', '', '复制已显示内容');
  for (const button of [prev, next, copy]) button.type = 'button';
  let matches = [], selected = 0;
  function render() {
    prev.disabled = next.disabled = matches.length === 0;
    count.textContent = search.value ? `${matches.length ? selected + 1 : 0} / ${matches.length}` : '';
    pre.replaceChildren();
    if (!matches.length) { pre.textContent = text; return; }
    const start = matches[selected];
    const mark = el('mark', 'activity-search-hit', text.slice(start, start + search.value.length));
    pre.append(document.createTextNode(text.slice(0, start)), mark,
      document.createTextNode(text.slice(start + search.value.length)));
    // Scroll only this result, never move the surrounding conversation.
    pre.scrollTop += mark.getBoundingClientRect().top - pre.getBoundingClientRect().top - pre.clientHeight / 2;
  }
  search.addEventListener('input', () => { matches = activityMatches(text, search.value); selected = 0; render(); });
  function move(step) { if (matches.length) { selected = (selected + step + matches.length) % matches.length; render(); } }
  prev.addEventListener('click', () => move(-1)); next.addEventListener('click', () => move(1));
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); move(event.shiftKey ? -1 : 1); }
    if (event.key === 'Escape') { event.preventDefault(); search.value = ''; matches = []; render(); }
  });
  copy.addEventListener('click', async () => {
    copy.disabled = true;
    try { await copyActivityText(text); count.textContent = '已复制'; }
    catch (_) { count.textContent = '复制失败，请手动选择文本复制'; }
    finally { copy.disabled = false; }
  });
  pre.tabIndex = 0;
  pre.addEventListener('contextmenu', event => showActivityMenu(event, pre, {
    text,
    manageHistory: () => enterInlineHistorySelection(),
    search(query) {
      openConversationSearch(query); return;
    },
    async copy(value) {
      try { await copyActivityText(value); count.textContent = '已复制'; }
      catch (_) { count.textContent = '复制失败，请手动选择文本复制'; }
    },
  }));
  toolbar.append(count, copy);
  pre.before(toolbar); render();
}

function appendLabeledPre(body, label, value) {
  if (value === undefined || value === null || value === '') return;
  if (label) body.append(el('p', 'secondary', label));
  body.append(el('pre', '', typeof value === 'string' ? clipText(value) : safeJson(value)));
}

function appendToolResult(body, label, text) {
  if (!/^(?:#{1,6} |```|~~~|[-*] |\d+\. |\|.*\|)/m.test(text)) {
    appendLabeledPre(body, label, text);
    return;
  }
  body.append(el('p', 'secondary', label));
  const shown = clipText(text);
  const content = el('div', 'tool-markdown-result');
  content.append(renderMarkdown(shown)); body.append(content);
  const source = el('details', 'tool-raw-data');
  source.append(el('summary', 'secondary', '查看 / 复制 Markdown 原文'));
  let loaded = false;
  source.addEventListener('toggle', () => {
    if (!source.open || loaded) return;
    loaded = true;
    appendLabeledPre(source, '', shown);
    source.querySelectorAll('pre').forEach(enhanceActivityPre);
  });
  body.append(source);
}

function appendToolPayload(body, label, value, parameters = false) {
  let parsed = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value); } catch (_) { /* plain output stays plain */ }
  }
  const parts = [];
  if (parameters && parsed && typeof parsed === 'object' && typeof parsed.code === 'string') {
    parts.push(parsed.code);
  } else if (!parameters && parsed && typeof parsed === 'object' && Array.isArray(parsed.content)) {
    for (const block of parsed.content) {
      if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text);
      else if (block?.type === 'resource' && typeof block.resource?.text === 'string') parts.push(block.resource.text);
      else if (block?.type === 'image' || block?.type === 'audio') {
        parts.push(`[${block.type === 'image' ? '图片' : '音频'}：${block.mimeType || '未知格式'}，二进制内容请展开原始 JSON 查看]`);
      } else parts.push(safeJson(block));
    }
  }
  if (!parts.length) {
    if (!parameters && typeof value === 'string') appendToolResult(body, label, value);
    else appendLabeledPre(body, label, value);
    return;
  }
  if (!parameters && parsed.isError === true) body.append(el('p', 'tool-output-error', '工具执行失败'));
  if (parameters) appendLabeledPre(body, label, parts.join('\n\n'));
  else appendToolResult(body, label, parts.join('\n\n'));
  const raw = el('details', 'tool-raw-data');
  raw.append(el('summary', 'secondary', `查看${label}原始 JSON`));
  let loaded = false;
  raw.addEventListener('toggle', () => {
    if (!raw.open || loaded) return;
    loaded = true;
    appendLabeledPre(raw, '', parsed);
    raw.querySelectorAll('pre').forEach(enhanceActivityPre);
  });
  body.append(raw);
}

function renderActivityBody(item) {
  const body = el('div', 'activity-body');
  const type = item.type;
  if (type === 'reasoning') {
    for (const part of item.summary || []) if (part) body.append(renderMarkdown(part));
  } else if (type === 'plan' || type === 'agentMessage') {
    if (item.text) body.append(renderMarkdown(item.text));
    if (item.plan) appendLabeledPre(body, '计划数据', item.plan);
  } else if (type === 'commandExecution') {
    if (item.cwd) body.append(el('p', 'secondary', `目录：${item.cwd}`));
    appendLabeledPre(body, '', item.aggregatedOutput || item.output || '');
    const facts = [];
    if (item.exitCode !== undefined) facts.push(`退出码 ${item.exitCode}`);
    if (item.durationMs !== undefined) facts.push(`${item.durationMs} ms`);
    if (facts.length) body.append(el('p', 'secondary', facts.join(' · ')));
  } else if (type === 'fileChange') {
    const list = el('div', 'change-list');
    for (const change of item.changes || []) {
      const row = el('div', 'change-row');
      row.append(el('span', 'change-kind', change.kind || change.type || '修改'));
      row.append(el('span', '', change.path || change.file || safeJson(change)));
      list.append(row);
    }
    if (list.childElementCount) body.append(list);
    appendLabeledPre(body, '', item.diff || item.aggregatedOutput || '');
  } else if (type === 'mcpToolCall' || type === 'dynamicToolCall') {
    appendToolPayload(body, '参数', item.arguments ?? item.input, true);
    if (item.progress?.length) appendLabeledPre(body, '进度', item.progress.join('\n'));
    appendToolPayload(body, '结果', item.result ?? item.output);
    appendLabeledPre(body, '错误', item.error);
  } else if (type === 'webSearch') {
    if (item.query) body.append(el('p', '', item.query));
    appendLabeledPre(body, '', item.action || item.results || item.result);
  } else if (type === 'turnDiff') {
    appendLabeledPre(body, '', item.diff);
  } else {
    const omitted = new Set(['id', 'type', 'status']);
    const payload = Object.fromEntries(Object.entries(item).filter(([key]) => !omitted.has(key)));
    if (Object.keys(payload).length) appendLabeledPre(body, '', payload);
  }
  body.querySelectorAll('pre').forEach(enhanceActivityPre);
  return body;
}

function renderActivity(item) {
  const info = activityInfo[item.type] || ['tool', item.type || '活动'];
  const card = el('article', 'activity-card');
  const heading = el('div', 'activity-heading');
  heading.append(icon(info[0]));
  heading.append(el('span', 'activity-title', activityTitle(item)));
  heading.append(el('span', 'activity-kind', info[1]));
  if (item.status) heading.append(el('span', `activity-status ${statusValue(item.status)}`, stateLabel(item.status)));
  card.append(heading, renderActivityBody(item));
  return card;
}

function isFinalAnswer(item) {
  if (item.type !== 'agentMessage') return false;
  return item.phase !== 'commentary';
}

function renderActivities(turn, items, active, existing) {
  const count = turn.activity_count ?? (items.length + (turn.diff ? 1 : 0));
  if (!count) { existing?.dispose?.(); return null; }
  const turnId = String(turn.id || 'unknown');
  const details = existing || el('details', 'activity-group');
  if (!existing) {
    const summary = el('summary');
    summary.append(icon('chevron', 'chevron'), el('span', 'activity-summary-label'), el('span', 'activity-count'));
    const list = el('div', 'activity-list');
    const controls = el('div', 'activity-pagination');
    const earlier = el('button', '', '更早过程（20 项）');
    const latest = el('button', '', '最新过程');
    const notice = el('span', 'secondary');
    earlier.type = latest.type = 'button';
    notice.setAttribute('role', 'status');
    controls.append(earlier, latest, notice);
    details.append(summary, controls, list);
    const session = selectedSessionId;
    const epoch = historyTimeline.epoch;
    let controller = null;
    let requestNumber = 0;
    let shownRevision = -1;
    let pageBefore = null;
    let nextBefore = null;
    let busy = false;
    let cards = new Map();
    details.dispose = () => {
      requestNumber += 1; controller?.abort(); busy = false;
      cards.clear(); list.replaceChildren(); shownRevision = -1;
    };
    const load = async (before = pageBefore, force = false) => {
      if (!details.open || (busy && !force)) return;
      if (force) controller?.abort();
      busy = true;
      const number = ++requestNumber;
      let loadedRevision = null;
      controller = new AbortController();
      earlier.disabled = latest.disabled = true;
      notice.textContent = '正在加载过程…';
      list.setAttribute('aria-busy', 'true');
      try {
        let result;
        if (details.turn.activity_count === undefined) {
          const values = details.items.slice();
          if (details.turn.diff) values.push({id: `${turnId}-diff`, type: 'turnDiff', diff: details.turn.diff});
          result = {items: values.slice(-20), revision: details.turn.history_revision,
            history: {before: null, start: Math.max(0, values.length - 20), end: values.length, total: values.length}};
        } else {
          const query = new URLSearchParams({session_id: session, turn_id: turnId, epoch});
          if (before) query.set('before', before);
          result = await fetchHistoryJson(`/api/history/activities?${query}`, controller.signal);
        }
        if (number !== requestNumber || !details.isConnected || epoch !== historyTimeline.epoch) return;
        const anchor = historyTimeline.anchor();
        const atBottom = timelineBottomDistance() < 120;
        const nextCards = new Map();
        const nodes = result.items.map(item => {
          const signature = JSON.stringify(item);
          const cached = cards.get(item.id);
          const node = cached?.signature === signature ? cached.node : renderActivity(item);
          nextCards.set(item.id, {signature, node});
          return node;
        });
        reconcileHistoryNodes(list, nodes);
        cards = nextCards;
        pageBefore = before;
        nextBefore = result.history.before;
        shownRevision = result.revision;
        loadedRevision = result.revision;
        earlier.hidden = !nextBefore;
        latest.hidden = before === null;
        notice.textContent = `${result.history.start + 1}–${result.history.end} / ${result.history.total} 项`;
        if (atBottom && !before) timeline.scrollTop = timeline.scrollHeight;
        else historyTimeline.restore(anchor);
        syncScrollToBottomButton();
      } catch (error) {
        if (number === requestNumber && error.name !== 'AbortError') {
          notice.textContent = `${error.message}，点击“最新过程”重试。`;
          latest.hidden = false;
        }
      } finally {
        if (number === requestNumber) {
          busy = false; earlier.disabled = latest.disabled = false;
          list.setAttribute('aria-busy', 'false');
          if (loadedRevision !== null && loadedRevision < details.turn.history_revision) queueMicrotask(() => details.sync());
        }
      }
    };
    details.sync = () => {
      if (details.open && shownRevision < details.turn.history_revision) load();
    };
    earlier.addEventListener('click', () => load(nextBefore, true));
    latest.addEventListener('click', () => load(null, true));
    summary.addEventListener('click', () => {
      if (details.open) { manuallyCollapsed.add(turnId); manuallyExpanded.delete(turnId); }
      else { manuallyExpanded.add(turnId); manuallyCollapsed.delete(turnId); }
    });
    details.addEventListener('toggle', () => {
      if (details.open) load();
      else details.dispose();
    });
  }
  details.turn = turn;
  details.items = items;
  details.querySelector('.activity-summary-label').textContent = active ? '正在处理' : '查看过程';
  details.querySelector('.activity-count').textContent = `${count} 项`;
  details.open = manuallyExpanded.has(turnId) || (active && !manuallyCollapsed.has(turnId));
  // Run after insertion so async results cannot attach to detached old sessions.
  queueMicrotask(() => details.sync());
  return details;
}

function renderTurn(turn, existing) {
  const section = existing || el('section', 'turn');
  section.dataset.turnId = turn.id || '';
  const nodes = [];
  const previousMessages = section.messageNodes || new Map();
  const messages = new Map();
  const messageNode = (item, create) => {
    const signature = JSON.stringify(item);
    const cached = previousMessages.get(item.id);
    const node = cached?.signature === signature ? cached.node : create();
    node.dataset.messageId = String(item.id || '');
    messages.set(item.id, {signature, node});
    return node;
  };
  const status = statusValue(turn.status);
  const active = ['inProgress', 'processing', 'streaming'].includes(status);
  const activities = [];
  const answers = [];
  for (const item of turn.items || []) {
    if (item.type === 'userMessage') nodes.push(messageNode(item, () => renderUserMessage(item)));
    else if (isFinalAnswer(item)) answers.push(item);
    else activities.push(item);
  }
  const activityGroup = renderActivities(turn, activities, active, section.activityGroup);
  section.activityGroup = activityGroup;
  section.dispose = () => { activityGroup?.dispose(); manuallyExpanded.delete(String(turn.id)); manuallyCollapsed.delete(String(turn.id)); };
  if (activityGroup) nodes.push(activityGroup);
  for (const answer of answers) {
    nodes.push(messageNode(answer, () => {
      const article = el('article', 'message assistant');
      const meta = el('div', 'message-meta');
      meta.append(el('span', '', 'Codex'));
      if (answer.createdAt) meta.append(el('time', '', displayTime(answer.createdAt)));
      article.append(meta, renderMarkdown(answer.text || ''));
      return article;
    }));
  }
  if (status && !['completed', 'inProgress', 'processing', 'streaming'].includes(status)) {
    nodes.push(el('div', `turn-status ${status}`, `任务${stateLabel(status)}`));
  }
  if (turn.error) nodes.push(el('div', 'turn-status failed', typeof turn.error === 'string' ? turn.error : safeJson(turn.error)));
  section.messageNodes = messages;
  reconcileHistoryNodes(section, nodes);
  if (typeof syncInlineHistoryCheckboxes === 'function') syncInlineHistoryCheckboxes(section);
  return section;
}

function render(snapshot) {
  taskNotifications.update(snapshot);
  latestSnapshot = snapshot;
  renderSessionSelector(snapshot);
  renderPublicEntries();
  projectProfiles.sync(snapshot.projects);
  const thread = snapshot.thread || {};
  const connection = snapshot.connection || 'disconnected';
  const processing = snapshot.status === 'processing';
  const released = connection === 'released';
  const name = thread.name || thread.preview || '局域网共享 Codex 会话';
  const threadId = snapshot.thread_id || thread.id || '';
  threadTitle.textContent = name;
  sidebarTitle.textContent = name;
  sidebarThread.textContent = threadId ? shortId(threadId) : '尚未连接';
  workspacePath.textContent = thread.cwd || '真实 Codex Session';
  if (thread.cwd) workspaceName.textContent = String(thread.cwd).replace(/[\\/]+$/, '').split(/[\\/]/).pop() || '工作区';
  const currentProject = (snapshot.projects || []).find(project => (project.sessions || []).some(session => session.thread_id === threadId));
  if (currentProject) workspaceName.textContent = currentProject.name;
  sessionNotice.update(threadId, currentProject);
  connectionPill.className = `connection-pill ${processing ? 'processing' : connection}`;
  connectionLabel.textContent = released ? '已释放' : connection !== 'connected' ? '连接断开' : processing ? 'Codex 处理中' : '已连接';
  processingBanner.hidden = !processing;
  document.title = processing ? `处理中 · ${name}` : name;
  const queueSize = Number(snapshot.queue_size || 0);
  queueNode.textContent = `队列 ${queueSize}`;
  clearQueueButton.disabled = queueSize === 0;
  releaseSessionButton.hidden = !threadId;
  releaseSessionButton.disabled = !threadId || processing || queueSize > 0;
  reconnectSessionButton.hidden = true;
  reconnectSessionButton.disabled = !released;
  document.getElementById('reset-session').disabled = !threadId || processing || queueSize > 0 || connection === 'connected';
  resyncButton.disabled = released || processing;
  cancelButton.disabled = released;
  input.disabled = released || !threadId;
  imageInput.disabled = released || !threadId;
  input.placeholder = released ? 'Session 已释放，重新连接后可发送消息' : '给 Codex 发送消息';
  composer.classList.toggle('session-released', released);
  renderModelControls(snapshot, processing, queueSize);
  updateSendState();
  if (snapshot.last_error) setNotice(snapshot.last_error, true);
  else if (snapshot.catalog_error) setNotice(snapshot.catalog_error, true);
  else if (snapshot.last_notice) setNotice(snapshot.last_notice);

  if (snapshot.version === lastVersion) return;
  lastVersion = snapshot.version;
  const pending = snapshot.pending || [];
  renderQueue(pending);
  historyTimeline.update(snapshot);
  syncScrollToBottomButton();
}

const effortLabels = {
  minimal: '最少', low: '低', medium: '中', high: '高', xhigh: '极高', max: '最大', ultra: 'Ultra',
};

function selectedModelEntry() {
  return (latestSnapshot?.model_catalog || []).find(item => item.model === modelSelect.value);
}

function renderEffortOptions(entry, selected) {
  effortSelect.replaceChildren();
  for (const effort of entry?.supported_reasoning_efforts || []) {
    const option = document.createElement('option');
    option.value = effort.value;
    option.textContent = effortLabels[effort.value] || effort.value;
    if (effort.description) option.title = effort.description;
    effortSelect.append(option);
  }
  const fallback = entry?.default_reasoning_effort || '';
  effortSelect.value = Array.from(effortSelect.options).some(option => option.value === selected) ? selected : fallback;
}

function renderSpeedOptions(entry, selected) {
  speedSelect.replaceChildren();
  const defaultTier = (entry?.service_tiers || []).find(tier => tier.id === entry?.default_service_tier);
  const defaultOption = document.createElement('option');
  defaultOption.value = '';
  defaultOption.textContent = defaultTier ? `默认（${defaultTier.name}）` : '默认';
  speedSelect.append(defaultOption);
  for (const tier of entry?.service_tiers || []) {
    const option = document.createElement('option');
    option.value = tier.id;
    option.textContent = tier.name || tier.id;
    option.title = tier.description || '';
    speedSelect.append(option);
  }
  speedSelect.value = Array.from(speedSelect.options).some(option => option.value === selected) ? selected : '';
}

function populateModelPanel() {
  const catalog = latestSnapshot?.model_catalog || [];
  const settings = latestSnapshot?.model_settings || {};
  modelSelect.replaceChildren();
  for (const entry of catalog) {
    const option = document.createElement('option');
    option.value = entry.model;
    option.textContent = entry.display_name || entry.model;
    option.title = entry.description || '';
    modelSelect.append(option);
  }
  if (catalog.some(entry => entry.model === settings.model)) modelSelect.value = settings.model;
  renderEffortOptions(selectedModelEntry(), settings.reasoning_effort || '');
  renderSpeedOptions(selectedModelEntry(), settings.service_tier || '');
}

function renderModelControls(snapshot, processing, queueSize) {
  const catalog = snapshot.model_catalog || [];
  const settings = snapshot.model_settings || {};
  const current = catalog.find(item => item.model === settings.model);
  modelCurrent.textContent = current?.display_name || settings.model || '不可用';
  modelToggle.disabled = snapshot.connection !== 'connected';
  const blocked = processing || queueSize > 0;
  modelSelect.disabled = blocked;
  effortSelect.disabled = blocked;
  speedSelect.disabled = blocked;
  modelApply.disabled = blocked || !catalog.length;
  modelHelp.textContent = blocked ? '任务与队列完成后可调整设置。' : '调整会同步到所有页面，并应用于后续任务。';
  modelPanel.classList.toggle('blocked', blocked);
  if (!modelPanel.hidden && !blocked) populateModelPanel();
}

async function refresh() {
  if (!appAuthenticated) return;
  if (deltaStreamReady) return;
  if (refreshing) { refreshQueued = true; return; }
  refreshing = true;
  const generation = selectionGeneration;
  const revision = streamRevision;
  refreshController = new AbortController();
  try {
    const snapshot = await fetchHistoryPage(null, refreshController.signal);
    if (generation === selectionGeneration && revision === streamRevision) render(snapshot);
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
  } finally {
    refreshing = false;
    if (refreshQueued) { refreshQueued = false; scheduleRefresh(); }
  }
}

async function fetchHistoryJson(url, signal) {
  const response = await fetch(url, {cache: 'no-store', signal});
  let value = {};
  try { value = await response.json(); } catch (_) { /* handled below */ }
  if (handleUnauthorized(response)) throw new Error(value.error || '需要密码登录');
  if (response.status === 404 && url.startsWith('/api/history/search?')) throw new Error('当前 Share 后端尚未加载搜索接口，请等待任务结束后重启 Share，再刷新网页重试');
  if (response.status === 404 && /^\/api\/history\/(manage|delete-status)\?/.test(url)) throw new Error('当前 Share 进程尚未加载历史管理接口。请等待运行中的任务结束后重启 Share 服务，再刷新网页；仅刷新网页无法加载新的后端接口。');
  if (!response.ok) throw new Error(value.error || '无法读取会话历史');
  return value;
}

function fetchHistoryPage(before, signal) {
  const query = new URLSearchParams({limit: '20'});
  if (selectedSessionId) query.set('session_id', selectedSessionId);
  if (before) query.set('before', before);
  return fetchHistoryJson(`/api/snapshot?${query}`, signal);
}

function scheduleRefresh() {
  if (refreshTimer !== null) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refresh().catch(error => setNotice(error.message, true));
  }, 150);
}

async function mutate(path, payload = {}) {
  return mutateForSession(path, selectedSessionId || null, payload);
}

async function mutateForSession(path, sessionId, payload = {}) {
  const response = await fetch(path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf},
    body: JSON.stringify({...payload, session_id: sessionId}),
  });
  let result = {};
  try { result = await response.json(); } catch (_) { /* use generic error */ }
  if (handleUnauthorized(response)) throw new Error(result.error || '需要密码登录');
  if (!response.ok) throw new Error(result.error || '请求失败');
  return result;
}

function startEvents() {
  if (events) return;
  const query = new URLSearchParams({mode: 'delta'});
  if (selectedSessionId) query.set('session_id', selectedSessionId);
  const source = new EventSource(`/api/events?${query}`);
  const state = new StreamSnapshot();
  const generation = selectionGeneration;
  const current = () => events === source && generation === selectionGeneration;
  events = source;
  deltaStreamReady = false;
  for (const event of ['snapshot', 'delta']) source.addEventListener(event, message => {
    if (!current()) return;
    try {
      const snapshot = state.apply(event, JSON.parse(message.data));
      deltaStreamReady = true;
      streamRevision += 1;
      // Avoid retaining old-version UI after a new baseline on reconnection.
      if (event === 'snapshot') lastVersion = -1;
      render(snapshot);
    } catch (_) {
      source.close(); events = null; deltaStreamReady = false;
      setNotice('实时数据正在重新同步…');
      setTimeout(() => { if (generation === selectionGeneration && appAuthenticated) startEvents(); }, 500);
    }
  });
  // Backward compatible with servers exposing only update notifications.
  source.addEventListener('update', () => { if (current()) { deltaStreamReady = false; scheduleRefresh(); } });
  source.onopen = async () => {
    if (!current()) return;
    try { await authenticationStatus(); } catch (_) { /* retry on connection error */ }
    if (current() && !latestSnapshot?.last_error) setNotice('已连接真实 Codex Session。');
  };
  source.onerror = async () => {
    if (!current()) return;
    deltaStreamReady = false;
    try {
      const status = await authenticationStatus();
      if (!current()) return;
      if (status.required && !status.authenticated) {
        showAuthentication('登录状态已失效，请重新输入密码。', true);
        return;
      }
    } catch (_) { /* keep EventSource retry behavior */ }
    if (!current()) return;
    scheduleRefresh();
    setNotice('实时连接暂时断开，浏览器正在重连…', true);
  };
}

async function startAuthenticatedApp() {
  if (appAuthenticated) return;
  appAuthenticated = true;
  hideAuthentication();
  refreshPublicEntries();
  startEvents();
}

let publicEntryItems = [];
let publicEntriesLoading = false;
let publicEntrySignature = '';

function renderPublicEntries() {
  const root = document.getElementById('public-entries');
  const signature = JSON.stringify([publicEntryItems, selectedSessionId]);
  if (signature === publicEntrySignature) return;
  publicEntrySignature = signature;
  const links = [];
  for (const entry of publicEntryItems) {
    if (!['frp', 'cloudflare'].includes(entry.kind)) continue;
    let url;
    try {
      url = new URL(entry.origin);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
    } catch (_) { continue; }
    if (selectedSessionId) url.searchParams.set('session', selectedSessionId);
    const name = entry.kind === 'frp' ? 'FRP' : 'Cloudflare';
    const link = el('a', `public-entry ${entry.kind}`);
    link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.title = `${name} · ${url.origin}\n检测到进程运行；配置关联及公网连通性未验证\n代理其他服务：${url.origin}/proxy/127.0.0.1:13333/\n前端示例：${url.origin}/proxy/127.0.0.1:3301/#/login\n127.0.0.1 指运行 Share 的电脑；局域网服务可替换为其 IP:端口`;
    link.setAttribute('aria-label', `打开 ${name} 公网入口（新标签页）`);
    link.append(icon(entry.kind));
    links.push(link);
  }
  root.replaceChildren(...links);
  root.hidden = !links.length;
}

async function refreshPublicEntries() {
  if (!appAuthenticated || document.hidden || publicEntriesLoading) return;
  publicEntriesLoading = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch('/api/public-entries', {cache: 'no-store', signal: controller.signal});
    if (!response.ok) throw new Error('entry status unavailable');
    const data = await response.json();
    publicEntryItems = appAuthenticated && Array.isArray(data.items) ? data.items : [];
  } catch (_) { publicEntryItems = []; }
  finally {
    clearTimeout(timeout); publicEntriesLoading = false; renderPublicEntries();
  }
}
setInterval(refreshPublicEntries, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { publicEntryItems = []; renderPublicEntries(); }
  else refreshPublicEntries();
});

async function bootstrapAuthentication() {
  try {
    const status = await authenticationStatus();
    if (status.required && !status.authenticated) {
      showAuthentication();
      return;
    }
    await startAuthenticatedApp();
  } catch (error) {
    showAuthentication(error.message || '无法连接共享服务，请稍后刷新。', true);
  }
}

async function changeSessionConnection(sessionId, reconnect, button) {
  if (!reconnect && !window.confirm('移出共享会同时释放占用，并从配置名单删除。真实会话和历史会保留，是否继续？')) return;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const path = reconnect ? '/api/session/reconnect' : '/api/sessions/remove';
    const extra = reconnect ? {} : await prepareSharedChange();
    const result = await mutateForSession(path, sessionId, extra);
    const changed = reconnect ? result.reconnected : result.removed;
    setNotice(changed
      ? reconnect ? 'Session 已重新连接。' : 'Session 已释放并移出共享，配置已保存。'
      : reconnect ? 'Session 已经处于连接状态。' : 'Session 已经释放。');
    await refresh();
  } catch (error) {
    setNotice(error.message, true);
  } finally {
    button.removeAttribute('aria-busy');
    if (button.isConnected) button.disabled = false;
  }
}

function fileToPayload(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`无法读取 ${file.name}`));
    reader.onload = () => resolve({
      name: file.name || `clipboard-${Date.now()}.${file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1]}`,
      mime: file.type,
      data: String(reader.result).split(',', 2)[1],
    });
    reader.readAsDataURL(file);
  });
}

function renderPreviews() {
  previewObjectUrls.forEach(url => URL.revokeObjectURL(url));
  previewObjectUrls = [];
  previews.replaceChildren();
  selectedFiles.forEach((file, index) => {
    const isDocument = documentExtensions.has(fileExtension(file));
    const card = isDocument ? documentCard(file) : el('div', 'preview');
    if (!isDocument) {
      const img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      previewObjectUrls.push(img.src);
      img.alt = file.name || `待发送图片 ${index + 1}`;
      card.append(img);
    }
    const remove = el('button');
    remove.type = 'button';
    remove.className = isDocument ? 'document-remove' : '';
    remove.disabled = sendingMessage;
    remove.setAttribute('aria-label', `移除 ${file.name || '图片'}`);
    remove.append(icon('close'));
    remove.addEventListener('click', () => { selectedFiles.splice(index, 1); renderPreviews(); updateSendState(); });
    card.append(remove);
    previews.append(card);
  });
}

function updateSendState() {
  autoGrow();
  const connected = (latestSnapshot?.connection || 'connected') === 'connected';
  sendButton.disabled = sendingMessage || !connected || (!input.value.trim() && !selectedFiles.length);
}

function fileExtension(file) { return String(file.name || '').toLowerCase().endsWith('.tar.gz') ? 'tar.gz' : String(file.name || '').split('.').pop().toLowerCase(); }

function fileSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}

function documentCard(file, onPreview = null) {
  const card = el('div', 'document-card');
  card.append(el('span', 'document-type', fileExtension(file).toUpperCase()));
  const details = el('div', 'document-details');
  const name = el(onPreview ? 'button' : 'span', `document-name${onPreview ? ' document-preview-button' : ''}`, file.name);
  name.title = file.name;
  if (onPreview) {
    name.type = 'button';
    name.disabled = Boolean(file.missing);
    name.setAttribute('aria-label', `预览 ${file.name}`);
    name.addEventListener('click', onPreview);
  }
  details.append(name, el('span', 'document-size', fileSize(file.size)));
  if (file.warning) details.append(el('span', 'document-warning', file.warning));
  card.append(details);
  return card;
}

function addImageFiles(files) {
  if (sendingMessage) return;
  const all = Array.from(files || []);
  const errors = [];
  let added = 0;
  for (const file of all) {
    const isDocument = documentExtensions.has(fileExtension(file));
    const isImage = !isDocument && allowedImageTypes.has(file.type);
    const count = selectedFiles.filter(item => documentExtensions.has(fileExtension(item)) === isDocument).length;
    const documentBytes = selectedFiles.filter(item => documentExtensions.has(fileExtension(item))).reduce((sum, item) => sum + item.size, 0);
    const wireBytes = [...selectedFiles, file].reduce((sum, item) => sum + Math.ceil(item.size / 3) * 4, 1024 * 1024);
    if (!isDocument && !isImage) errors.push(`${file.name}：支持图片、源码、配置、日志、SVG、ZIP、TAR.GZ、MD、TXT、HTML、DOCX、PDF、XLSX、XLS；旧 DOC 请转为 DOCX。`);
    else if (!file.size || file.size > (isDocument ? maxDocumentBytes : maxImageBytes)) errors.push(`${file.name}：文件为空或超过 ${fileSize(isDocument ? maxDocumentBytes : maxImageBytes)}。`);
    else if (count >= (isDocument ? maxDocuments : maxImages)) errors.push(`每条消息最多 ${maxDocuments} 个文档、${maxImages} 张图片。`);
    else if ((isDocument && documentBytes + file.size > 100 * 1024 * 1024) || wireBytes > maxRequestBytes) errors.push('本条消息附件总大小超限，请分条发送。');
    else { selectedFiles.push(file); added += 1; }
  }
  renderPreviews(); updateSendState();
  if (errors.length) setNotice(errors.join(' '), true);
  else if (added) setNotice(`已加入 ${added} 个附件。文档仅提取文字，扫描 PDF 需先 OCR。`);
}

function autoGrow() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 210)}px`;
}

async function sendCurrentMessage() {
  if (sendingMessage || sendButton.disabled) return;
  const text = input.value.trim();
  if (!text && !selectedFiles.length) return setNotice('请输入文字或选择附件。', true);
  const targetSession = selectedSessionId || null;
  const files = [...selectedFiles];
  sendingMessage = true;
  input.disabled = imageInput.disabled = true;
  renderPreviews(); updateSendState();
  sendButton.setAttribute('aria-busy', 'true');
  setNotice('正在上传、校验文档并加入队列…');
  try {
    const images = await Promise.all(files.filter(file => !documentExtensions.has(fileExtension(file))).map(fileToPayload));
    const documents = await Promise.all(files.filter(file => documentExtensions.has(fileExtension(file))).map(fileToPayload));
    await mutateForSession('/api/messages', targetSession, {text, images, documents});
    input.value = '';
    imageInput.value = '';
    selectedFiles = [];
    renderPreviews(); autoGrow();
    setNotice('已发送，正在等待 Codex 处理。');
    await refresh();
  } catch (error) {
    setNotice(error.message, true);
  } finally {
    sendingMessage = false;
    input.disabled = imageInput.disabled = false;
    sendButton.removeAttribute('aria-busy');
    renderPreviews();
    updateSendState();
  }
}

function closeMenu() { taskMenu.hidden = true; menuToggle.setAttribute('aria-expanded', 'false'); }
function closeModelPanel() { modelPanel.hidden = true; modelToggle.setAttribute('aria-expanded', 'false'); }
function closeSidebar() { sidebar.classList.remove('open'); mobileScrim.hidden = true; }

function selectSession(next) {
  if (sendingMessage) {
    sessionSelect.value = selectedSessionId;
    return setNotice('附件正在发送，请完成后再切换会话。');
  }
  if (!next || next === selectedSessionId) return;
  if (typeof exitInlineHistorySelection === 'function') exitInlineHistorySelection();
  sessionDrafts.set(selectedSessionId, {text: input.value, files: [...selectedFiles]});
  const draft = sessionDrafts.get(next);
  input.value = draft?.text || '';
  selectedFiles = [...(draft?.files || [])];
  renderPreviews();
  taskNotifications.reset();
  selectedSessionId = next;
  sessionNotice.update(next, null);
  selectionGeneration += 1;
  refreshController?.abort();
  historyTimeline.reset();
  manuallyExpanded.clear(); manuallyCollapsed.clear();
  latestSnapshot = null;
  updateSendState();
  lastVersion = -1;
  closeMenu(); closeModelPanel(); closeFilePreview(); closeImageLightbox({restoreFocus: false});
  const loading = el('div', 'initial-loading');
  const ring = el('span', 'loading-ring');
  ring.setAttribute('aria-hidden', 'true');
  loading.append(ring, el('p', '', '正在切换 Codex Session…'));
  timeline.replaceChildren(loading);
  const url = new URL(window.location.href);
  url.searchParams.set('session', next);
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  setNotice(`正在切换到 ${shortId(next)}…`);
  if (events) { events.close(); events = null; }
  deltaStreamReady = false;
  startEvents();
}

sessionSelect.addEventListener('change', () => selectSession(sessionSelect.value));

const projectProfiles = LanProfiles.mount({
  body: filePreviewBody, title: filePreviewTitle, path: filePreviewPath,
  request: fetchHistoryJson, mutate, markdown: renderMarkdown, changed: scheduleRefresh,
  show: project => {
    const active = document.activeElement;
    previewReturnFocus = active instanceof HTMLElement && !filePreview.contains(active) ? active : null;
    previewRequestId += 1; currentFileReference = null; setFileDownload();
    document.getElementById('file-preview-refresh').hidden = true;
    filePreviewDownload.hidden = true;
    filePreviewTitle.textContent = project.name || '项目资料'; filePreviewPath.textContent = project.cwd;
    filePreview.setAttribute('aria-label', '项目资料与文件预览');
    filePreview.setAttribute('aria-hidden', 'false'); appShell.classList.add('preview-open');
    resetOuterLayoutScroll(); filePreviewBody.focus({preventScroll: true});
  },
});

const noticePanel = document.getElementById('session-notice-panel');
document.body.append(noticePanel);
function positionNotice() {
  if (noticePanel.hidden) return;
  const bounds = document.querySelector('.main-panel').getBoundingClientRect();
  const anchor = document.getElementById('session-notice-toggle').getBoundingClientRect();
  const left = Math.max(12, bounds.left + 12), right = Math.min(innerWidth - 12, bounds.right - 12);
  const width = Math.min(420, Math.max(0, right - left));
  const top = Math.min(anchor.bottom + 8, Math.max(12, innerHeight - 160));
  Object.assign(noticePanel.style, {
    width: `${width}px`, left: `${Math.max(left, Math.min(anchor.left, right - width))}px`,
    top: `${top}px`, maxHeight: `${Math.max(0, Math.min(460, innerHeight - top - 12))}px`,
  });
}
const sessionNotice = LanNotice.mount({
  root: document.getElementById('session-notice'), toggle: document.getElementById('session-notice-toggle'),
  body: document.getElementById('session-notice-body'), status: document.getElementById('session-notice-status'),
  retry: document.getElementById('session-notice-retry'), edit: document.getElementById('session-notice-edit'),
  panel: noticePanel, close: document.getElementById('session-notice-close'), document,
  position: positionNotice, beforeOpen: () => { closeMenu(); closeModelPanel(); },
  request: fetchHistoryJson, markdown: renderMarkdown,
  editProject: project => projectProfiles.open(project, true),
  layout: change => {
    const top = timeline.scrollTop;
    const following = timelineBottomDistance() < 2;
    change();
    timeline.scrollTop = following ? timeline.scrollHeight : top;
    syncScrollToBottomButton();
  },
});
new ResizeObserver(positionNotice).observe(document.querySelector('.main-panel'));
window.addEventListener('resize', positionNotice);

async function prepareSharedChange() {
  const state = await fetchHistoryJson('/api/sessions/management');
  const confirmed = state.mode !== 'selected';
  if (confirmed && !window.confirm('此操作会将当前共享名单固定为“指定会话”，不再自动发现全部会话。是否继续？')) throw new Error('已取消共享名单修改');
  if (state.legacy_session_ids.length) {
    const include = window.confirm(`发现 ${state.legacy_session_ids.length} 个旧版共享记录。确定：导入配置；取消：仅保留当前配置名单。`);
    await mutate('/api/sessions/migrate', {include, confirm_selected: confirmed});
  }
  return {confirm_selected: confirmed};
}

LanTasks.mount({
  request: fetchHistoryJson,
  mutate: async (path, payload) => mutateForSession(path, payload.session_id || null, {...payload, ...await prepareSharedChange()}),
  current: () => ({cwd: latestSnapshot?.thread?.cwd}),
  canSubmit: () => {
    if (!appAuthenticated) { setNotice('请先登录。', true); return false; }
    if (sendingMessage) { setNotice('附件正在发送，请完成后再操作。'); return false; }
    return true;
  },
  onAdded: result => {
    scheduleRefresh();
    setNotice(result.already_shared ? '该会话已在左侧共享任务中。' : '会话已添加到左侧共享任务。');
  },
  onCreated: result => { selectSession(result.session_id); closeSidebar(); },
});

imageInput.addEventListener('change', () => { addImageFiles(imageInput.files); imageInput.value = ''; });
document.getElementById('attach-files').addEventListener('click', () => { if (!sendingMessage) imageInput.click(); });
sendButton.addEventListener('click', sendCurrentMessage);
input.addEventListener('input', updateSendState);
input.addEventListener('compositionstart', () => { composing = true; });
input.addEventListener('compositionend', () => { composing = false; updateSendState(); });
input.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || composing || event.isComposing || event.keyCode === 229) return;
  event.preventDefault(); sendCurrentMessage();
});
input.addEventListener('paste', event => {
  const imageFiles = Array.from(event.clipboardData?.items || [])
    .filter(item => item.kind === 'file' && allowedImageTypes.has(item.type))
    .map(item => item.getAsFile()).filter(Boolean);
  if (!imageFiles.length) return;
  event.preventDefault(); addImageFiles(imageFiles);
});

for (const eventName of ['dragenter', 'dragover']) {
  composerRegion.addEventListener(eventName, event => {
    event.preventDefault();
    if (eventName === 'dragenter') dragDepth += 1;
    composerRegion.classList.add('dragging'); composer.classList.add('drag-over');
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });
}
composerRegion.addEventListener('dragleave', event => {
  event.preventDefault(); dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) { composerRegion.classList.remove('dragging'); composer.classList.remove('drag-over'); }
});
composerRegion.addEventListener('drop', event => {
  event.preventDefault(); dragDepth = 0;
  composerRegion.classList.remove('dragging'); composer.classList.remove('drag-over');
  addImageFiles(event.dataTransfer?.files);
});

menuToggle.addEventListener('click', event => {
  sessionNotice.close();
  event.stopPropagation(); closeModelPanel(); taskMenu.hidden = !taskMenu.hidden;
  menuToggle.setAttribute('aria-expanded', String(!taskMenu.hidden));
});
modelToggle.addEventListener('click', event => {
  sessionNotice.close();
  event.stopPropagation(); closeMenu(); modelPanel.hidden = !modelPanel.hidden;
  modelToggle.setAttribute('aria-expanded', String(!modelPanel.hidden));
  if (!modelPanel.hidden) populateModelPanel();
});
const customModelAdd = document.getElementById('custom-model-add');
customModelAdd.addEventListener('click', async () => {
  if (customModelAdd.disabled || !selectedSessionId) return;
  const target = selectedSessionId;
  customModelAdd.disabled = true;
  const message = document.getElementById('custom-model-message');
  message.textContent = '正在保存…';
  try {
    const result = await mutateForSession('/api/models/add', target, {
      model: document.getElementById('custom-model-id').value.trim(),
      name: document.getElementById('custom-model-name').value.trim(),
    });
    if (selectedSessionId === target) {
      latestSnapshot.model_catalog = result.model_catalog;
      populateModelPanel();
    }
    message.textContent = '已添加并保存，请在模型列表选择后应用。';
    document.getElementById('custom-model-id').value = '';
    document.getElementById('custom-model-name').value = '';
  } catch (error) { message.textContent = error.message; }
  finally { customModelAdd.disabled = false; }
});
modelSelect.addEventListener('change', () => {
  const entry = selectedModelEntry();
  renderEffortOptions(entry, entry?.default_reasoning_effort || '');
  renderSpeedOptions(entry, '');
});
modelApply.addEventListener('click', async () => {
  modelApply.disabled = true;
  modelApply.setAttribute('aria-busy', 'true');
  try {
    await mutate('/api/settings/model', {
      model: modelSelect.value,
      reasoning_effort: effortSelect.value,
      service_tier: speedSelect.value || null,
    });
    closeModelPanel();
    setNotice('模型设置已更新，并同步到所有页面。');
    await refresh();
  } catch (error) {
    setNotice(error.message, true);
  } finally {
    modelApply.removeAttribute('aria-busy');
    if (!modelPanel.hidden) renderModelControls(latestSnapshot || {}, latestSnapshot?.status === 'processing', Number(latestSnapshot?.queue_size || 0));
  }
});
document.addEventListener('click', event => {
  if (!taskMenu.contains(event.target) && event.target !== menuToggle) closeMenu();
  if (!modelControl.contains(event.target)) closeModelPanel();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (imageLightbox.open) {
      event.preventDefault();
      closeImageLightbox();
      return;
    }
    closeMenu(); closeModelPanel(); closeSidebar(); closeFilePreview();
  }
});

imageLightboxClose.addEventListener('click', () => closeImageLightbox());
imageLightbox.addEventListener('cancel', event => {
  event.preventDefault();
  closeImageLightbox();
});
imageLightbox.addEventListener('click', event => {
  if (event.target === imageLightbox || event.target === imageLightboxStage) closeImageLightbox();
});
imageLightboxImage.addEventListener('load', () => {
  imageLightboxImage.hidden = false;
  imageLightboxError.hidden = true;
});
imageLightboxImage.addEventListener('error', () => {
  imageLightboxImage.hidden = true;
  imageLightboxError.hidden = false;
});

document.getElementById('file-preview-close').addEventListener('click', closeFilePreview);
document.getElementById('file-preview-refresh').addEventListener('click', () => {
  if (currentFileReference) openFilePreview(currentFileReference);
});

document.getElementById('copy-session').addEventListener('click', async () => {
  closeMenu();
  const id = latestSnapshot?.thread_id || latestSnapshot?.thread?.id;
  if (!id) return setNotice('Session ID 尚未就绪。', true);
  try { await navigator.clipboard.writeText(id); setNotice('Session ID 已复制。'); }
  catch (_) { setNotice(`Session ID：${id}`); }
});

const forkDialog = document.getElementById('fork-dialog');
const forkStatus = document.getElementById('fork-status');
const forkSave = document.getElementById('fork-save');
const forkCancel = document.getElementById('fork-cancel');
let forkTarget = null, forkRequest = null, forkSaving = false;
document.getElementById('fork-session').addEventListener('click', () => {
  closeMenu();
  if (!selectedSessionId || forkSaving) return;
  if (sendingMessage) return setNotice('附件正在发送，请完成后再创建分叉。', true);
  forkTarget = selectedSessionId; forkRequest = LanTasks.newRequestId(globalThis.crypto);
  document.getElementById('fork-source').textContent = latestSnapshot?.thread?.name || threadTitle.textContent;
  forkStatus.textContent = ''; forkSave.disabled = false;
  forkDialog.showModal(); forkSave.focus();
});
forkCancel.addEventListener('click', () => { if (!forkSaving) forkDialog.close(); });
forkDialog.addEventListener('cancel', event => { if (forkSaving) event.preventDefault(); });
document.getElementById('fork-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (forkSaving || !forkTarget) return;
  forkSaving = true; forkSave.disabled = forkCancel.disabled = true;
  forkStatus.textContent = '正在复制历史并登记新会话，大会话可能需要一些时间…';
  try {
    const options = await prepareSharedChange();
    const result = await mutateForSession('/api/sessions/fork', forkTarget, {request_id: forkRequest, ...options});
    forkDialog.close(); selectSession(result.session_id); closeSidebar();
    setNotice('聊天分叉已创建，原会话保持不变。');
  } catch (error) { forkStatus.textContent = error.message || '创建分叉失败，请重试。'; }
  finally { forkSaving = false; forkSave.disabled = forkCancel.disabled = false; }
});

// Capture the session at dialog open: switching tabs must never change the target.
const resetDialog = document.getElementById('reset-dialog');
const resetSave = document.getElementById('reset-save');
const resetCancel = document.getElementById('reset-cancel');
const resetStatus = document.getElementById('reset-status');
let resetTarget = null, resetSaving = false;
document.getElementById('reset-session').addEventListener('click', () => {
  closeMenu();
  if (!selectedSessionId || resetSaving) return;
  resetTarget = selectedSessionId;
  document.getElementById('reset-source').textContent = latestSnapshot?.thread?.name || threadTitle.textContent;
  resetStatus.textContent = '';
  resetDialog.showModal(); resetCancel.focus();
});
resetCancel.addEventListener('click', () => { if (!resetSaving) resetDialog.close(); });
resetDialog.addEventListener('cancel', event => { if (resetSaving) event.preventDefault(); });
document.getElementById('reset-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (resetSaving || !resetTarget) return;
  const target = resetTarget;
  resetSaving = true; resetSave.disabled = resetCancel.disabled = true;
  resetStatus.textContent = '正在重建会话连接并同步历史…';
  try {
    const result = await mutateForSession('/api/session/reset', target, {confirmed:true});
    resetDialog.close();
    if (selectedSessionId === target) {
      setNotice(result.reset ? '会话已重置并重新连接。' : '当前会话已连接，无需重置。');
      await refresh();
    }
  } catch (error) { resetStatus.textContent = error.message || '重置失败'; }
  finally { resetSaving = false; resetSave.disabled = resetCancel.disabled = false; }
});

const compactDialog = document.getElementById('compact-dialog');
const compactSave = document.getElementById('compact-save');
const compactCancel = document.getElementById('compact-cancel');
const compactStatus = document.getElementById('compact-status');
let compactTarget = null, compactSaving = false;
document.getElementById('compact-session').addEventListener('click', () => {
  closeMenu();
  if (!selectedSessionId || compactSaving) return;
  compactTarget = selectedSessionId;
  document.getElementById('compact-source').textContent = latestSnapshot?.thread?.name || threadTitle.textContent;
  compactStatus.textContent = '';
  compactDialog.showModal(); compactCancel.focus();
});
compactCancel.addEventListener('click', () => { if (!compactSaving) compactDialog.close(); });
compactDialog.addEventListener('cancel', event => { if (compactSaving) event.preventDefault(); });
document.getElementById('compact-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (compactSaving || !compactTarget) return;
  const target = compactTarget;
  compactSaving = true; compactSave.disabled = compactCancel.disabled = true;
  compactStatus.textContent = '正在请求 Codex 压缩上下文…';
  try {
    await mutateForSession('/api/session/compact', target);
    compactDialog.close();
    if (selectedSessionId === target) { setNotice('已请求压缩，进度将由 Codex 实时同步。'); await refresh(); }
  } catch (error) { compactStatus.textContent = error.message || '压缩请求失败'; }
  finally { compactSaving = false; compactSave.disabled = compactCancel.disabled = false; }
});

const renameDialog = document.getElementById('rename-dialog');
const renameInput = document.getElementById('rename-name');
const renameError = document.getElementById('rename-error');
const renameSave = document.getElementById('rename-save');
const renameCancel = document.getElementById('rename-cancel');
let renameTarget = null, renameSaving = false;
document.getElementById('rename-session').addEventListener('click', () => {
  closeMenu();
  if (!selectedSessionId || renameSaving) return;
  renameTarget = selectedSessionId;
  renameInput.value = latestSnapshot?.thread?.name || threadTitle.textContent;
  renameError.textContent = '';
  renameDialog.showModal(); renameInput.focus(); renameInput.select();
});
renameCancel.addEventListener('click', () => { if (!renameSaving) renameDialog.close(); });
renameDialog.addEventListener('cancel', event => { if (renameSaving) event.preventDefault(); });
document.getElementById('rename-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (renameSaving || !renameTarget) return;
  const name = renameInput.value.trim();
  if (!name || [...name].length > 100 || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(renameInput.value)) {
    renameError.textContent = '请输入 1～100 个字符，不能包含换行或控制字符。';
    renameInput.focus(); return;
  }
  renameSaving = true;
  renameSave.disabled = renameCancel.disabled = renameInput.disabled = true;
  renameError.textContent = '';
  try {
    await mutateForSession('/api/session/rename', renameTarget, {name});
    renameDialog.close(); setNotice('会话名称已写回 Codex。');
    refresh().catch(error => setNotice(`名称已保存，但刷新失败：${error.message}`, true));
  } catch (error) { renameError.textContent = error.message || '重命名失败，请重试。'; }
  finally {
    renameSaving = false;
    renameSave.disabled = renameCancel.disabled = renameInput.disabled = false;
  }
});

resyncButton.addEventListener('click', async () => {
  closeMenu(); setNotice('正在从真实 Session 重新同步…');
  try {
    const result = await mutate('/api/resync');
    setNotice(result.resynced ? '已从真实 Session 重新同步。' : '任务执行中，稍后再同步。');
    await refresh();
  } catch (error) { setNotice(error.message, true); }
});

releaseSessionButton.addEventListener('click', () => {
  closeMenu();
  changeSessionConnection(selectedSessionId, false, releaseSessionButton);
});

reconnectSessionButton.addEventListener('click', () => {
  closeMenu();
  changeSessionConnection(selectedSessionId, true, reconnectSessionButton);
});

clearQueueButton.addEventListener('click', async () => {
  const count = Number(latestSnapshot?.queue_size || 0);
  if (!count) return setNotice('排队列表为空。');
  if (!window.confirm(`确定清空 ${count} 条尚未开始的排队消息吗？`)) return;
  clearQueueButton.disabled = true;
  clearQueueButton.setAttribute('aria-busy', 'true');
  try {
    const result = await mutate('/api/queue/clear');
    setNotice(result.cleared ? `已清空 ${result.cleared} 条排队消息。` : '排队列表已经为空。');
    await refresh();
  } catch (error) {
    setNotice(error.message, true);
  } finally {
    clearQueueButton.removeAttribute('aria-busy');
    clearQueueButton.disabled = Number(latestSnapshot?.queue_size || 0) === 0;
  }
});

const stopCurrentTask = document.getElementById('stop-current-task');
let stopRequestPending = false;
async function stopCurrentTaskRequest() {
  if (stopRequestPending || !selectedSessionId) return;
  const target = selectedSessionId;
  stopRequestPending = true;
  stopCurrentTask.disabled = true;
  closeMenu();
  try {
    const result = await mutateForSession('/api/cancel', target);
    if (selectedSessionId === target) setNotice(result.cancelled ? '已请求停止当前任务，正在等待结束。排队消息仍保留。' : '当前没有活动任务。');
  } catch (error) { if (selectedSessionId === target) setNotice(error.message, true); }
  finally { stopRequestPending = false; stopCurrentTask.disabled = false; }
}
cancelButton.addEventListener('click', stopCurrentTaskRequest);
stopCurrentTask.addEventListener('click', stopCurrentTaskRequest);

document.getElementById('sidebar-toggle').addEventListener('click', () => { sidebar.classList.add('open'); mobileScrim.hidden = false; });
document.getElementById('sidebar-close').addEventListener('click', closeSidebar);
mobileScrim.addEventListener('click', closeSidebar);
timeline.addEventListener('scroll', syncScrollToBottomButton, {passive: true});
scrollToBottomButton.addEventListener('click', scrollTimelineToBottom);

authForm.addEventListener('submit', async event => {
  event.preventDefault();
  authSubmit.disabled = true;
  authSubmit.setAttribute('aria-busy', 'true');
  authMessage.textContent = '正在验证…';
  authMessage.classList.remove('error');
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf},
      body: JSON.stringify({password: authPassword.value}),
    });
    let result = {};
    try { result = await response.json(); } catch (_) { /* use generic error */ }
    if (!response.ok) throw new Error(result.error || (response.status === 429 ? '密码尝试过多，请稍后再试' : '密码错误'));
    // Read notification settings before the first SSE baseline after password login.
    await authenticationStatus();
    await startAuthenticatedApp();
  } catch (error) {
    authMessage.textContent = error.message || '无法登录';
    authMessage.classList.add('error');
    authPassword.select();
  } finally {
    authSubmit.removeAttribute('aria-busy');
    authSubmit.disabled = false;
  }
});

updateSendState();
syncScrollToBottomButton();
bootstrapAuthentication();


// Native session migration never sends a user turn or copies login credentials.
const migrationDialog = document.getElementById('migration-dialog');
const migrationFile = document.getElementById('migration-file');
const migrationSubmit = document.getElementById('migration-submit');
const migrationError = document.getElementById('migration-error');
const migrationProject = document.getElementById('migration-project');
const migrationCopy = document.getElementById('migration-copy');
let migrationBusy = false;
async function migrationUpload(action, file) {
  const response = await fetch(`/api/migration/${action}?project=${encodeURIComponent(migrationProject.value)}&mode=${migrationCopy.checked ? 'copy' : 'original'}`, {
    method: 'POST', headers: {'Content-Type': 'application/zip', 'X-CSRF-Token': csrf}, body: file,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '迁移失败');
  return result;
}
const exportDialog = document.getElementById('migration-export-dialog');
const exportSelect = document.getElementById('migration-export-session');
const exportStatus = document.getElementById('migration-export-status');
const exportDownloads = document.getElementById('migration-export-downloads');
const exportSubmit = document.getElementById('migration-export-submit');
const exportMore = document.getElementById('migration-export-more');
let exportBusy = false;
function sharedExportChoices(snapshot) {
  return (snapshot?.sessions || []).map(item => ({
    id: item.thread_id, name: item.name || item.thread_id, cwd: item.cwd || '',
    busy: item.status === 'processing' || Number(item.queue_size || 0) > 0,
  })).filter(item => item.id);
}
document.getElementById('export-session').addEventListener('click', async () => {
  closeMenu(); exportStatus.textContent = '正在读取共享任务…'; exportSelect.replaceChildren();
  exportSubmit.disabled = true; exportMore.disabled = true; exportDialog.showModal();
  try {
    await refresh();
    const choices = sharedExportChoices(latestSnapshot);
    for (const item of choices) {
      const label = el('label', 'migration-session-choice');
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.value = item.id;
      checkbox.disabled = item.busy; checkbox.checked = !item.busy && item.id === selectedSessionId;
      label.append(checkbox, el('span', '', `${item.name}${item.busy ? '（处理中，暂不可导出）' : ''} · ${item.id} · ${item.cwd}`));
      exportSelect.append(label);
    }
    exportStatus.textContent = choices.length ? '请选择要导出的共享会话。' : '暂无共享任务。';
    exportSubmit.disabled = !choices.some(item => !item.busy); exportMore.disabled = exportSubmit.disabled;
  } catch(error) { exportStatus.textContent = error.message; }
});
exportMore.addEventListener('click', () => {
  const boxes = [...exportSelect.querySelectorAll('input:not(:disabled)')];
  const selectAll = boxes.some(box => !box.checked);
  boxes.forEach(box => {box.checked = selectAll;});
});
document.getElementById('migration-export-close').addEventListener('click', () => {if(!exportBusy)exportDialog.close();});
exportDialog.addEventListener('cancel', event => {if(exportBusy)event.preventDefault();});
document.getElementById('migration-export-form').addEventListener('submit', async event => {
  event.preventDefault();
  const boxes = [...exportSelect.querySelectorAll('input:checked:not(:disabled)')];
  const ids = boxes.map(box => box.value);
  if (exportBusy) return;
  if (!ids.length) {exportStatus.textContent = '请至少选择一个共享会话。'; return;}
  exportBusy = true; exportSubmit.disabled = true; exportMore.disabled = true;
  boxes.forEach(box => {box.disabled = true;});
  let completed = 0;
  const failures = [];
  try {
    for (const [index, sid] of ids.entries()) {
      exportStatus.textContent = `正在导出 ${index + 1}/${ids.length}：${sid}，请稍候…`;
      try {
        const response = await fetch('/api/migration/export', {method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':csrf}, body:JSON.stringify({export_session_id:sid})});
        if (!response.ok) throw new Error((await response.json()).error || '导出失败');
        const download = await response.json();
        const link = document.createElement('a'); link.href=download.url; link.download=download.name;
        link.textContent = `下载 / 重试：${download.name}（24 小时内有效）`;
        exportDownloads.append(link); link.click();
        completed += 1;
      } catch(error) {failures.push(`${sid}：${error.message}`);}
    }
    exportStatus.textContent = `已将 ${completed}/${ids.length} 个迁移包交给浏览器下载。${failures.length ? '失败：' + failures.join('；') : '如未收到全部文件，请允许本站下载多个文件。'}`;
  } finally {exportBusy=false;exportSubmit.disabled=false;exportMore.disabled=false;boxes.forEach(box=>{box.disabled=false;});}
});
document.getElementById('import-session').addEventListener('click', async () => {
  closeMenu(); migrationError.textContent=''; migrationSubmit.disabled=true; migrationCopy.checked=false;
  migrationFile.value=''; document.getElementById('migration-summary').textContent='';
  migrationDialog.showModal();
  try {
    const response=await fetch('/api/sessions/projects'); const data=await response.json();
    if (!response.ok) throw new Error(data.error || '读取项目失败');
    migrationProject.replaceChildren();
    for(const item of data.items || []) { const option=el('option','',item.cwd); option.value=item.cwd; migrationProject.append(option); }
  } catch(error) { migrationError.textContent=error.message; }
});
migrationFile.addEventListener('change', async () => {
  const file=migrationFile.files[0]; migrationSubmit.disabled=true; migrationError.textContent='';
  if (!file) return;
  try {
    const info=await migrationUpload('inspect',file);
    if (migrationFile.files[0]!==file) return;
    document.getElementById('migration-summary').textContent=`${info.name} · ${info.id} · 原目录 ${info.cwd}`;
    migrationSubmit.disabled=false;
  } catch(error) { migrationError.textContent=error.message; }
});
document.getElementById('migration-close').addEventListener('click',()=>{if(!migrationBusy)migrationDialog.close();});
migrationDialog.addEventListener('cancel',event=>{if(migrationBusy)event.preventDefault();});
document.getElementById('migration-form').addEventListener('submit',async event=>{
  event.preventDefault(); if(migrationBusy || !migrationFile.files[0])return;
  migrationBusy=true; migrationSubmit.disabled=true; migrationFile.disabled=true; migrationProject.disabled=true; migrationCopy.disabled=true;
  try {
    const result=await migrationUpload('import',migrationFile.files[0]);
    migrationDialog.close(); setNotice(`已导入原生会话 ${result.session_id}`); await refresh();
  } catch(error) { migrationError.textContent=error.message; }
  finally {migrationBusy=false; migrationFile.disabled=false; migrationProject.disabled=false; migrationCopy.disabled=false;}
});

const conversationSearch = document.getElementById('conversation-search');
let conversationSearchAbort, conversationSearchSession, conversationSearchNext, conversationSearchQuery;
function openConversationSearch(query = '') {
  conversationSearchAbort?.abort();
  conversationSearchSession = selectedSessionId;
  document.getElementById('conversation-search-scope').textContent = document.getElementById('thread-title').textContent;
  document.getElementById('conversation-query').value = query;
  document.getElementById('conversation-search-results').replaceChildren();
  document.getElementById('conversation-search-status').textContent = '输入关键词，查找当前会话的全部历史';
  document.getElementById('conversation-search-more').hidden = true;
  if (!conversationSearch.open) conversationSearch.showModal();
  document.getElementById('conversation-query').focus();
  if (query) searchConversation(0);
}
async function searchConversation(offset) {
  conversationSearchAbort?.abort();
  const controller = conversationSearchAbort = new AbortController();
  const status = document.getElementById('conversation-search-status');
  const more = document.getElementById('conversation-search-more');
  if (!offset) conversationSearchQuery = document.getElementById('conversation-query').value.trim();
  if (!conversationSearchQuery) return;
  status.textContent = '正在搜索全部历史…'; more.hidden = true;
  if (!offset) document.getElementById('conversation-search-results').replaceChildren();
  try {
    const params = new URLSearchParams({session_id:conversationSearchSession, q:conversationSearchQuery, offset:String(offset)});
    const result = await fetchHistoryJson(`/api/history/search?${params}`, controller.signal);
    if (controller.signal.aborted || !conversationSearch.open) return;
    const list = document.getElementById('conversation-search-results'); list.replaceChildren();
    for (const item of result.items) {
      const card = el('article', 'conversation-search-result');
      const heading = el('div', 'conversation-result-heading');
      const types = {userMessage:'我的消息', agentMessage:'Codex 回复', reasoning:'思考摘要', commandExecution:'命令输出', mcpToolCall:'工具记录', dynamicToolCall:'工具记录'};
      heading.append(el('span', '', types[item.type] || '过程记录'));
      const copy = el('button', '', '复制片段'); copy.type = 'button';
      copy.addEventListener('click', async () => {
        try { await copyActivityText(item.text); copy.textContent = '已复制'; }
        catch (_) { copy.textContent = '复制失败'; }
      });
      heading.append(copy); card.append(heading);
      const pre = el('pre', 'conversation-result-text');
      const escaped = conversationSearchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(escaped, 'giu');
      let start = 0;
      for (const match of item.text.matchAll(pattern)) {
        pre.append(document.createTextNode(item.text.slice(start, match.index)), el('mark', '', match[0]));
        start = match.index + match[0].length;
      }
      pre.append(document.createTextNode(item.text.slice(start)));card.append(pre);list.append(card);
    }
    conversationSearchNext = result.next; more.hidden = result.next === null;
    status.textContent = result.total ? `共 ${result.total} 段匹配，当前 ${offset + 1}–${offset + result.items.length}` : '没有找到匹配内容';
  } catch (error) { if (!controller.signal.aborted) status.textContent = `搜索失败：${error.message}`; }
}
document.getElementById('search-conversation').addEventListener('click', () => openConversationSearch());
document.getElementById('conversation-search-form').addEventListener('submit', event => {event.preventDefault();searchConversation(0);});
document.getElementById('conversation-search-more').addEventListener('click', () => searchConversation(conversationSearchNext));
document.getElementById('conversation-search-close').addEventListener('click', () => conversationSearch.close());
conversationSearch.addEventListener('close', () => conversationSearchAbort?.abort());

// Selections use native turn IDs; never retain a selection against a changed revision.
const historyManager = document.getElementById('history-manager');
const historyStatus = document.getElementById('history-manager-status');
const historyList = document.getElementById('history-manager-list');
let historySession, historyRevision, historyPage = [], historyOffset = 0, historyNext = null;
let historySelection = new Set(), historyBusy = false, historyGeneration = 0;
let historyBlocked = false;
const historyButton = id => document.getElementById(`history-manager-${id}`);
function updateHistoryControls() {
  historyButton('count').textContent = `已选 ${historySelection.size} 轮`;
  historyButton('delete').disabled = historyBusy || historyBlocked || !historySelection.size;
  historyButton('prev').disabled = historyBusy || historyOffset === 0;
  historyButton('next').disabled = historyBusy || historyNext === null;
  for (const id of ['select', 'clear', 'commit', 'cancel']) historyButton(id).disabled = historyBusy;
  for (const input of historyList.querySelectorAll('input')) input.disabled = historyBusy || input.dataset.unavailable === 'true';
}
async function loadHistoryManager(offset = 0) {
  const generation = ++historyGeneration;
  historyBusy = true; updateHistoryControls(); historyStatus.textContent = '正在读取原生历史…';
  historyButton('confirm').hidden = true;
  try {
    const result = await fetchHistoryJson(`/api/history/manage?${new URLSearchParams({session_id: historySession, offset: String(offset)})}`);
    if (generation !== historyGeneration) return;
    if (historyRevision && historyRevision !== result.revision) {
      historySelection.clear(); historyStatus.textContent = '历史已变化，已清除旧选择，请重新选择。';
    } else historyStatus.textContent = `共 ${result.total} 轮；可按住 Shift 连选本页范围。`;
    historyBlocked = Boolean(result.blocked_reason);
    if (historyBlocked) historyStatus.textContent = result.blocked_reason;
    else if (result.context_notice) historyStatus.textContent += ` ${result.context_notice}`;
    historyRevision = result.revision; historyOffset = offset; historyNext = result.next; historyPage = result.items;
    historyList.replaceChildren(); let anchor = null;
    historyPage.forEach((item, index) => {
      const label = el('label', 'history-manager-turn');
      const input = document.createElement('input'); input.type = 'checkbox'; input.checked = historySelection.has(item.id);
      input.disabled = !item.id;
      input.dataset.unavailable = String(!item.id);
      input.addEventListener('click', event => {
        const checked = input.checked;
        if (event.shiftKey && anchor !== null) {
          for (let i = Math.min(index, anchor); i <= Math.max(index, anchor); i++) {
            if (historyPage[i].id) checked ? historySelection.add(historyPage[i].id) : historySelection.delete(historyPage[i].id);
          }
          historyList.querySelectorAll('input').forEach((box, i) => box.checked = historySelection.has(historyPage[i].id));
        } else checked ? historySelection.add(item.id) : historySelection.delete(item.id);
        anchor = index; historyButton('confirm').hidden = true; updateHistoryControls();
      });
      const body = el('div'); body.append(el('small', '', item.time), el('p', '', item.text || '（无文字消息的轮次）'));
      label.append(input, body); historyList.append(label);
    });
  } catch (error) { historyStatus.textContent = error.message; }
  finally { if (generation === historyGeneration) {historyBusy = false; updateHistoryControls();} }
}
function openHistoryManager() {
  if (historyBusy) {historyManager.showModal(); return;}
  historySession = selectedSessionId; historyRevision = null; historySelection.clear();
  historyManager.showModal(); loadHistoryManager();
}
document.getElementById('manage-history').addEventListener('click', () => enterInlineHistorySelection());
document.getElementById('timeline').addEventListener('contextmenu', event => {
  if (event.defaultPrevented || event.shiftKey) return;
  const block = event.target.closest('.message, .activity-card, .turn-status');
  if (!block) return;
  showActivityMenu(event, block, {
    text: block.innerText || block.textContent || '',
    copy: text => copyActivityText(text).catch(error => {historyStatus.textContent = error.message;}),
    search: query => openConversationSearch(query),
    manageHistory: () => enterInlineHistorySelection(),
  });
});
historyButton('close').addEventListener('click', () => historyManager.close());
historyButton('prev').addEventListener('click', () => loadHistoryManager(Math.max(0, historyOffset - 50)));
historyButton('next').addEventListener('click', () => loadHistoryManager(historyNext));
historyButton('select').addEventListener('click', () => {
  historyPage.forEach(item => {if (item.id) historySelection.add(item.id);});
  historyList.querySelectorAll('input').forEach(input => input.checked = true); updateHistoryControls();
});
historyButton('clear').addEventListener('click', () => {
  historySelection.clear(); historyList.querySelectorAll('input').forEach(input => input.checked = false);
  historyButton('confirm').hidden = true; updateHistoryControls();
});
historyButton('delete').addEventListener('click', () => {historyButton('confirm').hidden = false; historyButton('cancel').focus();});
historyButton('cancel').addEventListener('click', () => historyButton('confirm').hidden = true);
historyButton('commit').addEventListener('click', async () => {
  if (historyBusy || !historySelection.size) return;
  historyBusy = true; updateHistoryControls(); historyStatus.textContent = '正在提交批量删除…';
  try {
    const job = await mutateForSession('/api/history/delete', historySession,
      {turn_ids: [...historySelection], revision: historyRevision, confirmed: true});
    for (;;) {
      const result = await fetchHistoryJson(`/api/history/delete-status?${new URLSearchParams({session_id: historySession, job_id: job.id})}`);
      historyStatus.textContent = result.message;
      if (result.state === 'error') throw new Error(result.message);
      if (result.state === 'done') {
        historySelection.clear(); historyList.replaceChildren(); historyButton('confirm').hidden = true;
        historyStatus.textContent = `${result.message}。备份：${result.result.backup}`; break;
      }
      await new Promise(resolve => setTimeout(resolve, 800));
    }
  } catch (error) { historyStatus.textContent = `删除未完成：${error.message}`; }
  finally {historyBusy = false; updateHistoryControls();}
});

let inlineHistory = {active: false, busy: false, session: null, revision: null, selected: new Set(), blocked: false, generation: 0};
const inlineHistoryBar = document.getElementById('inline-history-bar');
const inlineHistoryStatus = document.getElementById('inline-history-status');
function inlineHistoryRecordId(message) {
  return message.classList.contains('activity-group') || message.classList.contains('assistant')
    ? '__response__' : message.dataset.messageId;
}
const inlineControl = name => document.getElementById(`inline-history-${name}`);
function syncInlineHistoryCheckboxes(section) {
  const turnId = section.dataset.turnId;
  const visible = inlineHistory.active && inlineHistory.session === selectedSessionId;
  const records = [...section.querySelectorAll('.message, .activity-group')];
  const responseOwner = records.find(node => node.classList.contains('activity-group'))
    || records.find(node => node.classList.contains('assistant'));
  records.forEach(message => {
    const process = message.classList.contains('activity-group');
    const messageId = inlineHistoryRecordId(message);
    const key = JSON.stringify([turnId, messageId]);
    let label = message.historyCheckbox;
    if (!label) {
      label = el('label', 'inline-history-checkbox');
      label.title = messageId === '__response__' ? '选择本轮 Codex 回复（包含查看过程）' : '只选择这条用户消息';
      const input = document.createElement('input'); input.type = 'checkbox';
      input.setAttribute('aria-label', label.title);
      input.addEventListener('change', () => {
        if (inlineHistory.busy || !turnId || !messageId) return;
        input.checked ? inlineHistory.selected.add(key) : inlineHistory.selected.delete(key);
        updateInlineHistoryControls();
      });
      message.addEventListener('click', event => {
        if (!inlineHistory.active || inlineHistory.session !== selectedSessionId || input.disabled) return;
        if (event.defaultPrevented || event.target.closest('a, button, input, label, select, textarea, summary, [contenteditable], [role="button"]')) return;
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed && selection.toString()) return;
        input.checked ? inlineHistory.selected.delete(key) : inlineHistory.selected.add(key);
        updateInlineHistoryControls();
      });
      label.append(input); (process ? message.querySelector('summary') : message).prepend(label); message.historyCheckbox = label;
    }
    label.hidden = !visible || (messageId === '__response__' && message !== responseOwner);
    message.classList.toggle('history-selectable', visible);
    message.classList.toggle('history-selected', visible && inlineHistory.selected.has(key));
    const input = label.querySelector('input');
    input.checked = inlineHistory.selected.has(key);
    input.disabled = inlineHistory.busy || !turnId || !messageId;
  });
}
function updateInlineHistoryControls() {
  inlineControl('count').textContent = `已选 ${inlineHistory.selected.size} 条`;
  inlineControl('delete').textContent = inlineHistory.busy ? '正在处理…' : `删除所选${inlineHistory.selected.size ? `（${inlineHistory.selected.size}）` : ''}`;
  inlineControl('delete').disabled = inlineHistory.busy || inlineHistory.blocked || !inlineHistory.selected.size;
  for (const key of ['visible', 'clear']) inlineControl(key).disabled = inlineHistory.busy;
  document.querySelectorAll('#timeline .turn').forEach(section => {
    syncInlineHistoryCheckboxes(section);
  });
}
function exitInlineHistorySelection() {
  if (inlineHistory.busy) return;
  inlineHistory.generation++; inlineHistory.active = false; inlineHistory.selected.clear();
  inlineHistoryBar.hidden = true; updateInlineHistoryControls();
}
async function enterInlineHistorySelection() {
  if (inlineHistory.busy) {inlineHistoryBar.hidden = false; return;}
  const generation = ++inlineHistory.generation;
  inlineHistory.active = true; inlineHistory.session = selectedSessionId;
  inlineHistory.selected.clear(); inlineHistory.blocked = true;
  inlineHistoryBar.hidden = false; inlineHistoryStatus.textContent = '正在检查原生历史…'; updateInlineHistoryControls();
  closeSidebar();
  try {
    const result = await fetchHistoryJson(`/api/history/manage?${new URLSearchParams({session_id: inlineHistory.session, offset: '0'})}`);
    if (generation !== inlineHistory.generation) return;
    inlineHistory.revision = result.revision; inlineHistory.blocked = Boolean(result.blocked_reason);
    inlineHistoryStatus.textContent = result.blocked_reason || result.context_notice || '用户消息独立选择；Codex 回复与本轮查看过程共用一个复选框。删除前自动备份，不回退项目文件。';
  } catch (error) { if (generation === inlineHistory.generation) inlineHistoryStatus.textContent = error.message; }
  if (generation === inlineHistory.generation) updateInlineHistoryControls();
}
inlineControl('exit').addEventListener('click', exitInlineHistorySelection);
inlineControl('clear').addEventListener('click', () => {inlineHistory.selected.clear(); updateInlineHistoryControls();});
inlineControl('visible').addEventListener('click', () => {
  document.querySelectorAll('#timeline .turn').forEach(section => {
    section.querySelectorAll('.message, .activity-group').forEach(message => {
      const recordId = inlineHistoryRecordId(message);
      if (section.dataset.turnId && recordId) inlineHistory.selected.add(JSON.stringify([section.dataset.turnId, recordId]));
    });
  });
  updateInlineHistoryControls();
});
inlineControl('delete').addEventListener('click', async () => {
  if (inlineHistory.busy || inlineHistory.blocked || !inlineHistory.selected.size) return;
  inlineHistory.busy = true; updateInlineHistoryControls(); inlineHistoryStatus.textContent = '正在提交删除…';
  try {
    const records = [...inlineHistory.selected].map(key => {const [turn_id, item_id] = JSON.parse(key); return {turn_id, item_id};});
    const job = await mutateForSession('/api/history/delete-messages', inlineHistory.session,
      {records, revision: inlineHistory.revision, confirmed: true});
    for (;;) {
      const result = await fetchHistoryJson(`/api/history/delete-status?${new URLSearchParams({session_id: inlineHistory.session, job_id: job.id})}`);
      inlineHistoryStatus.textContent = result.message;
      if (result.state === 'error') throw new Error(result.message);
      if (result.state === 'done') {
        inlineHistory.selected.clear(); inlineHistory.blocked = true;
        const connectionNote = result.result.connection === 'connected'
          ? '已重新接管原会话，可继续发送消息。'
          : result.result.reconnect_error ? `删除成功，但重新接管失败：${result.result.reconnect_error}` : '会话保持释放状态，重新连接后可继续。';
        inlineHistoryStatus.textContent = `已删除 ${result.result.deleted_messages} 条记录，备份已保存。${result.result.context_reset ? '旧压缩摘要已清除，近期文字上下文已重建，较早记录仍可查看。' : ''}${connectionNote}`;
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 800));
    }
  } catch (error) { inlineHistoryStatus.textContent = `删除未完成：${error.message}`; }
  finally { inlineHistory.busy = false; updateInlineHistoryControls(); }
});
