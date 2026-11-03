import gsap from "gsap";

export type ScrollScene = {
  element: HTMLElement;
  distance: number;
  timeline?: gsap.core.Timeline;
  readIndex?: () => number;
  setIndex?: (index: number) => void;
  count?: number;
  timed?: boolean;
  settleMs?: number;
  progress: number;
};

/** Capture only the input which actually crosses a scene's resting position. */
export function crossesScene(position: number, delta: number, anchor: number) {
  return Math.abs(position - anchor) <= 2 ||
    (delta > 0 ? position < anchor && position + delta >= anchor : position > anchor && position + delta <= anchor);
}

export function sceneAnchor(top: number, height: number, viewport: number, hero = false) {
  if (hero) return Math.max(0, top);
  // Tall scenes remain readable from their top; smaller scenes are centred below the header.
  return Math.max(0, top - Math.max(80, (viewport - Math.min(height, viewport - 160)) / 2));
}

/** One owner for wheel/touch input. No snapping, timers, synthetic next-section navigation or sticky layout. */
export function installSceneScroll(scenes: ScrollScene[]) {
  let owner: ScrollScene | null = null;
  let tween: gsap.core.Tween | null = null;
  let touchX = 0, touchY = 0;
  let busyScene: ScrollScene | null = null;
  let readyAt = 0;
  let lastIndex = -1;
  let nativeSample: {position:number;delta:number}|null = null;
  let wheelScale = 1;
  const bounds = new Map<ScrollScene, number>();
  const measure = () => {
    for (const scene of scenes) {
      const rect = scene.element.getBoundingClientRect();
      bounds.set(scene, sceneAnchor(rect.top + window.scrollY, rect.height, window.innerHeight, scene.element.classList.contains("hero-sticky")));
    }
    scenes.sort((a,b)=>(bounds.get(a)??0)-(bounds.get(b)??0));
  };
  const blockedTarget = (target: EventTarget | null, delta: number) => {
    if (document.body.style.overflow === "hidden") return true;
    if (!(target instanceof Element)) return false;
    if (target.closest(".topbar,.mio-guide,.mio-chat,.intro-experience,.manifesto-intro,input,textarea,select,[role=dialog]")) return true;
    // Nested menus, chat logs and rosters must retain their own native scrolling.
    for (let node = target; node !== document.documentElement; node = node.parentElement!) {
      if (!node) break;
      const style = getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 2 &&
        (delta > 0 ? node.scrollTop + node.clientHeight < node.scrollHeight - 1 : node.scrollTop > 0)) return true;
    }
    return false;
  };
  const release = () => { owner = null; lastIndex = -1; readyAt = 0; };
  const input = (delta: number, event: Event) => {
    if (event.defaultPrevented || !event.cancelable || !delta || blockedTarget(event.target, delta)) return;
    const position = window.scrollY;
    // A scrollbar drag, anchor link or browser navigation must never pull the page back.
    if (owner && Math.abs(position - (bounds.get(owner) ?? position)) > 3) release();
    const candidates = owner ? [owner] : (delta > 0 ? scenes : [...scenes].reverse());
    for (const scene of candidates) {
      const anchor = bounds.get(scene) ?? 0;
      // OS wheel-speed settings can move farther than WheelEvent.deltaY reports.
      // Guard the approach, but consume only the actual input distance (never snap ahead).
      if (!owner && !crossesScene(position, delta * 4, anchor)) continue;
      const currentIndex = scene.readIndex?.();
      if (currentIndex !== undefined && (owner !== scene || currentIndex !== lastIndex)) {
        scene.progress = currentIndex / ((scene.count ?? 2) - 1);
        lastIndex = currentIndex;
      }
      if (delta > 0 && scene.progress >= 1) {
        if (busyScene === scene || performance.now() < readyAt) { event.preventDefault(); return; }
        if (owner === scene) release();
        continue;
      }
      if (delta < 0 && (scene.progress <= 0 || scene.timed)) { if (owner === scene) release(); continue; }
      event.preventDefault();
      if (owner !== scene) {
        if (!crossesScene(position, delta, anchor)) {
          window.scrollTo({top: position + delta, behavior: "instant"});
          return;
        }
        owner = scene;
        // Consume only the crossing portion, never animate/snap hundreds of pixels to a section.
        if (Math.abs(position - anchor) > 1) {
          window.scrollTo({top: anchor, behavior: "instant"});
          return;
        }
      }
      if (scene.timed) {
        if (busyScene !== scene) {
          busyScene = scene;
          scene.timeline?.eventCallback("onComplete", () => { scene.progress = 1; if(busyScene===scene)busyScene=null; });
          scene.timeline?.play();
        }
        return;
      }
      // Accumulate pixel distance rather than dropping input inside a 300–420ms throttle.
      scene.progress = gsap.utils.clamp(0, 1, scene.progress + gsap.utils.clamp(-120, 120, delta) / scene.distance);
      if (scene.progress > 1 - 1e-6) scene.progress = 1;
      if (scene.progress < 1e-6) scene.progress = 0;
      if (scene.timeline) {
        tween?.kill();
        busyScene = scene;
        tween = gsap.to(scene.timeline, {progress: scene.progress, duration: .35, ease: "power1.out", onComplete: () => { if(busyScene===scene)busyScene=null; }});
      }
      if (scene.setIndex) {
        const index = Math.round(scene.progress * ((scene.count ?? 2) - 1));
        if (index !== lastIndex) { scene.setIndex(index); lastIndex = index; readyAt = performance.now() + (scene.settleMs ?? 0); }
      }
      return;
    }
  };
  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    if (nativeSample) {
      const ratio = (window.scrollY - nativeSample.position) / nativeSample.delta;
      if (ratio > .25 && ratio < 4) wheelScale = ratio;
      nativeSample = null;
    }
    const position = window.scrollY, delta = event.deltaY * unit;
    input(delta * wheelScale, event);
    if (!event.defaultPrevented && delta) nativeSample = {position,delta};
  };
  const touchStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) return;
    touchX = event.touches[0].clientX; touchY = event.touches[0].clientY;
  };
  const touchMove = (event: TouchEvent) => {
    if (event.touches.length !== 1) return;
    const point = event.touches[0], delta = touchY - point.clientY, horizontal = touchX - point.clientX;
    touchY = point.clientY; touchX = point.clientX;
    if (Math.abs(horizontal) > Math.abs(delta)) return;
    input(delta, event);
  };
  const keydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      (event.target instanceof Element && event.target.closest("button,a,input,textarea,select,[contenteditable=true]"))) return;
    const delta = event.key === "ArrowDown" ? 80 : event.key === "ArrowUp" ? -80 :
      event.key === "PageDown" || (event.key === " " && !event.shiftKey) ? 120 :
      event.key === "PageUp" || (event.key === " " && event.shiftKey) ? -120 : 0;
    input(delta, event);
  };
  measure();
  // Re-measure only on layout changes, not transformed/animated bounding boxes every wheel frame.
  const observer = new ResizeObserver(measure);
  observer.observe(document.body);
  scenes.forEach(scene => { observer.observe(scene.element); if (scene.element.parentElement) observer.observe(scene.element.parentElement); });
  window.addEventListener("resize", measure);
  window.addEventListener("wheel", wheel, {passive: false});
  window.addEventListener("touchstart", touchStart, {passive: true});
  window.addEventListener("touchmove", touchMove, {passive: false});
  window.addEventListener("keydown", keydown);
  return () => {
    tween?.kill(); observer.disconnect();
    window.removeEventListener("resize", measure);
    window.removeEventListener("wheel", wheel);
    window.removeEventListener("touchstart", touchStart);
    window.removeEventListener("touchmove", touchMove);
    window.removeEventListener("keydown", keydown);
  };
}
