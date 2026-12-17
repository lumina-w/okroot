// Lucide icons — hand-inlined, stroke-width 1.8, no fill
// Each component accepts size + color (currentColor by default)
(() => {

function makeIcon(paths) {
  return function Icon({ size = 22, color, strokeWidth = 1.8, style = {} }) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color || 'currentColor'}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ flexShrink: 0, display: 'block', ...style }}
      >
        {paths}
      </svg>
    );
  };
}

const IcScanLine = makeIcon(<><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></>);
const IcBookOpen = makeIcon(<><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></>);
const IcChefHat = makeIcon(<><path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z"/><path d="M6 17h12"/></>);
const IcChevLeft = makeIcon(<path d="m15 18-6-6 6-6"/>);
const IcChevDown = makeIcon(<path d="m6 9 6 6 6-6"/>);
const IcChevRight = makeIcon(<path d="m9 18 6-6-6-6"/>);
const IcHeart = makeIcon(<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z"/>);
const IcHeartFilled = ({ size = 22, color = '#7B4FD8', style = {} }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, ...style }}>
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z"/>
  </svg>
);
const IcTrash = makeIcon(<><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/></>);
const IcSearch = makeIcon(<><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></>);
const IcCheck = makeIcon(<path d="M20 6 9 17l-5-5"/>);
const IcCamera = makeIcon(<><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></>);
const IcPlus = makeIcon(<><path d="M12 5v14"/><path d="M5 12h14"/></>);
const IcSparkles = makeIcon(<><path d="M9.94 11.18a2 2 0 0 1-1.13-1.13L7.5 7l-1.31 3.05a2 2 0 0 1-1.13 1.13L2 12.5l3.06 1.32a2 2 0 0 1 1.13 1.13L7.5 18l1.31-3.05a2 2 0 0 1 1.13-1.13L13 12.5z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M19 17v2"/><path d="M20 18h-2"/></>);
const IcWheat = makeIcon(<><path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M20 9 9 20l-3 1 1-3L18 7"/></>);
const IcDroplet = makeIcon(<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>);
const IcMilk = makeIcon(<><path d="M8 2h8"/><path d="M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2"/><path d="M7 15h10"/></>);
const IcEye = makeIcon(<><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></>);
const IcLoader = makeIcon(<><path d="M21 12a9 9 0 1 1-6.219-8.56"/></>);
const IcArrowRight = makeIcon(<><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></>);

Object.assign(window, {
  IcScanLine, IcBookOpen, IcChefHat, IcChevLeft, IcChevDown, IcChevRight,
  IcHeart, IcHeartFilled, IcTrash, IcSearch, IcCheck, IcCamera, IcPlus,
  IcSparkles, IcWheat, IcDroplet, IcMilk, IcEye, IcLoader, IcArrowRight,
});
})();
