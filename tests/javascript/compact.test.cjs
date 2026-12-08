const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../../lan_codex_share/web/app.js'), 'utf8');
const block = source.slice(source.indexOf('const compactDialog ='), source.indexOf('const renameDialog ='));
function setup(mutate) {
  const nodes = {};
  const node = id => nodes[id] ||= {textContent:'', disabled:false, handlers:{},
    addEventListener(type, fn){this.handlers[type]=fn;}, showModal(){this.open=true;},
    close(){this.open=false;}, focus(){}};
  const context = vm.createContext({document:{getElementById:node}, selectedSessionId:'first',
    latestSnapshot:{thread:{name:'Original'}}, threadTitle:{textContent:'Original'},
    closeMenu(){}, mutateForSession:mutate, setNotice(){}, refresh:async()=>{}});
  vm.runInContext(block, context);
  return {node, context, open:()=>node('compact-session').handlers.click(),
    submit:()=>node('compact-form').handlers.submit({preventDefault(){}})};
}
test('compaction requires confirmation, captures target and prevents duplicate requests', async()=>{
  let resolve; const calls=[];
  const ui=setup((...args)=>{calls.push(args);return new Promise(r=>resolve=r);});
  ui.open(); assert.equal(calls.length,0);
  ui.context.selectedSessionId='second';
  const pending=ui.submit(); await ui.submit();
  assert.equal(calls.length,1); assert.deepEqual(calls[0],['/api/session/compact','first']);
  assert.equal(ui.node('compact-save').disabled,true);
  resolve({started:true}); await pending;
  assert.equal(ui.node('compact-dialog').open,false);
});
test('compaction failure stays visible for review', async()=>{
  const ui=setup(async()=>{throw Error('任务尚未结束');});
  ui.open(); await ui.submit();
  assert.equal(ui.node('compact-dialog').open,true);
  assert.equal(ui.node('compact-status').textContent,'任务尚未结束');
  assert.equal(ui.node('compact-save').disabled,false);
});
