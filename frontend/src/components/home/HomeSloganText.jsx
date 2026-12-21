import { useLayoutEffect, useRef } from 'react';

const SLOGAN_LINES = ['无订阅费用', '一键配置API，让想象在这里发生'];
const SOFT_BLUR_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SOFT_BLUR_DURATION = 900;
const SOFT_BLUR_STAGGER = 25;
const SOFT_BLUR_LINE_DELAY = 400;
const charDelay = (line, index) => line * SOFT_BLUR_LINE_DELAY + index * SOFT_BLUR_STAGGER;
export const sloganEndMs = SOFT_BLUR_DURATION + Math.max(
  ...SLOGAN_LINES.map((text, line) => charDelay(line, Array.from(text).length - 1))
);

function HomeSloganText({ inFlow = false }) {
  const ref0 = useRef(null);
  const ref1 = useRef(null);

  useLayoutEffect(() => {
    const animations = [];
    const refs = [ref0, ref1];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    refs.forEach((ref, lineIdx) => {
      const container = ref.current;
      if (!container) return;
      const units = Array.from(container.querySelectorAll('[data-char]'));
      units.forEach((span, i) => {
        const animation = span.animate(
          [
            { opacity: 0, transform: 'translateY(16px)', filter: 'blur(12px)' },
            { opacity: 1, transform: 'translateY(0px)',  filter: 'blur(0px)'  },
          ],
          {
            duration: SOFT_BLUR_DURATION,
            delay: charDelay(lineIdx, i),
            easing: SOFT_BLUR_EASING,
            fill: 'backwards',
          }
        );
        animations.push(animation);
        animation.finished.then(() => animation.cancel()).catch(() => {});
      });
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, []);

  const outerCharStyle = {
    display: 'inline-block',
  };

  const lineStyles = [
    {
      // 第一行
      opacity: 0.7,
      fontFamily: '"Source Sans 3",system-ui,sans-serif',
      fontWeight: 200,
      fontSize: '36px',
      lineHeight: '45px',
      whiteSpace: 'nowrap',
    },
    {
      // 第二行
      opacity: 0.7,
      fontFamily: '"Source Sans 3",system-ui,sans-serif',
      fontWeight: 200,
      fontSize: '36px',
      lineHeight: '45px',
      whiteSpace: 'nowrap',
    },
  ];

  const innerCharStyles = [
    {
      display: 'inline-block',
      backgroundImage: 'linear-gradient(in oklab 180deg, oklab(100% 0 0) 50%, oklab(70.1% 0.003 -0.043 / 10%) 115.99%)',
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      WebkitTextStroke: '1px #FFFFFF80',
    },
    {
      display: 'inline-block',
      backgroundImage: 'linear-gradient(in oklab 180deg, oklab(100% 0 0) 50%, oklab(70.1% 0.003 -0.043 / 20%) 115.99%)',
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      WebkitTextStroke: '1px #FFFFFF80',
    },
  ];

  return (
    <div
      style={{
        position: inFlow ? 'relative' : 'absolute',
        left: inFlow ? undefined : '50%',
        top: inFlow ? undefined : '33.333vh',
        transform: inFlow ? undefined : 'translate(-50%, -50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '16px',
        pointerEvents: 'none',
        zIndex: 1,
        whiteSpace: 'nowrap',
        overflow: 'visible',
      }}
    >
      <div ref={ref0} style={lineStyles[0]}>
        {Array.from(SLOGAN_LINES[0]).map((char, i) => (
          <span key={i} data-char style={outerCharStyle}>
            <span style={innerCharStyles[0]}>{char}</span>
          </span>
        ))}
      </div>
      <div ref={ref1} style={lineStyles[1]}>
        {Array.from(SLOGAN_LINES[1]).map((char, i) => (
          <span key={i} data-char style={outerCharStyle}>
            <span style={innerCharStyles[1]}>{char}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default HomeSloganText;
