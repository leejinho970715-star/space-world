import type gsap from "gsap";

export type ScrollScene = {
  element: HTMLElement;
  distance: number;
  timeline?: gsap.core.Timeline;
  setIndex?: (index: number) => void;
  bind?: (select:(index:number)=>void)=>void;
  count?: number;
  fullSteps?: boolean;
};

export function progressAt(y:number, start:number, distance:number) {
  return Math.max(0, Math.min(1, (y-start)/Math.max(1,distance)));
}

// Give the first and last entries the same reading distance as the middle ones.
export function stepAt(progress:number, count:number, fullSteps=false) {
  return fullSteps ? Math.min(count-1, Math.floor(progress*count))
    : Math.round(1e-6+progress*(count-1));
}

// CSS holds each stage in place. No wheel, touch or keyboard events are cancelled.
export function installSceneScroll(scenes: ScrollScene[]) {
  const stages = scenes.map(scene => {
    const section = scene.element.parentElement!;
    section.dataset.scrollScene = "";
    scene.element.dataset.scrollStage = "";
    section.style.setProperty("--travel", scene.distance+"px");
    return {scene,section,start:0,last:-1,index:0};
  });
  let frame=0, dirty=true;
  function render() {
    frame=0;
    if (dirty) {
      dirty=false;
      const heights=stages.map(({scene})=>scene.element.offsetHeight);
      stages.forEach(({section},i)=>section.style.setProperty("--stage-height", heights[i]+"px"));
      stages.forEach(stage=>{stage.start=stage.section.getBoundingClientRect().top+window.scrollY});
    }
    for(const stage of stages) {
      const {scene,start}=stage;
      const progress=progressAt(window.scrollY,start,scene.distance);
      if(progress===stage.last) continue;
      stage.last=progress;
      scene.timeline?.progress(progress);
      const index=stepAt(progress,scene.count??1,scene.fullSteps);
      if(index!==stage.index) {
        stage.index=index;
        scene.setIndex?.(index);
      }
    }
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(render)}
  function measure(){dirty=true;schedule()}
  const observer=new ResizeObserver(measure);
  observer.observe(document.body);
  stages.forEach(({scene})=>observer.observe(scene.element));
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",measure);
  window.addEventListener("pageshow",measure);
  render();
  for (const stage of stages) {
    const {scene}=stage;
    scene.bind?.(index=>{
      if (!scene.count || stage.index===index) return;
      stage.index=index;
      scene.setIndex?.(index);
      // Keep direct navigation in sync with the next wheel or touch gesture.
      const progress=scene.fullSteps ? (index+.5)/scene.count : index/(scene.count-1);
      window.scrollTo({top:stage.start+scene.distance*progress,behavior:"instant"});
    });
  }
  return ()=>{
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("scroll",schedule);
    window.removeEventListener("resize",measure);
    window.removeEventListener("pageshow",measure);
    stages.forEach(({section,scene})=>{
      delete section.dataset.scrollScene;
      delete scene.element.dataset.scrollStage;
      section.style.removeProperty("--travel");
      section.style.removeProperty("--stage-height");
    });
  };
}
