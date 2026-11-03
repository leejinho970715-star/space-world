import test from 'node:test';
import assert from 'node:assert/strict';
import {crossesScene, sceneAnchor, installSceneScroll} from '../app/components/sceneScroll.ts';

test('does not activate when a section only enters the lower half of the screen', () => {
  assert.equal(crossesScene(1000, 80, 1400), false);
  assert.equal(crossesScene(1350, 80, 1400), true);
  assert.equal(crossesScene(1400, 1, 1400), true);
});
test('crossing is directional, including large input and reverse scrolling', () => {
  assert.equal(crossesScene(1000, 600, 1400), true);
  assert.equal(crossesScene(1500, -120, 1400), true);
  assert.equal(crossesScene(1500, 120, 1400), false);
  assert.equal(crossesScene(1300, -120, 1400), false);
});
test('anchor uses actual content geometry, not section padding', () => {
  assert.equal(sceneAnchor(1400, 900, 900), 1320);
  assert.equal(sceneAnchor(1400, 500, 900), 1200);
  assert.equal(sceneAnchor(0, 900, 900, true), 0);
});

test('controller accumulates wheel/touch input, completes all slides, and releases without navigating', async () => {
  const listeners=new Map();
  let top=0, selected=0, prevented=0;
  const scrolls=[];
  const saved=Object.fromEntries(['window','document','ResizeObserver','Element'].map(key=>[key,globalThis[key]]));
  globalThis.Element=class{};
  globalThis.window={scrollY:0,innerHeight:900,
    addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),
    scrollTo:({top:value})=>{top=value;globalThis.window.scrollY=value;scrolls.push(value)}};
  globalThis.document={body:{style:{overflow:''}}};
  globalThis.ResizeObserver=class{observe(){} disconnect(){}};
  const scene={element:{getBoundingClientRect:()=>({top:1000-top,height:900}),classList:{contains:()=>false}},
    distance:700,count:8,readIndex:()=>selected,setIndex:i=>selected=i,progress:0};
  const wheel=delta=>{
    let cancelled=false;
    listeners.get('wheel')({deltaY:delta,deltaX:0,deltaMode:0,cancelable:true,defaultPrevented:false,target:null,
      preventDefault(){this.defaultPrevented=true;cancelled=true;prevented++}});
    return cancelled;
  };
  try {
    const cleanup=installSceneScroll([scene]);
    assert.equal(wheel(120),false,'no capture before actual entry');
    globalThis.window.scrollY=900;top=900;
    assert.equal(wheel(120),true);
    assert.equal(top,920,'only consumes the crossing distance');
    for(let i=0;i<70;i++)assert.equal(wheel(10),true);
    assert.equal(selected,7,'eighth planet reached');
    assert.equal(wheel(80),false,'next input is native after completion');
    assert.deepEqual(scrolls,[920],'no synthetic navigation to the following section');
    selected=3;
    assert.equal(wheel(100),true);
    assert.equal(selected,4,'a manual button selection remains in sync with wheel');
    selected=6;scene.settleMs=30;
    assert.equal(wheel(100),true);
    assert.equal(selected,7);
    assert.equal(wheel(80),true,'hold until the final CSS transition has finished');
    await new Promise(resolve=>setTimeout(resolve,45));
    assert.equal(wheel(80),false,'continuous input must not restart the completion wait');
    selected=0;
    listeners.get('touchstart')({touches:[{clientX:10,clientY:500}]});
    let touchPrevented=false;
    listeners.get('touchmove')({touches:[{clientX:10,clientY:400}],target:null,cancelable:true,defaultPrevented:false,
      preventDefault(){touchPrevented=true;this.defaultPrevented=true}});
    assert.equal(touchPrevented,true,'vertical touch uses the same scene ownership');
    assert.equal(selected,1);
    touchPrevented=false;
    listeners.get('touchmove')({touches:[{clientX:210,clientY:399}],target:null,cancelable:true,defaultPrevented:false,
      preventDefault(){touchPrevented=true}});
    assert.equal(touchPrevented,false,'horizontal swipes remain available to menus and carousels');
    top=2500;globalThis.window.scrollY=top;
    assert.equal(wheel(80),false,'scrollbar/anchor navigation is never pulled back');
    assert.ok(prevented>0);
    cleanup();
    assert.equal(listeners.size,0,'listeners removed on unmount');
  } finally {
    for(const [key,value]of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value}
  }
});
