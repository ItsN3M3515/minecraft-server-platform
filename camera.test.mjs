import test from 'node:test';
import assert from 'node:assert/strict';
import './production.js';
import './camera.js';
test('drag wraps in both directions and resumes after the hold',()=>{
  let now=0, x;
  const c=makeCamera(cameraSettings,v=>x=v,()=>now);
  c.moveCamera(-40); assert.equal(x,cameraSettings.width-20);
  c.moveCamera(60); assert.equal(x,10);
  now=cameraSettings.pause-1; c.frame(.05); assert.equal(x,10);
  now++; c.frame(.05); assert.ok(x>10);
});
test('vertical wheel and pinch stay with the browser',()=>{
  let x=0;
  const handlers={};
  makeCamera(cameraSettings,v=>x=v).bind({addEventListener:(name,f)=>handlers[name]=f});
  handlers.wheel({deltaX:2,deltaY:80});
  handlers.wheel({ctrlKey:true,deltaX:80,deltaY:0});
  assert.equal(x,0);
  handlers.wheel({shiftKey:true,deltaX:0,deltaY:80,preventDefault(){}});
  assert.equal(x,40);
});
