/**
 * shader-context-reaper — 把离开文档的 canvas 的 WebGL 上下文立刻还给浏览器。
 *
 * 为什么需要：浏览器对同一页面同时存在的 WebGL 上下文有硬上限（Chromium 是 16 个），
 * 超过后会把**最早创建的那个**强制丢弃并触发 webglcontextlost。Paper Shaders 的
 * dispose() 只删除 GL 对象和 canvas 元素，不释放上下文 —— 上下文要等 canvas 被 GC 才
 * 归还，而 GC 是惰性的。
 *
 * Feature03 的画廊正好踩在这上面：横向拖动时列不断挂载/卸载，每张节点卡最多带 3 个
 * 着色器（DotOrbit + MeshGradient + PulsingBorder），被丢掉的往往是创建最早、一直挂在
 * 页面上的点阵背景。而点阵偏偏是最不禁丢的一个：DotGrid 的片元着色器没有时间输入，
 * 库的 speed 因此默认为 0（见 ShaderMount：speed 为 0 时挂载后只画一帧就停掉 rAF），
 * 库又完全不监听 webglcontextlost，所以上下文一旦被没收，点阵就再也画不回来。
 * 实测（1600px 视口）单次拖动会创建 60+ 个上下文、触发近 20 次丢失。
 *
 * 做法：拦截 HTMLCanvasElement.prototype.getContext，登记每个拿到 WebGL 上下文的
 * canvas；每当有新上下文要创建时，先把**已经不在文档里**的那些归还。这样上下文总数
 * 始终贴着「页面上真正挂着的 canvas 数」走，拖动带来的抖动不再累积。
 *
 * 为什么不是在卸载时按 DOM 子树去找：库的 dispose() 是先把 canvas 从容器上摘下来，
 * 等 MutationObserver 拿到记录时它已经不在 [data-paper-shader] 里了，匹配不到；
 * 而且拖动时帧内会连续卸载多列，逐次回调的时机也不好控。
 *
 * 顺序上也安全：只在「已经有上下文」的 canvas 上调 getContext 拿回同一个上下文对象，
 * 不会凭空创建；React 只是挪动节点（移出后立刻插回）的情况，在这之后才发生的新建
 * 上下文里看到的 canvas 已经回到文档中，因此不会被误杀。
 */

/** 同时存在的 WebGL 上下文预算。Chromium 的硬上限是 16，留出余量。 */
const CONTEXT_BUDGET = 10;

const liveContexts = new Map<HTMLCanvasElement, WebGLRenderingContext | WebGL2RenderingContext>();

function releaseContext(canvas: HTMLCanvasElement) {
  const gl = liveContexts.get(canvas);
  if (!gl) return;
  liveContexts.delete(canvas);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
}

/** 归还所有已经离开文档的上下文；只在逼近预算时才真扫，避免每次新建都遍历。 */
function sweepDisconnectedContexts() {
  if (liveContexts.size < CONTEXT_BUDGET) return;
  for (const canvas of [...liveContexts.keys()]) {
    if (!canvas.isConnected) releaseContext(canvas);
  }
}

type PatchedGetContext = (
  this: HTMLCanvasElement,
  contextId: string,
  options?: unknown,
) => RenderingContext | null;

export function installShaderContextReaper() {
  const originalGetContext = HTMLCanvasElement.prototype.getContext as unknown as PatchedGetContext;

  const patched: PatchedGetContext = function (contextId, options) {
    if (contextId !== "webgl" && contextId !== "webgl2" && contextId !== "experimental-webgl") {
      return originalGetContext.call(this, contextId, options);
    }
    sweepDisconnectedContexts();
    const context = originalGetContext.call(this, contextId, options) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;
    if (context) liveContexts.set(this, context);
    return context;
  };

  HTMLCanvasElement.prototype.getContext = patched as unknown as typeof HTMLCanvasElement.prototype.getContext;
  return () => {
    HTMLCanvasElement.prototype.getContext = originalGetContext as unknown as typeof HTMLCanvasElement.prototype.getContext;
    liveContexts.clear();
  };
}
