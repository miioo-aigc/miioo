import type { CSSProperties, ReactNode } from "react";
import { T } from "./tokens";

/**
 * CanvasCard — 落地页展示位的「纯媒体卡」外壳。
 *
 * 与 NodeCard（画布节点卡）是两套东西：设计稿里的展示位卡片没有标题行、没有端口
 * 圆点，整张卡就是一块媒体或一个播放器。外壳只有四层（数值逐项对齐 Paper 2WX2-0
 * 里各卡片的计算样式）：
 *   1px 白 8% 边框 + 1px 黑 50% 外描边 + 圆角 16 + overflow clip + #161616 底。
 * 外描边在 #090909 的滚动带上几乎看不见，但在卡片压住更亮的内容（例如
 * 「多参考图生图」里压在流光上的参考图框）时，它就是那圈让卡片立住的分界线。
 *
 * 卡片内部一律「满铺」：子元素用 position: absolute; inset: 0 或 width/height 100%，
 * 这样 1px 边框自然把媒体切成 238×238 这类设计稿上的内衬尺寸。
 */

type CanvasCardProps = {
  width: number;
  height: number;
  /** 边框色。默认 stroke-normal；扩图 / 消除笔这类「已完成」的结果卡用 stroke-accent。 */
  borderColor?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

export function CanvasCard({
  width,
  height,
  borderColor = T.strokeNormal,
  style,
  children,
}: CanvasCardProps) {
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        width,
        height,
        borderRadius: T.radiusCard,
        border: `1px solid ${borderColor}`,
        outline: "1px solid rgba(0, 0, 0, 0.5)",
        background: T.surfaceCard,
        /**
         * 背景裁到 padding-box。边框是半透明白，默认的 border-box 会让底图一直铺到
         * 边框底下再从里面透出来 —— 卡片上下缘于是多出一条底图颜色的细线（扩图卡
         * 顶边那条暖灰线就是海报顶部的宫殿色）。盖在上面的视频只到 padding-box，
         * 盖不住这 1px，所以只能从背景这边裁掉。
         */
        backgroundClip: "padding-box",
        overflow: "clip",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** 播放三角（设计稿里 12 处播放图标共用的同一份 14×14 path）。 */
const PLAY_PATH =
  "M5.236 1.477C4.07 0.757 2.567 1.596 2.567 2.966V11.032C2.567 12.403 4.07 13.241 5.236 12.521L11.766 8.488C12.873 7.804 12.873 6.194 11.766 5.51L5.236 1.477Z";

function PlayIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill={T.textPrimary} aria-hidden="true">
      <path d={PLAY_PATH} />
    </svg>
  );
}

/**
 * 暂停态图标（两根竖杆）—— 音频卡「播放中」显示的就是它。
 *
 * 竖杆合起来的外框与播放三角逐项对齐（14×14 视图里 x 2.567~12.873、y 0.757~13.241），
 * 所以播放 / 暂停两个状态切换时图标不会跳一下。三角本身偏右（中心 7.72 而非 7），
 * 这里也照它的中心摆，保持同一处光学位置。
 */
function PauseIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill={T.textPrimary} aria-hidden="true">
      <rect x="2.567" y="0.757" width="3.4" height="12.484" rx="1.2" />
      <rect x="9.473" y="0.757" width="3.4" height="12.484" rx="1.2" />
    </svg>
  );
}

/**
 * 音频卡的 32px 圆形播放按钮（白 10% 底）。
 *
 * 暂停态是设计稿里的白色三角，播放态是两根竖杆（见 PauseIcon）。圆底两态共用，
 * 只有里面的图形换。展示位上的音频卡恒为播放中，所以调用处一律传 playing。
 */
export function PlayCircle({ playing = false }: { playing?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 32,
        height: 32,
        flexShrink: 0,
        borderRadius: "50%",
        background: "rgba(255, 255, 255, 0.10)",
      }}
    >
      {playing ? <PauseIcon /> : <PlayIcon />}
    </span>
  );
}
