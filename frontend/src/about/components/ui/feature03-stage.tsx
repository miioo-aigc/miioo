import { BorderBeam } from "border-beam";
import type { CSSProperties, ReactNode } from "react";
import { AudioScript, AudioTime, AudioWaveform } from "./canvas-nodes/AudioPlayback";
import { CanvasCard, PlayCircle } from "./canvas-nodes/CanvasCard";
import { GenerationLoading } from "./canvas-nodes/GenerationLoading";
import { RefToImageShowcase } from "./canvas-nodes/RefToImage";
import { SendButton } from "./canvas-nodes/SendButton";
import { T } from "./canvas-nodes/tokens";
import { useTypewriter } from "./canvas-nodes/useTypewriter";
import { VisibilityGate } from "./canvas-nodes/VisibilityGate";

/* 展示位里的图片：全部是本地离线资产，从设计稿导出（见下方规则 3）。
   文件名即内容，与 SPOTS / CLUSTER_FRAMES 里的位置一一对应。 */
import expandPoster from "@about/assets/feature03/expand-poster.jpg";
import expandWebm from "@about/assets/feature03/expand.webm";
import imageBlur from "@about/assets/feature03/image-blur.webp";
import redrawPoster from "@about/assets/feature03/redraw-poster.jpg";
import redrawWebm from "@about/assets/feature03/redraw.webm";
import video916Poster from "@about/assets/feature03/video-916-poster.jpg";
import video916Webm from "@about/assets/feature03/video-916.webm";
import videoSubtitlePoster from "@about/assets/feature03/video-subtitle-poster.jpg";
import videoSubtitleWebm from "@about/assets/feature03/video-subtitle.webm";

/**
 * Feature03Stage — Feature03 滚动带上「散落」的展示位。
 *
 * 严格按 Paper 设计稿还原（2026-11-25，文件 miioo / 画框 2WX2-0）：这些展示位不是
 * 整齐的行列，而是散落在一块 4273×720 的深色画布上，每张卡自成一体地演示一件事
 * ——「9:16 竖版视频」「无台词音频」「图片由模糊变清晰」「文本持续下滚」「多参考图
 * 生图」「生成中」「扩图」「有台词音频」「视频去字幕」「消除笔」「自由组合输入」。
 *
 * 三条还原规则：
 *   1. 坐标一律照抄设计稿的绝对像素（见 SPOTS），不吸附栅格、不做等距对齐 ——
 *      高低错落本身就是设计。整块画布的竖直范围 37..672，画布高 720，上下都留白。
 *   2. 卡片没有标题行、没有端口圆点、也没有连线；唯一一组「连线」是第 5 张
 *      「多参考图生图」里自带的流光（设计稿里那 6 条贝塞尔曲线，动画见
 *      canvas-nodes/RefToImage.tsx）。
 *   3. 媒体是本地离线资产：设计稿里的图已从 Paper 文件导出到 src/assets/feature03/
 *      （WebP、2 倍显示尺寸、quality 80，12 张共 232KB），页面不再引用远端设计资源、
 *      也不用占位渐变。裁切参数与设计稿一致（cover / 50%）。01 号展示位另外用了同目录
 *      下的 video-916.webm（由 video-916.mp4 转出，VP9、原分辨率 496×864、4.1 秒、
 *      615KB），静音自动循环播放，海报图仍是那张 webp。09 号「视频去字幕」同理，用
 *      video-subtitle.webm（由 remove_subtitles.mp4 转出，VP9、590×356、4.0 秒、344KB）。
 *
 * 舞台自身不负责滚动：它整体被 scrolling-gallery.tsx 以两份首尾相接的方式平移，
 * 平移周期就是这里的 STAGE_REPEAT（见下）。
 */

/** 设计稿画布高度（各卡坐标的坐标系）。 */
const STAGE_H = 720;

/**
 * 首尾相接处的间距：一份末尾的「自由组合输入」卡（右缘 x=4222，全画布最右）到
 * 下一份开头的「9:16 竖版视频」卡（左缘 x=87）之间留多少。
 *
 * 按设计稿画布首尾相接，这一处本来是 4273-4222+87 = 138px（设计稿排在最后的是
 * 「消除笔」，它右缘 4133，所以画布右侧还留了 140px 余量）。这里收到 100px，
 * 让循环处读起来是一条连续的画布，而不是两段中间空一大块。
 */
const SEAM_GAP = 100;

/**
 * 满铺一层媒体（相对卡片内容盒，因此 1px 边框自然把它裁成设计稿的内衬尺寸）。
 * 图片按设计稿的 cover / 50% 摆放；源图已按 2 倍显示尺寸做好，cover 只是保险，
 * 正常情况下不会二次裁切。
 */
function MediaLayer({ src, style }: { src: string; style?: CSSProperties }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage: `url(${src})`,
        backgroundSize: "cover",
        backgroundPosition: "50%",
        ...style,
      }}
    />
  );
}

/* ── 01 / 09 视频展示位：满铺画面 ──────────────────────────────────────── */

function VideoShowcase({
  width,
  height,
  poster,
  src,
}: {
  width: number;
  height: number;
  poster: string;
  /** 给了就播本地视频（静音自动循环、不接受指针事件）；没给就只显示海报图。 */
  src?: string;
}) {
  return (
    <CanvasCard width={width} height={height}>
      {/* 海报图始终垫在视频底下：视频在解码出首帧之前是透明的，垫着它就不会黑一下，
          同时也是 webm 播不出来时的兜底画面。两者的裁切参数一致（cover / 50%）。 */}
      <MediaLayer src={poster} />
      {src ? (
        <video
          src={src}
          aria-hidden="true"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "50%",
            // 「无鼠标交互」：指针事件穿透给下面的画廊，拖拽不会被视频截住；
            // 顺带避开右键菜单、画中画按钮这些浏览器自带的交互入口。
            pointerEvents: "none",
          }}
        />
      ) : null}
    </CanvasCard>
  );
}

/* ── 03 图片「模糊 → 清晰」：原画质蒙版自动左右扫过 ────────────────────── */

/** 设计稿原值就是 1px（在稿子的照片上几乎看不出差别，先照原样还原）。 */
const BLUR_PX = 1;

function BlurRevealShowcase() {
  return (
    <CanvasCard width={426} height={240}>
      <MediaLayer src={imageBlur} />
      {/* 遮住左边的这块就是「原画质」：白 5% 蒙版 + 1px 模糊，它右缘那条 1px 白线
          就是对比的分界线（设计稿中间那个三角控制杆已经去掉，不做了）。
          宽度由 cn-compare-mask 的关键帧驱动：单程 1500ms、匀速、来回，
          负延迟让首帧正好停在设计稿的 50% 处，之后在 0% ↔ 100% 之间一直扫。 */}
      <div
        aria-hidden="true"
        className="cn-compare-mask"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: "50%",
          background: "rgba(255, 255, 255, 0.05)",
          borderRight: "1px solid #FFFFFF",
          backdropFilter: `blur(${BLUR_PX}px)`,
          WebkitBackdropFilter: `blur(${BLUR_PX}px)`,
        }}
      />
    </CanvasCard>
  );
}

/* ── 04 文本持续下滚：内容高于卡面，静态时先露出开头 ──────────────────── */

const SCRIPT_LINES = [
  "【画面】黄沙漫天的古道旁，一处连绵的灾民营地。破烂的草棚、干涸的泥地，无数瘦骨嶙峋的灾民倚在土墙边，眼神空洞、奄奄一息。",
  "一队官府粮车辚辚驶来，身披大秦甲胄的官兵按刀护卫。粮车路过营地时，两边的灾民甚至连乞讨的力气都没有，只是死死盯着车上的官府封条。",
  "【场景二】峡谷窄道",
  "【画面】突然，风沙骤卷。沈锋黑衣斗笠、手按汉剑，陆晚儿一身红衣、双刀收于背后，两人如两尊石雕，死死挡在粮车前方的峡谷窄道正中央。",
  "护粮押正铁山猛地勒马，长枪一横，杀气腾腾。",
];

/** 剧本正文的排版（04 号文本卡用；08 号音频卡的台词是同一套值，见 AudioPlayback）。 */
const bodyText: CSSProperties = {
  color: T.textBody,
  fontSize: T.fontBody,
  lineHeight: "150%",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
};

/**
 * 04 号位：剧本正文比卡面高，缓慢循环下滚（细节见 index.css 的 cn-script-roll）。
 * 正文排两份首尾相接，第二份对读屏隐藏；静止帧正好是设计稿那一帧（正文开头）。
 */
function TranscriptShowcase() {
  return (
    <CanvasCard width={240} height={240} style={{ padding: 16 }}>
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
        <div className="cn-script-track">
          <div style={bodyText}>{SCRIPT_LINES.join("\n")}</div>
          <div style={bodyText} aria-hidden="true">
            {SCRIPT_LINES.join("\n")}
          </div>
        </div>
      </div>
    </CanvasCard>
  );
}

/* ── 02 / 08 音频卡：播放按钮 + 时间 +（可选台词文本）+ 波形 ──────────────
   两张卡是同一组件的两个变体：02（240×100）无台词，08（240×240）有台词。
   设计稿给的静态帧就是「播放中」——时间走到 00:00:01、前 10 根柱子已变品牌色，
   这里把它做成真的在播：时间文字、已播柱子、台词染色按 14 秒一轮同步推进，
   波形一直在跳，台词一屏装不下时慢慢往下滚（见 AudioPlayback.tsx）。
   播放按钮按「播放中」的样式给：两根竖杆（暂停态才是三角，见 CanvasCard 的
   PauseIcon），但同样不接受交互 —— 带子里所有卡片都是「演示画面」，没有可点的东西。 */

/** 08 号卡的台词。设计稿这句是截断的（结尾带省略号），这里用全文。 */
const AUDIO_SCRIPT =
  "miioo AI 是一款免费开源的 AI 视频创作工具，支持剧本创作、角色与场景生成、AI 分镜、图片生成、视频生成和配音，适合个人创作者、自由职业者、广告与游戏团队。";

function AudioShowcase({ height, script }: { height: number; script?: string }) {
  return (
    <CanvasCard
      width={240}
      height={height}
      style={{
        padding: 16,
        // 100px 那张（02）只有两行内容：设计稿给的 8px 间距放进 100px 的卡里会
        // 溢出 6px，这里交给 space-between 自然分开（实际间距 2px），正好贴齐
        // 上下 16px 内边距。240px 那张（08）三行相加刚好等于内容盒高度，保留 8px。
        gap: script ? 8 : 0,
        justifyContent: "space-between",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          alignSelf: "stretch",
        }}
      >
        <PlayCircle playing />
        <AudioTime />
      </div>
      {script ? <AudioScript text={script} /> : null}
      <AudioWaveform />
    </CanvasCard>
  );
}

/* ── 05 生成中：着色器动态背景 + 品牌色文案 ───────────────────────────── */

function GeneratingShowcase() {
  return (
    <CanvasCard width={240} height={360}>
      <GenerationLoading
        messages={["正在创作，请稍等…"]}
        messageColor={T.brand}
      />
    </CanvasCard>
  );
}

/* ── 07 / 11 结果图：满铺画面，边框换成 stroke-accent ─────────────────── */

function ImageResultShowcase({
  width,
  height,
  image,
  video,
}: {
  width: number;
  height: number;
  image: string;
  /**
   * 给了就在底图上叠一段静音自动循环的视频（不接受指针事件）；没给就只有底图。
   *
   * 底图必须是这段视频自己的某一帧：画廊横移时 video 是独立合成层，和底下的
   * 背景层各自做亚像素取整，边缘会漏出 1px 底色 —— 底图换成别的画面，那 1px
   * 就成了一条随机的亮边（09 号位的白缝就是这么来的）。
   */
  video?: string;
}) {
  return (
    <CanvasCard
      width={width}
      height={height}
      /**
       * 纯结果图按设计稿用 stroke-accent（白 20%）；叠了视频就降到 stroke-normal
       * （白 8%，与 VideoShowcase 一致）。视频画面边缘是近黑的，白 20% 的那 1px
       * 在上面就是一条高对比亮线，画廊横移时的亚像素取整让它忽隐忽现，看起来
       * 就是「左右两侧闪白边」。
       */
      borderColor={video ? T.strokeNormal : T.strokeHover}
      style={{
        backgroundImage: `url(${image})`,
        backgroundSize: "cover",
        backgroundPosition: "50%",
      }}
    >
      {video ? (
        <video
          src={video}
          aria-hidden="true"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "50%",
            pointerEvents: "none",
          }}
        />
      ) : null}
    </CanvasCard>
  );
}

/* ── 05 号之外的另一张「输入卡」：+ 占位格 + 三枚参数药丸 + 发送按钮 ──── */

const pillStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  height: 32,
  flexShrink: 0,
  boxSizing: "border-box",
  paddingLeft: 12,
  paddingRight: 6,
  borderRadius: 8,
  background: "#1D1E1E",
  border: "1px solid rgba(255, 255, 255, 0.08)",
  outline: "1px solid rgba(0, 0, 0, 0.5)",
};

const pillLabel: CSSProperties = {
  color: "rgba(255, 255, 255, 0.8)",
  fontSize: 12,
  lineHeight: "16px",
  whiteSpace: "nowrap",
};

function ChevronGlyph() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      aria-hidden="true"
      style={{ overflow: "visible", flexShrink: 0 }}
    >
      <path
        d="M12 6.333L8 10.333L4 6.333H12Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth={1.333}
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ModelLogo() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 1024 1024"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M932.683 471.883c-145.047-96.858-297.803-111.315-297.803-111.315s7.71 221.184-10.12 288.166c-0.482 9.156-11.083 70.837-40.478 148.42a510.193 510.193 0 0 1-37.105 76.619c-38.551 69.873-84.329 119.989-84.329 119.989 112.76-45.779 193.235-87.221 291.539-165.286 115.652-91.076 215.883-239.496 178.296-356.593z"
        fill="#FFFFFF"
      />
      <path
        d="M340.45 430.441c148.902-94.931 290.575-74.21 293.948-70.355 0.482 0.482 0.964 0.482 0.964 0.482 0-13.493-6.264-57.344-12.529-100.232-11.083-57.344-21.203-117.579-21.685-125.771-160.467-131.072-335.872-73.728-421.647 24.094C121.675 224.678 82.161 318.645 83.125 369.724v406.227c0.482-12.047 1.446-19.275 1.928-19.275 16.866-185.525 255.398-326.234 255.398-326.234z"
        fill="#FFFFFF66"
      />
      <path
        d="M775.59 314.308c-39.514-40.96-82.402-83.366-115.17-118.061-31.322-32.768-55.898-57.344-59.272-61.681 0.482 8.192 10.601 68.427 21.685 125.771 6.264 42.888 12.047 87.221 12.529 100.232 0 0 152.757 14.456 297.803 111.315-0.482 0-78.547-75.656-157.576-157.576z m-227.93 559.465c-2.409 0.964-186.97 100.713-275.155-28.913-19.757-28.913-29.877-64.09-31.322-100.232-2.891-70.355 4.819-214.438 99.268-314.187 0 0-238.532 140.71-254.916 326.234a65.175 65.175 0 0 0-1.928 19.275c-0.964 30.84 4.337 92.521 40.478 146.01 49.152 73.728 181.67 130.59 308.887 80.474l31.322-9.156c-0.964 0.482 44.815-49.152 83.366-119.507z"
        fill="#FFFFFF99"
      />
    </svg>
  );
}

const GEAR_PATHS = [
  "M12.619 6.667V8V9.333",
  "M9.155 12.667L10.309 12L11.464 11.333",
  "M6.845 12.667L5.69 12L4.536 11.333",
  "M3.381 6.667V8V9.333",
  "M4.536 4.667L5.69 4L6.845 3.333",
  "M9.155 3.333L10.309 4L11.464 4.667",
  "M8 14.667C8.736 14.667 9.333 14.07 9.333 13.333C9.333 12.597 8.736 12 8 12C7.264 12 6.667 12.597 6.667 13.333C6.667 14.07 7.264 14.667 8 14.667Z",
  "M8 4C8.736 4 9.333 3.403 9.333 2.667C9.333 1.93 8.736 1.333 8 1.333C7.264 1.333 6.667 1.93 6.667 2.667C6.667 3.403 7.264 4 8 4Z",
  "M8 9.333C8.736 9.333 9.333 8.736 9.333 8C9.333 7.264 8.736 6.667 8 6.667C7.264 6.667 6.667 7.264 6.667 8C6.667 8.736 7.264 9.333 8 9.333Z",
  "M12.667 6.667C13.403 6.667 14 6.07 14 5.333C14 4.597 13.403 4 12.667 4C11.93 4 11.333 4.597 11.333 5.333C11.333 6.07 11.93 6.667 12.667 6.667Z",
  "M12.667 12C13.403 12 14 11.403 14 10.667C14 9.93 13.403 9.333 12.667 9.333C11.93 9.333 11.333 9.93 11.333 10.667C11.333 11.403 11.93 12 12.667 12Z",
  "M3.333 6.667C4.07 6.667 4.667 6.07 4.667 5.333C4.667 4.597 4.07 4 3.333 4C2.597 4 2 4.597 2 5.333C2 6.07 2.597 6.667 3.333 6.667Z",
  "M3.333 12C4.07 12 4.667 11.403 4.667 10.667C4.667 9.93 4.07 9.333 3.333 9.333C2.597 9.333 2 9.93 2 10.667C2 11.403 2.597 12 3.333 12Z",
];

function GearGlyph() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      aria-hidden="true"
      style={{ overflow: "visible", flexShrink: 0 }}
    >
      {GEAR_PATHS.map((d) => (
        <path
          key={d}
          d={d}
          fill="none"
          stroke="#FFFFFFCC"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function VolumeGlyph() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 81.92 81.92"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M42.062 65.847c0 1.297-1.634 1.946-2.589 1.028l-10.619-10.186a10.62 10.187 0 0 0-7.509-2.982H16.273a1.519 1.456 0 0 1-1.517-1.456V34.789a1.519 1.456 0 0 1 1.517-1.455h5.072a10.62 10.187 0 0 0 7.509-2.983l10.619-10.187c0.955-0.917 2.589-0.268 2.589 1.029v44.654zM16.273 28.968a6.068 5.821 0 0 0-6.068 5.821v17.462a6.068 5.821 0 0 0 6.068 5.82h5.072a6.068 5.821 0 0 1 4.292 1.707l10.617 10.186c3.823 3.667 10.358 1.069 10.36-4.117V21.192c0-5.185-6.537-7.781-10.36-4.114l-10.617 10.186A6.068 5.821 0 0 1 21.345 28.968H16.273z m37.165 8.731a2.275 2.182 0 0 1 2.278-2.183c2.164 0 3.511 1.625 4.181 2.912 0.739 1.417 1.129 3.22 1.129 5.092s-0.391 3.676-1.129 5.093c-0.67 1.285-2.018 2.908-4.181 2.911a2.275 2.182 0 0 1-0.232-4.355c0.068-0.068 0.188-0.213 0.342-0.51 0.359-0.691 0.648-1.797 0.648-3.139 0-1.342-0.288-2.446-0.648-3.14a2.168 2.08 0 0 0-0.342-0.51A2.275 2.182 0 0 1 53.438 37.699z m3.795-12.369a2.275 2.182 0 0 0 0 4.366c2.443 0 4.855 1.302 6.741 3.789C65.858 35.971 67.094 39.511 67.094 43.52s-1.235 7.55-3.12 10.034C62.087 56.042 59.676 57.344 57.233 57.344a2.275 2.182 0 0 0 0 4.365c4.259 0 7.915-2.281 10.422-5.587 2.508-3.307 3.991-7.77 3.99-12.602 0-4.831-1.483-9.294-3.99-12.602-2.506-3.304-6.163-5.588-10.422-5.589z"
        fill="#FFFFFFCC"
      />
    </svg>
  );
}

/** 11 号位输入框里打出来的那句介绍（打字机的完整文案）。 */
const INPUT_PROMPT =
  "miioo AI 是一款免费开源的 AI 视频创作工具，支持剧本创作、角色与场景生成、AI 分镜、图片生成、视频生成和配音，适合个人创作者、自由职业者、广告与游戏团队。";

/** 设计稿里那句占位符 —— 一个字都还没打的时候显示它。 */
const INPUT_PLACEHOLDER = "可自由组合图、文、音频、视频等元素，通过@ 绑定参考内容";

/**
 * InputShowcase —— 11 号位「自由组合输入」。
 *
 * 两处动效都复用 canvas-nodes 里已有的东西，没有新造轮子：
 *   - 描边流光：border-beam 包的 BorderBeam，参数照 miioo 的调校走，只把
 *     borderRadius 改成这张卡的 16。注意 BorderBeam 靠伪元素 + @property 自定义
 *     属性生成流光，容器样式要走 className（见 .cn-input-beam），内联 style 会盖掉
 *     那几层。
 *   - 打字：useTypewriter，光标沿用 index.css 里的 cn-caret 关键帧。
 *
 * 文字区高度在设计稿里是固定的 64px（四行 18px 行高），这里保持不变：打字过程中
 * 文本从一行长到四行，容器不跟着变高，底栏那排 pill 就不会被顶得上下跳。
 */
function InputShowcase() {
  const { typed, caret, empty } = useTypewriter(INPUT_PROMPT, {
    speedMs: 55,
    leadMs: 900,
    holdMs: 3_000,
  });

  return (
    <BorderBeam
      size="md"
      colorVariant="colorful"
      strength={1}
      brightness={1.8}
      glowSize={1.4}
      active
      theme="dark"
      borderRadius={16}
      className="cn-input-beam"
    >
      <CanvasCard
        width={600}
        height={182}
        style={{ background: "#131313", padding: "16px 16px 12px" }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            alignSelf: "stretch",
          }}
        >
          {/* 参考内容占位格（虚线「+」） */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 40,
              height: 40,
              flexShrink: 0,
              boxSizing: "border-box",
              borderRadius: 8,
              border: "1px dashed rgba(255, 255, 255, 0.12)",
              background: "#FFFFFF08",
            }}
          >
            <svg
              width={14}
              height={14}
              viewBox="0 0 14 14"
              aria-hidden="true"
              style={{ overflow: "visible", flexShrink: 0 }}
            >
              <path
                d="M7 2V12M2 7H12"
                fill="none"
                stroke="#FFFFFF40"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
            </svg>
          </div>
          {/* 文字区：空着时是占位符（白 40%），打起字来是正文（白 80%）。
              overflow hidden 是保险 —— 这句话四行正好塞满 64px，字体回退时
              万一多出半行，也只会被切掉，不会把下面那排 pill 顶下去。 */}
          <div
            style={{
              alignSelf: "stretch",
              flexShrink: 0,
              height: 64,
              overflow: "hidden",
              color: empty ? "rgba(255, 255, 255, 0.4)" : T.textComposer,
              fontSize: 14,
              lineHeight: "18px",
            }}
          >
            {empty ? INPUT_PLACEHOLDER : typed}
            {caret && (
              <span
                aria-hidden="true"
                style={{
                  display: "inline-block",
                  width: 1,
                  height: "1.1em",
                  marginLeft: 1,
                  background: T.brand,
                  verticalAlign: "text-bottom",
                  animation: "cn-caret 1s steps(2, start) infinite",
                }}
              />
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            alignSelf: "stretch",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
            {/* 模型 */}
            <div
              style={{
                ...pillStyle,
                width: 180,
                justifyContent: "space-between",
              }}
            >
              <ModelLogo />
              <div
                style={{
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 1,
                  overflow: "hidden",
                  flex: 1,
                  color: "#FFFFFF",
                  fontSize: 14,
                  lineHeight: "18px",
                }}
              >
                Seedance 2.0
              </div>
              <ChevronGlyph />
            </div>
            {/* 参考模式 */}
            <div style={{ ...pillStyle, justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
                <GearGlyph />
                <div style={pillLabel}>全能参考</div>
              </div>
              <ChevronGlyph />
            </div>
            {/* 视频参数 */}
            <div style={pillStyle}>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <div
                  aria-hidden="true"
                  style={{
                    width: 16,
                    height: 9,
                    flexShrink: 0,
                    borderRadius: 2,
                    boxShadow: "#FFFFFF99 0 0 0 1px inset",
                  }}
                />
                <div style={pillLabel}>16:9</div>
              </div>
              <div style={pillLabel}>1080P</div>
              <div style={pillLabel}>4s</div>
              <VolumeGlyph />
              <ChevronGlyph />
            </div>
          </div>
          <SendButton size={40} />
        </div>
      </CanvasCard>
    </BorderBeam>
  );
}

/* ── 11 个展示位在画布上的绝对坐标（照抄设计稿） ──────────────────────── */

type Spot = {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  render: () => ReactNode;
};

const SPOTS: Spot[] = [
  // 01 —— 9:16 竖版视频（演示「要持续播放」）
  { key: "video-9x16", x: 87, y: 151, w: 240, h: 426, render: () => <VideoShowcase width={240} height={426} poster={video916Poster} src={video916Webm} /> },
  // 02 —— 无台词音频（演示「持续播放」）
  { key: "audio-plain", x: 442, y: 195, w: 240, h: 100, render: () => <AudioShowcase height={100} /> },
  // 03 —— 图片由模糊变清晰
  { key: "image-blur", x: 512, y: 416, w: 426, h: 240, render: () => <BlurRevealShowcase /> },
  // 04 —— 文本持续下滚
  { key: "text-scroll", x: 818, y: 55, w: 240, h: 240, render: () => <TranscriptShowcase /> },
  // 05 —— 多参考图生图（散落的图簇 + 流光）
  { key: "ref-to-image", x: 1243, y: 55, w: 687, h: 617, render: () => <RefToImageShowcase /> },
  // 06 —— 生成中
  { key: "generating", x: 2044, y: 157, w: 240, h: 360, render: () => <GeneratingShowcase /> },
  // 07 —— 扩图
  { key: "image-expand", x: 2423, y: 37, w: 300, h: 300, render: () => <ImageResultShowcase width={300} height={300} image={redrawPoster} video={redrawWebm} /> },
  // 08 —— 有台词的音频
  { key: "audio-script", x: 2453, y: 423, w: 240, h: 240, render: () => <AudioShowcase height={240} script={AUDIO_SCRIPT} /> },
  // 09 —— 视频去字幕
  { key: "video-subtitle", x: 2914, y: 191, w: 590, h: 356, render: () => <VideoShowcase width={590} height={356} poster={videoSubtitlePoster} src={videoSubtitleWebm} /> },
  // 10 —— 自由组合输入
  { key: "input", x: 3622, y: 478, w: 600, h: 182, render: () => <InputShowcase /> },
  // 11 —— 消除笔
  { key: "image-eraser", x: 3727, y: 103, w: 406, h: 237, render: () => <ImageResultShowcase width={406} height={237} image={expandPoster} video={expandWebm} /> },
];

/**
 * 循环周期宽度 = 内容跨度（最左卡左缘 87 到最右卡右缘 4222）+ 接缝。
 * 舞台盒子因此比内容略宽（左 87 / 右 13），卡片既不溢出盒子，两份也不会重叠。
 */
const STAGE_REPEAT =
  Math.max(...SPOTS.map((s) => s.x + s.w)) - Math.min(...SPOTS.map((s) => s.x)) + SEAM_GAP;

export function Feature03Stage() {
  return (
    <div
      style={{
        position: "relative",
        width: STAGE_REPEAT,
        height: STAGE_H,
        flexShrink: 0,
      }}
    >
      {SPOTS.map((s) => (
        <div
          key={s.key}
          style={{ position: "absolute", left: s.x, top: s.y }}
        >
          {/* 只给可视区附近的展示位挂载真实内容：05 那张生成卡里有 2 个 WebGL 上下文，
              两只副本同时挂载会白占名额（见 VisibilityGate 的注释）。 */}
          <VisibilityGate width={s.w} height={s.h}>
            {s.render()}
          </VisibilityGate>
        </div>
      ))}
    </div>
  );
}
