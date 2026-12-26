import test from 'node:test';
import assert from 'node:assert/strict';
import {stepAt,progressAt,installSceneScroll} from '../app/components/sceneScroll.ts';

test('scene travel clamps and replays in both directions',()=>{
  assert.deepEqual([0,500,900,1400,900,500,1300].map(y=>progressAt(y,500,800)),[0,0,.5,1,.5,0,1]);
});

test('native scroll, manual controls, layout changes and cleanup stay in sync',()=>{
  const listeners=new Map(),indexes=[],frames=[];
  const old=new Map(['window','document','ResizeObserver','requestAnimationFrame','cancelAnimationFrame'].map(k=>[k,globalThis[k]]));
  let top=400,select;
  const section={dataset:{},style:{setProperty(){},removeProperty(){}},getBoundingClientRect:()=>({top:top-window.scrollY})};
  const element={parentElement:section,dataset:{},offsetHeight:800};
  try {
    globalThis.window={scrollY:0,addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:k=>listeners.delete(k),scrollTo:({top})=>window.scrollY=top};
    globalThis.document={body:{}};
    globalThis.ResizeObserver=class{observe(){} disconnect(){}};
    globalThis.requestAnimationFrame=cb=>frames.push(cb);
    globalThis.cancelAnimationFrame=()=>{};
    const cleanup=installSceneScroll([{element,distance:700,count:8,setIndex:i=>indexes.push(i),bind:fn=>select=fn}]);
    for(const key of ['wheel','touchmove','keydown'])assert.equal(listeners.has(key),false);
    const tick=(y,key='scroll')=>{window.scrollY=y;listeners.get(key)();frames.shift()()};
    tick(1200);tick(0);tick(700);select(5);assert.equal(window.scrollY,900);
    tick(900);tick(1000);top=1000;tick(1000,'resize');
    assert.deepEqual(indexes,[7,0,3,5,6,0]);
    cleanup();assert.equal(listeners.size,0);assert.deepEqual(section.dataset,{});
  } finally {for(const [k,v] of old)if(v===undefined)delete globalThis[k];else globalThis[k]=v}
});

test('galaxy and constellation stay pinned for a full final step',()=>{
  for(const count of [4,5]){
    for(let i=0;i<count;i++){
      for(const offset of [0,360,719]){
        assert.equal(stepAt(progressAt(i*720+offset,0,count*720),count,true),i);
      }
    }
    assert.equal(stepAt(1,count,true),count-1);
  }
});
