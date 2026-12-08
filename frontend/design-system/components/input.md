# Input 输入框组件

## 创作型输入卡公共外观层

创作页与剧本页共用 `src/components/ui/ComposerSurface.jsx`，布局样式统一在 `ComposerSurface.css` 修改，边框动效参数在组件中统一维护。它不是下文普通表单的 `TextField`，沿用原有 20px 外圆角、19px 内圆角和 110px 编辑区域，不套用普通表单尺寸。

- 2026-09-23：公共外壳统一使用 `border-beam` 的 `md` 彩色动效，深色主题、强度 0.7，替代原有旋转渐变描边。禁用时关闭动效；聚焦时取消蓝色高亮描边，将全部动效层冻结在当前进度，失焦后继续播放。保留溢出菜单，不改变输入及发送逻辑。
- `beamActive`、`beamStrength`、`beamColorVariant` 提供动效开关、强度和配色入口；默认值修改一次即可覆盖创作和剧本输入卡。

- 公共范围：背景、边框、阴影、聚焦/悬停反馈、禁用透明度、内边距、编辑区域及工具栏布局；基础字体、字号、行距、正文色和占位色通过 `--composer-*` 变量统一维护。
- `children` 提供编辑区内容，`toolbar` 提供参数控件和发送按钮；公共层不实现输入、提交或权限逻辑，`disabled` 不自动禁用编辑器。
- 宽度由调用方传入，`stretch` 保留创作输入卡自适应高度，`dimmed` 支持配音高级模式不降低透明度的既有规则。
- 配音高级文字排版、素材引用标签、各类参数控件与发送按钮仍独立维护；修改这些业务专属外观不属于公共外壳改动。

> 参考 `design-system/tokens.md` 获取所有 token 的完整定义和色值。
> 图标使用自定义 SVG 组件。
> 字体：`AlibabaPuHuiTi 2_55 Regular` / `Alibaba PuHuiTi 2.0` / `system-ui` / `sans-serif`。

---

## 一、组件概述

输入框分为两种类型：

| 类型 | 说明 |
|---|---|
| **单行输入框 Input** | 高度固定，支持前缀图标、后缀图标、内嵌按钮、字数统计、下拉箭头等组合 |
| **多行输入框 Textarea** | 高度固定为 100px，用于较长内容输入 |

---

## 二、尺寸规范

| 尺寸 | 高度 | 左内边距 | 右内边距 | 圆角 | 字号 | 典型用途 |
|---|---|---|---|---|---|---|
| **正常 Default** | 36px（`h-9`） | `pl-[12px]`（12px） | `pr-[6px]`（6px） | 8px（`rounded-medium`） | `font-size-14` | 常规表单、搜索框 |
| **小 Small** | 24px（`h-6`） | `pl-[12px]`（12px） | `pr-[6px]`（6px） | 6px（`rounded-md`） | `font-size-12` | 紧凑场景，小尺寸内嵌无内置按钮 |

> 小尺寸输入框内部不包含按钮，如需按钮，将 Secondary 小尺寸按钮紧跟在输入框后面，二者之间间距 `gap-[8px]`（8px）。
> 正常尺寸内嵌按钮使用 Secondary 小尺寸按钮（`h-6`，宽度由 `px-[8px]`（8px）决定）。

---

## 三、状态说明

| 状态 | 背景 | 描边 | 阴影 | 文字色 |
|---|---|---|---|---|
| 默认 Normal | `bg-input-bg-normal` | `border-input-border-normal` | 无 | 占位符用 `text-input-text-hint` |
| 悬停 Hover | `bg-input-bg-hover` | `border-input-border-hover` | 无 | 占位符用 `text-input-text-hint` |
| 激活 Focus | `bg-input-bg-focus` | `border-input-border-focus` | 品牌青色发光，`mix-blend-mode: lighten` | 内容用 `text-input-text-content` |
| 禁用 Disabled | `bg-input-bg-disabled` | 无描边 | 无 | 内容用 `text-input-text-hint` |
| 错误 Wrong | `bg-input-bg-normal` | `border-input-border-wrong` | 无 | 内容用 `text-input-text-content`，错误提示用 `text-status-wrong` |

---

## 四、后缀组合说明

正常尺寸输入框支持以下后缀组合，小尺寸不支持内嵌后缀：

| 后缀类型 | 说明 |
|---|---|
| 内嵌按钮 | Secondary 小按钮，高度 `h-6`，宽度 `px-[8px]`，紧贴右侧内边距 |
| 下拉箭头图标 | 16x16 SVG，颜色跟随状态：激活/已输入用白色，禁用用 `text-input-text-hint` |
| 字数统计 | `text-input-text-hint`，格式为 `当前字数/最大字数` |
| 前缀图标 | 16x16 SVG，放在文字左侧，颜色用 `text-input-text-hint` |

---

## 五、代码示例

### 5.1 正常尺寸 — 带内嵌按钮，四种状态

```jsx
import { useState } from "react";

const FONT = "'AlibabaPuHuiTi 2_55 Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

function Input({ placeholder = "hint", value = "", disabled = false, state = "normal", suffix }) {
  // state: "normal" | "hover" | "focus" | "wrong"

  const borderClass = {
    normal:   "border-input-border-normal",
    hover:    "border-input-border-hover",
    focus:    "border-input-border-focus",
    wrong:    "border-input-border-wrong",
    disabled: "",
  }[disabled ? "disabled" : state];

  const shadowStyle = state === "focus" && !disabled
    ? { boxShadow: "0px 0px 10px var(--color-glow)", mixBlendMode: "lighten" }
    : {};

  return (
    <div
      className={`
        flex items-center gap-[8px] h-9 pl-[12px] pr-[6px] rounded-medium justify-between
        ${disabled ? "bg-input-bg-disabled" : "bg-input-bg-normal"}
        ${disabled ? "" : `border border-solid ${borderClass}`}
        [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0
        antialiased
      `}
      style={shadowStyle}
    >
      {/* 文字区域 */}
      <div
        className={`flex-1 text-font-size-14 ${
          value
            ? "text-input-text-content"
            : "text-input-text-hint"
        } ${disabled ? "text-input-text-hint" : ""}`}
        style={{ fontFamily: FONT, lineHeight: "1.125rem" }}
      >
        {value || placeholder}
      </div>

      {/* 后缀插槽 */}
      {suffix}
    </div>
  );
}

/* 内嵌按钮（Secondary 小尺寸） */
function InputSuffixButton({ label, disabled }) {
  return (
    <div
      className={`
        flex items-center h-6 shrink-0 rounded-md px-[8px] gap-[4px]
        ${disabled
          ? "bg-btn-primary-bg-normal [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0"
          : "bg-btn-primary-bg-normal border border-btn-primary-border [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0 [box-shadow:var(--color-shadow)_3px_3px_8px] hover:bg-btn-primary-bg-hover active:bg-btn-primary-bg-active cursor-pointer"
        }
      `}
    >
      <span
        className={`inline-block w-max shrink-0 text-font-size-12 ${
          disabled ? "text-input-text-hint" : "text-text-secondary"
        }`}
        style={{ fontFamily: FONT }}
      >
        {label}
      </span>
    </div>
  );
}

/* 使用示例 */
export default function InputDemo() {
  return (
    <div className="flex flex-col gap-[16px] p-[32px] bg-surface-content-area">
      {/* 默认态，带内嵌按钮 */}
      <Input
        placeholder="hint"
        state="normal"
        suffix={<InputSuffixButton label="搜索" />}
      />
      {/* 悬停态，带内嵌按钮 */}
      <Input
        placeholder="hint"
        state="hover"
        suffix={<InputSuffixButton label="搜索" />}
      />
      {/* 激活态，有内容，带内嵌按钮 */}
      <Input
        placeholder="hint"
        value="content"
        state="focus"
        suffix={<InputSuffixButton label="搜索" />}
      />
      {/* 禁用态，有内容，带内嵌按钮 */}
      <Input
        placeholder="hint"
        value="content"
        disabled
        suffix={<InputSuffixButton label="搜索" disabled />}
      />
    </div>
  );
}
```

---

### 5.2 正常尺寸 — 无后缀（纯文本输入）

```jsx
<Input placeholder="hint" state="normal" />
<Input placeholder="hint" state="hover" />
<Input placeholder="hint" value="content" state="focus" />
<Input placeholder="hint" value="content" disabled />
```

---

### 5.3 正常尺寸 — 带下拉箭头

```jsx
/* 下拉箭头 SVG，颜色跟随状态 */
function DropdownArrow({ disabled }) {
  const color = disabled ? "var(--color-input-text-hint)" : "#FFFFFF";
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none"
      xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <path
        d="M12 6.333L8 10.333L4 6.333H12Z"
        fill={color} stroke={color}
        strokeWidth="1.333" strokeLinejoin="round"
      />
    </svg>
  );
}

<Input placeholder="hint" state="normal" suffix={<DropdownArrow />} />
<Input placeholder="hint" state="hover" suffix={<DropdownArrow />} />
<Input placeholder="hint" value="content" state="focus" suffix={<DropdownArrow />} />
<Input placeholder="hint" value="content" disabled suffix={<DropdownArrow disabled />} />
```

---

### 5.4 正常尺寸 — 带字数统计

```jsx
function CharCount({ current, max, disabled }) {
  return (
    <span
      className="text-input-text-hint text-font-size-14 shrink-0"
      style={{ fontFamily: FONT }}
    >
      {current}/{max}
    </span>
  );
}

<Input placeholder="hint" state="normal" suffix={<CharCount current={0} max={30} />} />
<Input placeholder="hint" state="hover" suffix={<CharCount current={0} max={30} />} />
<Input placeholder="hint" value="content" state="focus" suffix={<CharCount current={7} max={30} />} />
<Input placeholder="hint" value="content" disabled suffix={<CharCount current={7} max={30} disabled />} />
```

---

### 5.5 错误状态 — 带错误提示文字

```jsx
function InputWithError({ placeholder, value, errorMsg }) {
  return (
    <div className="flex flex-col items-start gap-[4px]">
      <Input
        placeholder={placeholder}
        value={value}
        state="wrong"
        suffix={<InputSuffixButton label="搜索" />}
      />
      {errorMsg && (
        <div className="px-[12px] text-status-wrong text-font-size-14" style={{ fontFamily: FONT }}>
          {errorMsg}
        </div>
      )}
    </div>
  );
}

<InputWithError
  placeholder="hint"
  value="content"
  errorMsg="wrong information"
/>
```

---

### 5.6 小尺寸输入框 — 外接按钮

小尺寸输入框内部无按钮，如需按钮紧跟其后，间距 `gap-[8px]`（8px）。

```jsx
function InputSmall({ placeholder = "hint", value = "", disabled = false, state = "normal" }) {
  const borderClass = {
    normal:   "border-input-border-normal",
    hover:    "border-input-border-hover",
    focus:    "border-input-border-focus",
    wrong:    "border-input-border-wrong",
    disabled: "",
  }[disabled ? "disabled" : state];

  const shadowStyle = state === "focus" && !disabled
    ? { boxShadow: "0px 0px 10px var(--color-glow)", mixBlendMode: "lighten" }
    : {};

  return (
    <div
      className={`
        flex items-center gap-[8px] h-6 pl-[12px] pr-[6px] rounded-md justify-between
        ${disabled ? "bg-input-bg-disabled" : "bg-input-bg-normal"}
        ${disabled ? "" : `border border-solid ${borderClass}`}
        [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0
        antialiased flex-1
      `}
      style={shadowStyle}
    >
      <div
        className={`flex-1 text-font-size-12 ${
          value ? "text-input-text-content" : "text-input-text-hint"
        } ${disabled ? "text-input-text-hint" : ""}`}
        style={{ fontFamily: FONT, lineHeight: "1rem" }}
      >
        {value || placeholder}
      </div>
    </div>
  );
}

/* 小尺寸 + 外接按钮 */
export function InputSmallWithButton() {
  return (
    <div className="flex items-center gap-[8px]">
      <InputSmall placeholder="hint" state="normal" />
      <InputSuffixButton label="搜索" />
    </div>
  );
}
```

---

### 5.7 多行输入框 Textarea

```jsx
function Textarea({ placeholder = "hint", value = "", disabled = false, state = "normal" }) {
  const borderClass = {
    normal:   "border-input-border-normal",
    hover:    "border-input-border-hover",
    focus:    "border-input-border-focus",
    wrong:    "border-input-border-wrong",
    disabled: "",
  }[disabled ? "disabled" : state];

  const shadowStyle = state === "focus" && !disabled
    ? { boxShadow: "0px 0px 10px var(--color-glow)", mixBlendMode: "lighten" }
    : {};

  return (
    <textarea
      placeholder={placeholder}
      disabled={disabled}
      className={`
        h-[100px] w-full px-[12px] py-[8px] rounded-medium resize-none
        ${disabled ? "bg-input-bg-disabled" : "bg-input-bg-normal"}
        ${disabled ? "" : `border border-solid ${borderClass}`}
        [outline:1px_solid_var(--color-stroke-outline)] outline-offset-0
        text-font-size-14 text-input-text-content
        placeholder:text-input-text-hint
        antialiased
      `}
      style={{ fontFamily: FONT, ...shadowStyle }}
    >
      {value}
    </textarea>
  );
}
```

---

## 六、使用禁忌

- 禁用态输入框不可加描边，视觉上应明显弱于正常态
- 错误态必须同时显示错误提示文字，不可仅靠红色描边传递信息
- 小尺寸输入框不可内嵌按钮，按钮必须放在外部
- 多行输入框不支持后缀插槽，字数统计默认放在输入框内右下角（绝对定位），多行框底部预留 `pb-[26px]` 避免文字被计数遮挡
- `mix-blend-mode: lighten` 仅用于激活态阴影，如测试后发现文字渲染异常，删除该属性即可，不影响其他样式

## 七、TextField 组件契约

> 源码：`src/components/ui/TextField.jsx`（已通过 `src/components/ui/index.js` 导出，页面/业务域统一 `import TextField from '.../components/ui'`）
> 该组件是项目内唯一的通用文本输入组件；新增输入框前优先复用或扩展它，不得在页面内联原生 `<input>`/`<textarea>` 复刻输入视觉。

### 7.1 受支持的 Props

| Prop | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `label` | `string` | — | 字段标签，传空则不渲染 |
| `value` | `string` | `''` | 受控值 |
| `multiline` | `boolean` | `false` | `true` 渲染 `textarea`，否则渲染单行 `input` |
| `height` | `string` | 多行 `120px` | 仅多行生效，覆盖文本框高度（如 `72px`） |
| `maxLength` | `number` | — | 传入后显示字数统计 `当前/最大`；单行计数在框内右侧，多行计数在框内右下角 |
| `error` | `boolean` | `false` | 错误态，描边切到 `border-input-border-wrong` |
| `errorMsg` | `string` | — | `error` 为 `true` 时显示的错误提示文字（红色，位于框下方） |
| `suffix` | `ReactNode` | — | 单行专属后缀插槽（内嵌按钮、下拉箭头、计数等），多行忽略 |
| `sanitize` | `(raw: string) => string` | — | 字符过滤函数，在 `onChange` 中先清洗再回传，回传事件 `e.target.value` 为过滤后的值 |
| `inputRef` | `React.Ref` | — | 透传给内部原生 `input` / `textarea`，供业务层聚焦或读取原生节点 |
| `showFocusState` | `boolean` | `true` | 为 `false` 时关闭聚焦描边与品牌发光，边框保持普通态，适用于不希望输入区出现高亮外框的搜索场景 |
| `onChange` | `(e) => void` | — | 值变化回调，入参为已写入过滤值的事件对象 |
| `onFocus` | `(e) => void` | — | 聚焦回调；组件内部先更新聚焦状态，再调用该回调 |
| `onBlur` | `(e) => void` | — | 失焦回调；组件内部先复位聚焦状态，再调用该回调 |
| `...inputProps` | — | — | 透传给原生 `input`/`textarea`（如 `placeholder`、`disabled`、原生 `maxLength` 由 `maxLength` prop 统一控制） |

### 7.2 状态与视觉口径

- 默认/悬停/激活/禁用/错误五态描边、背景、发光（`box-shadow: 0 0 10px var(--color-glow); mix-blend-mode: lighten`）全部使用 `tokens.md` 的 `border-input-*`、`bg-input-*`、`--color-glow`，不硬编码色值。
- `showFocusState={false}` 仅关闭聚焦和悬停的描边变化、品牌发光，不禁用输入、错误态或禁用态；画布节点导航搜索框使用该模式，避免文本输入时出现双层高亮。
- 多行 `textarea` 高度默认 `120px`，通过 `height` prop 覆盖（如新建项目弹窗的描述框 `72px`）。
- 计数与错误提示位置遵循上文"多行输入框不支持后缀插槽，字数统计默认放在输入框内右下角"与"错误态必须同时显示错误提示文字"。

### 7.3 使用示例

```jsx
// 单行 + 字数统计 + 错误态 + 字符过滤
<TextField
  label="项目名称"
  value={name}
  placeholder="请输入项目名称"
  maxLength={50}
  error={nameError}
  errorMsg="项目名称不可为空"
  sanitize={sanitizeInput}
  onChange={(e) => setName(e.target.value)}
  onBlur={handleNameBlur}
/>

// 多行 + 选填占位符 + 自定义高度 + 字数统计
<TextField
  label="项目描述"
  value={desc}
  placeholder="选填"
  multiline
  height="72px"
  maxLength={300}
  sanitize={sanitizeInput}
  onChange={(e) => setDesc(e.target.value)}
/>
```
# 多行垂直缩放补充（2026-10-09）

`TextField` 的 `resizable` 默认 `false`，配合 `multiline` 开启时，在输入框右下角提供原生垂直缩放手柄。默认高度仍由 `height` 决定，缩放范围为 80–480px；不改变宽度，不影响其他调用方。


## 公共创作输入卡外观（2026-12-07）

`ComposerSurface` 统一提供半透明填充：内层为 `rgba(20, 20, 20, 0.72)`（72% 不透明度），外层为 `rgba(255, 255, 255, 0.10)`，背景模糊 20px、饱和度 135%。默认与悬停沿用同一填充，文字及控件不通过整体透明度变淡。首页、创作会话页、画布图片/视频输入框、画布配音输入框和剧本输入卡均复用此外观；页面不再单独覆盖创作会话页填充。
