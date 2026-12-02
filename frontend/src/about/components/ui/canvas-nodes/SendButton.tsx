import { PulsingBorder } from "@paper-design/shaders-react";

/**
 * SendButton — 创作输入区的圆形发送按钮。
 *
 * 1:1 移植自 miioo 的 src/components/creation/CreationSendButton.jsx：
 *   - 内部是 PulsingBorder 着色器，所有参数（含 frame 种子）原样照搬
 *   - 外层 box-shadow #2DC3E133 0 0 12px，画布尺寸 36px
 *   - 上箭头 SVG 的 path 数据也照搬
 *   - loading 态三点跳动（creation-thinking-dot 1.4s，延迟 0/0.2/0.4s）
 *
 * 与原版差别：这里不接 onClick/disabled，纯展示；hover/pressed 的 scale 变换
 * 改由父组件传入的 pulse 触发（演示到「发送」瞬间时放大一下）。
 */

type SendButtonProps = {
  /** 尺寸，画布原值 36px。 */
  size?: number;
  /** 生成中：着色器提速到 1.3，图标换成三点跳动。 */
  loading?: boolean;
  /** 发送瞬间的高亮脉冲。 */
  pulse?: boolean;
};

export function SendButton({ size = 36, loading = false, pulse = false }: SendButtonProps) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "relative",
        flexShrink: 0,
        display: "inline-flex",
        width: size,
        height: size,
        borderRadius: 9999,
        boxShadow: "#2DC3E133 0px 0px 12px",
        transform: pulse ? "scale(1.1)" : "scale(1)",
        transition: "transform 0.15s cubic-bezier(0.4,0,0.2,1), opacity 0.15s",
      }}
    >
      <PulsingBorder
        speed={loading ? 1.3 : 1}
        roundness={1}
        thickness={0.41}
        softness={1}
        intensity={0.4}
        bloom={0.68}
        spots={4}
        spotSize={0.42}
        pulse={0.37}
        smoke={0.55}
        smokeSize={0.18}
        scale={0.94}
        rotation={0}
        aspectRatio="square"
        frame={34362983.25087259}
        colors={["#0DC1FDB3", "#E1F5FF", "#73FFE1"]}
        colorBack="#00000000"
        style={{
          borderRadius: 9999,
          width: "100%",
          height: "100%",
          boxShadow: "#34DDFFB3 0px 0px 4px 2px inset",
          // 原版是 bg-neutral-300(#d4d4d4)，在这里灰底会透出来显脏，改为黑色填充。
          background: "#000000",
        }}
      />

      {loading ? (
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            translate: "-50% -50%",
            display: "flex",
            alignItems: "center",
            gap: 3,
          }}
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                width: 4,
                height: 4,
                borderRadius: 9999,
                background: "#FFFFFF",
                animation: "creation-thinking-dot 1.4s ease-in-out infinite",
                animationDelay: `${i * 0.2}s`,
              }}
            />
          ))}
        </div>
      ) : (
        <svg
          width="20"
          height="20"
          viewBox="0 0 16 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ position: "absolute", left: "50%", top: "50%", translate: "-50% -50%" }}
        >
          <path d="M8.003 4.7V14" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 8.667L8 4.667L12 8.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 2H12" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}
