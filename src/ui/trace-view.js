import { getTraceGuide } from "../data/trace-guides.js";
import { evaluateTrace } from "../core/tracing.js";
import { getRoute } from "../data/routes.js";
import { getSceneAsset, getTrainVisual } from "../data/visual-assets.js";
import { escapeHtml, topbar } from "./components.js";
import { dailyGameProgress } from "./daily.js";

export function traceView({ session, profile, question, feedback, attempt = 0, dailyJourney = null }) {
  const scene = getSceneAsset(getRoute(session.routeId).theme);
  const train = getTrainVisual(profile.selectedTrain);
  return `${topbar({ back: true, progress: { current: session.currentIndex, total: session.questions.length }, online: navigator.onLine })}
  <main class="game-screen trace-screen" style="--scene:url('${scene.src}')"><section class="game-stage mini"><div class="game-scene"></div><div class="game-rail"></div><img class="game-train" src="${train.src}" alt=""></section>${dailyGameProgress(dailyJourney, session.currentIndex + (feedback?.type === "correct" ? 1 : 0))}
    <section class="question-card trace-card ${feedback?`feedback-${feedback.type}`:""}"><div class="mode-label"><span>✏️</span><b>せんろ なぞり</b></div><h1>${escapeHtml(question.prompt)}</h1><button class="listen-button idle-target" data-action="replay-audio"><span>▶</span><b>もういちど きく</b></button>
      <div class="trace-wrap"><canvas id="traceCanvas" aria-label="${escapeHtml(question.glyph)}をなぞるところ"></canvas><span class="trace-loco" aria-hidden="true">🚅</span><div class="trace-misses"></div></div>
      <div class="trace-actions"><button class="secondary-button" data-action="clear-trace">↻ もういちど</button><button class="primary-button" data-action="check-trace">できた！ ⭐</button></div>
      <p class="gentle-message">${escapeHtml(feedback?.message ?? "あおい てんから、せんろの うえを なぞってね")}</p>${feedback?.type==="correct"?`<button class="skip-animation" data-action="skip-animation">えんしゅつを スキップ</button>`:""}${attempt >= 2&&feedback?.type!=="correct" ? `<button class="assist-button" data-action="assisted-trace">おてほんと いっしょに できた！</button>` : ""}
    </section></main>`;
}

export class TraceCanvasController {
  constructor(canvas, glyph) {
    this.canvas = canvas; this.glyph = glyph; this.guide = getTraceGuide(glyph); this.strokes = []; this.active = null;
    this.loco = canvas.parentElement.querySelector(".trace-loco"); this.misses = canvas.parentElement.querySelector(".trace-misses");
    this.resize = this.resize.bind(this); this.bind(); this.resize();
  }
  bind() {
    this.down = (event) => { event.preventDefault(); this.active = []; this.strokes.push(this.active); this.add(event); this.canvas.setPointerCapture(event.pointerId); };
    this.move = (event) => { if (this.active) { event.preventDefault(); this.add(event); this.draw(); } };
    this.up = () => { this.active = null; };
    this.canvas.addEventListener("pointerdown", this.down); this.canvas.addEventListener("pointermove", this.move); this.canvas.addEventListener("pointerup", this.up); this.canvas.addEventListener("pointercancel", this.up); addEventListener("resize", this.resize);
  }
  resize() { const rect = this.canvas.getBoundingClientRect(); const ratio = Math.min(devicePixelRatio || 1, 2); this.canvas.width = Math.max(1, rect.width * ratio); this.canvas.height = Math.max(1, rect.height * ratio); this.ctx = this.canvas.getContext("2d"); this.ctx.setTransform(ratio,0,0,ratio,0,0); this.width = rect.width; this.height = rect.height; this.draw(); }
  add(event) { const rect = this.canvas.getBoundingClientRect(); const point = { x: event.clientX - rect.left, y: event.clientY - rect.top, t: Date.now() }; this.active.push(point); this.loco.style.transform = `translate(${point.x - 24}px,${point.y - 24}px)`; }
  draw() { const c = this.ctx, w = this.width, h = this.height; c.clearRect(0,0,w,h); c.fillStyle="#f7fcff"; c.fillRect(0,0,w,h); c.lineCap="round"; c.lineJoin="round"; c.strokeStyle="#bedce5"; c.lineWidth=Math.max(20,w*.085); c.setLineDash([5,8]); for (const stroke of this.guide.strokes) this.path(stroke.map((p)=>({x:p.x*w,y:p.y*h}))); c.setLineDash([]); c.fillStyle="#2586ad"; c.beginPath(); c.arc(this.guide.start.x*w,this.guide.start.y*h,9,0,Math.PI*2); c.fill(); c.strokeStyle="#ffb72c"; c.lineWidth=Math.max(18,w*.065); c.shadowColor="rgba(235,139,20,.24)"; c.shadowBlur=8; for (const stroke of this.strokes) this.path(stroke); c.shadowBlur=0; }
  path(points) { if (!points.length) return; this.ctx.beginPath(); this.ctx.moveTo(points[0].x,points[0].y); points.slice(1).forEach((p)=>this.ctx.lineTo(p.x,p.y)); this.ctx.stroke(); }
  clear() { this.strokes=[]; this.active=null; this.misses.innerHTML=""; this.draw(); }
  evaluate(thresholds) { const result=evaluateTrace({ glyph:this.glyph, strokes:this.strokes, bounds:{width:this.width,height:this.height}, thresholds }); this.showMisses(result.missedRegions); return result; }
  showMisses(regions) { this.misses.innerHTML=regions.map((item)=>`<i style="left:${item.x*100}%;top:${item.y*100}%"></i>`).join(""); }
  destroy() { removeEventListener("resize",this.resize); }
}
