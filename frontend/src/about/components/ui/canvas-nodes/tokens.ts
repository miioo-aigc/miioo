/**
 * miioo 画布设计 token。
 *
 * 数值直接抄自 miioo 项目（/Users/suzylee/Desktop/miioo-v2.0/frontend）：
 *   - src/index.css 的 @theme 定义
 *   - src/components/canvas/canvas-nodes.css
 *
 * 落地页是 Tailwind 3 且为浅色主题，而画布卡片要保持 miioo 原深色，
 * 所以这里把 token 固化成 TS 常量，由组件以内联 style 使用，
 * 避免污染落地页的全局主题。
 */

export const T = {
  // ── 表面 ──
  surfaceCard: "#161616", // 卡片主体 --color-surface-content-area
  surfaceInput: "#131313", // 输入面板内衬 --color-surface-card
  surfaceToolbar: "#090909", // 工具栏 --color-surface-toolbar
  canvasBg: "#121212", // 画布底色（端口描边也用它）

  // ── 描边 ──
  strokeNormal: "rgba(255,255,255,0.08)", // --color-stroke-normal
  strokeHover: "rgba(255,255,255,0.20)", // --color-stroke-accent
  strokeActive: "rgba(255,255,255,0.40)", // 激活 outline --color-white-40

  // ── 文字 ──
  textPrimary: "#FFFFFF",
  textSecondary: "rgba(255,255,255,0.60)", // 标题行
  textHint: "rgba(255,255,255,0.40)", // 占位/进度文案
  textBody: "rgba(255,255,255,0.80)", // 正文 --color-white-80
  textComposer: "rgba(255,255,255,0.80)", // 输入框文字 #FFFFFFCC

  // ── 品牌 ──
  brand: "#2DC3E1", // --color-brand-main / --color-text-accent
  brandGlow: "rgba(45,195,225,0.20)",

  // ── 圆角 ──
  radiusCard: 16,
  radiusMedia: 15, // 16 - 1px 边框
  radiusPanel: 20,

  // ── 字号 ──
  fontTitle: 12, // 标题行 12/16
  lineTitle: 16,
  fontBody: 14, // 正文 14/21
  lineBody: 21,
  fontHint: 12,
  lineHint: 16,

  // ── 端口 ──
  portDot: "#7A7A7A",
  portRing: "#121212",
} as const;

/** 节点卡基础尺寸（miioo 原值）。 */
export const SIZE = {
  cardW: 240,
  cardH: 240,
  headerH: 24, // 标题行占位高度
  panelW: 700, // 输入面板宽度（居中溢出卡片）
} as const;

/** 节点类型。 */
export type NodeKind = "text" | "image" | "audio" | "video";

/** 标题行默认名称（miioo canvasNodeUtils.js 的 NODE_LABELS）。 */
export const NODE_LABEL: Record<NodeKind, string> = {
  text: "文本",
  image: "图片",
  audio: "音频",
  video: "视频",
};
