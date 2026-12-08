const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname,'../../lan_codex_share/web/app.js'),'utf8');
const block = source.slice(source.indexOf('const resetDialog ='),source.indexOf('const compactDialog ='));
function setup(mutate) {
  const nodes = {};
  const node = id => nodes[id] ||= {textContent:'',disabled:false,handlers:{},
    addEventListener(type,fn){this.handlers[type]=fn;},showModal(){this.open=true;},
    close(){this.open=false;},focus(){}};
  const context = vm.createContext({document:{getElementById:node},selectedSessionId:'original',
    latestSnapshot:{thread:{name:'Released'}},threadTitle:{textContent:'Released'},
    closeMenu(){},mutateForSession:mutate,setNotice(){},refresh:async()=>{}});
  vm.runInContext(block,context);
  return {node,context,open:()=>node('reset-session').handlers.click(),
    submit:()=>node('reset-form').handlers.submit({preventDefault(){}})};
}
test('reset confirms original session and prevents duplicate submissions',async()=>{
  let finish;const calls=[];
  const ui=setup((...args)=>{calls.push(args);return new Promise(r=>finish=r);});
  ui.open();assert.equal(calls.length,0);ui.context.selectedSessionId='other';
  const pending=ui.submit();await ui.submit();
  assert.equal(calls.length,1);assert.equal(calls[0][0],'/api/session/reset');
  assert.equal(calls[0][1],'original');assert.equal(calls[0][2].confirmed,true);
  finish({reset:true});await pending;assert.equal(ui.node('reset-dialog').open,false);
});
test('reset failure keeps its message available for retry',async()=>{
  const ui=setup(async()=>{throw Error('native history unavailable');});
  ui.open();await ui.submit();assert.equal(ui.node('reset-dialog').open,true);
  assert.equal(ui.node('reset-save').disabled,false);
  assert.equal(ui.node('reset-status').textContent,'native history unavailable');
});
