const assert = require('node:assert/strict');
const {test} = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname, '../../lan_codex_share/web/app.js'), 'utf8');

function setup(mutate) {
  const elements = new Map();
  function get(id) {
    if (!elements.has(id)) elements.set(id, {handlers: {}, textContent: '', disabled: false,
      addEventListener(event, fn) { this.handlers[event] = fn; }, focus() {},
      showModal() { this.open = true; }, close() { this.open = false; }});
    return elements.get(id);
  }
  const switched = [], notices = [];
  const context = vm.createContext({document: {getElementById: get}, selectedSessionId: 'source',
    latestSnapshot: {thread: {name: '源会话'}}, threadTitle: {}, sendingMessage: false,
    LanTasks: {newRequestId: () => 'request-id'}, closeMenu() {}, closeSidebar() {},
    prepareSharedChange: async () => ({confirm_selected: true}), mutateForSession: mutate,
    selectSession: id => switched.push(id), setNotice: text => notices.push(text)});
  const start = source.indexOf("const forkDialog = document.getElementById('fork-dialog');");
  const end = source.indexOf('// Capture the session at dialog open', start);
  vm.runInContext(source.slice(start, end), context);
  return {get, context, switched, notices, click: () => get('fork-session').handlers.click(),
    submit: () => get('fork-form').handlers.submit({preventDefault() {}})};
}

test('fork captures source, suppresses double submit and switches to the new session', async () => {
  const calls = []; let finish;
  const ui = setup(async (...args) => { calls.push(args); return new Promise(resolve => { finish = resolve; }); });
  ui.click();
  assert.equal(ui.get('fork-source').textContent, '源会话');
  ui.context.selectedSessionId = 'other';
  const creating = ui.submit();
  await new Promise(resolve => setImmediate(resolve));
  await ui.submit();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '/api/sessions/fork');
  assert.equal(calls[0][1], 'source');
  assert.equal(calls[0][2].request_id, 'request-id');
  assert.equal(ui.get('fork-save').disabled, true);
  let blocked = false;
  ui.get('fork-dialog').handlers.cancel({preventDefault() { blocked = true; }});
  assert.equal(blocked, true);
  finish({session_id: 'branch'}); await creating;
  assert.deepEqual(ui.switched, ['branch']);
  assert.equal(ui.get('fork-dialog').open, false);
  assert.equal(ui.get('fork-save').disabled, false);
});

test('failure keeps dialog and retry ID; unsent attachments block opening', async () => {
  const calls = [];
  const ui = setup(async (...args) => { calls.push(args); throw Error('请等待任务完成'); });
  ui.context.sendingMessage = true; ui.click();
  assert.equal(ui.get('fork-dialog').open, undefined);
  ui.context.sendingMessage = false; ui.click();
  await ui.submit(); await ui.submit();
  assert.equal(ui.get('fork-dialog').open, true);
  assert.match(ui.get('fork-status').textContent, /请等待/);
  assert.equal(calls[0][2].request_id, calls[1][2].request_id);
  assert.equal(ui.switched.length, 0);
});
