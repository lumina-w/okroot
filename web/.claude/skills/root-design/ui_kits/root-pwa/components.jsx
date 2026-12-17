// Root — shared component primitives
// All names unique-prefixed to avoid scope collisions (e.g. RootButton, not Button)
(() => {

const rootTokens = {
  deep: '#2A1650', violet: '#7B4FD8', cream: '#FAF8F4',
  lavender: '#EDE8F8', stone: '#F5EDE4', mist: '#F3EFF9',
  honey: '#B8863A', text: '#1A1228', muted: '#7A6E8A',
  border: '#DDD6E8',
  fontDisplay: '"Bricolage Grotesque", system-ui, sans-serif',
  fontBody: '"Plus Jakarta Sans", system-ui, sans-serif',
};

// ─── Button ──────────────────────────────────────────────────
function RootButton({
  variant = 'primary', children, onClick, fullWidth = true,
  disabled = false, style = {}, type = 'button', icon = null,
}) {
  const [pressed, setPressed] = React.useState(false);
  const base = {
    fontFamily: rootTokens.fontBody, fontWeight: 600, fontSize: 14,
    letterSpacing: '0.02em', padding: '14px 24px', borderRadius: 12,
    border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    gap: 8, width: fullWidth ? '100%' : 'auto',
    transition: 'transform 200ms cubic-bezier(0.22,1,0.36,1), background 150ms, opacity 150ms',
    transform: pressed ? 'scale(0.98)' : 'scale(1)',
    opacity: disabled ? 0.4 : 1, outline: 'none',
  };
  const variants = {
    primary:    { background: rootTokens.deep, color: rootTokens.cream },
    accent:     { background: rootTokens.violet, color: '#fff' },
    ghost:      { background: '#fff', color: rootTokens.deep, border: '1.5px solid rgba(42,22,80,0.20)' },
    destructive:{ background: '#DC2626', color: '#fff' },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onMouseLeave={() => setPressed(false)}
      onTouchStart={() => setPressed(true)}
      onTouchEnd={() => setPressed(false)}
      style={{ ...base, ...variants[variant], ...style }}
    >
      {icon}{children}
    </button>
  );
}

// ─── Input ───────────────────────────────────────────────────
function RootInput({ label, type = 'text', value, onChange, placeholder, suffix, autoFocus = false, style = {} }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {label && (
        <label style={{
          fontFamily: rootTokens.fontBody, fontWeight: 600, fontSize: 11,
          color: rootTokens.muted, letterSpacing: '0.06em', textTransform: 'uppercase',
        }}>{label}</label>
      )}
      <div style={{ position: 'relative', width: '100%' }}>
        <input
          type={type}
          value={value || ''}
          onChange={(e) => onChange && onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          style={{
            width: '100%', padding: suffix ? '12px 44px 12px 16px' : '12px 16px',
            borderRadius: 12, background: '#fff',
            border: `0.5px solid ${focused ? rootTokens.violet : rootTokens.border}`,
            fontFamily: rootTokens.fontBody, fontSize: 14, color: rootTokens.text,
            outline: 'none', boxSizing: 'border-box',
            boxShadow: focused ? '0 0 0 2px rgba(123,79,216,0.30)' : 'none',
            transition: 'border 150ms, box-shadow 150ms', ...style,
          }}
        />
        {suffix && (
          <div style={{
            position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)',
            fontFamily: rootTokens.fontBody, fontSize: 12, color: rootTokens.muted, fontWeight: 500,
            pointerEvents: 'none',
          }}>{suffix}</div>
        )}
      </div>
    </div>
  );
}

// ─── Pill ────────────────────────────────────────────────────
function RootPill({ children, variant = 'condition', icon = null, style = {} }) {
  const variants = {
    condition: { background: rootTokens.lavender, color: rootTokens.violet },
    warning:   { background: rootTokens.stone, color: rootTokens.honey },
    ok:        { background: '#ECFDF5', color: '#047857' },
    caution:   { background: rootTokens.stone, color: rootTokens.honey },
    no:        { background: '#FEF2F2', color: '#B91C1C' },
    onDeep:    { background: 'rgba(123,79,216,0.22)', color: 'rgba(250,248,244,0.88)' },
  };
  return (
    <span style={{
      fontFamily: rootTokens.fontBody, fontWeight: 500, fontSize: 11,
      padding: '4px 10px', borderRadius: 9999, display: 'inline-flex',
      alignItems: 'center', gap: 4, lineHeight: 1.3, whiteSpace: 'nowrap',
      ...variants[variant], ...style,
    }}>
      {icon}{children}
    </span>
  );
}

// ─── Card ────────────────────────────────────────────────────
function RootCard({ children, style = {}, padding = 16, onClick }) {
  return (
    <div onClick={onClick} style={{
      background: '#fff', border: `0.5px solid ${rootTokens.border}`,
      borderRadius: 16, padding, cursor: onClick ? 'pointer' : 'default',
      ...style,
    }}>{children}</div>
  );
}

// ─── Header (Deep) ───────────────────────────────────────────
function RootHeader({ eyebrow, title, avatar, badges = [], children }) {
  return (
    <div style={{
      background: rootTokens.deep, color: rootTokens.cream,
      padding: '56px 24px 24px',
      display: 'flex', flexDirection: 'column', gap: 4,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
          {eyebrow && (
            <div style={{
              fontFamily: rootTokens.fontBody, fontWeight: 600, fontSize: 10,
              color: 'rgba(250,248,244,0.60)', letterSpacing: '0.18em', textTransform: 'uppercase',
            }}>{eyebrow}</div>
          )}
          <div style={{
            fontFamily: rootTokens.fontDisplay, fontWeight: 600, fontSize: 26,
            color: rootTokens.cream, letterSpacing: '-0.01em', lineHeight: 1.15,
          }}>{title}</div>
        </div>
        {avatar && (
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: 'rgba(123,79,216,0.30)', display: 'grid', placeItems: 'center',
            fontFamily: rootTokens.fontDisplay, fontWeight: 600, fontSize: 13,
            color: 'rgba(250,248,244,0.85)', flexShrink: 0,
          }}>{avatar}</div>
        )}
      </div>
      {badges.length > 0 && (
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          {badges.map((b, i) => <RootPill key={i} variant="onDeep">{b}</RootPill>)}
        </div>
      )}
      {children}
    </div>
  );
}

// ─── BottomNav ───────────────────────────────────────────────
function RootBottomNav({ active, onChange }) {
  const tabs = [
    { id: 'scanner', label: 'Scanner', Icon: window.IcScanLine },
    { id: 'diario',  label: 'Diario',  Icon: window.IcBookOpen },
    { id: 'recetas', label: 'Recetas', Icon: window.IcChefHat },
  ];
  return (
    <div style={{
      position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 30,
      background: '#fff', borderTop: `0.5px solid ${rootTokens.border}`,
      padding: '10px 16px 30px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
    }}>
      {tabs.map(({ id, label, Icon }) => {
        const isActive = active === id;
        const color = isActive ? rootTokens.violet : rootTokens.muted;
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              gap: 4, padding: '6px 0', position: 'relative',
              fontFamily: rootTokens.fontBody, fontWeight: 500, fontSize: 10,
              color, letterSpacing: '0.04em',
            }}
          >
            <Icon size={22} color={color} />
            <span>{label}</span>
            {isActive && (
              <div style={{
                position: 'absolute', bottom: 0, width: 4, height: 4,
                borderRadius: 9999, background: rootTokens.violet,
              }} />
            )}
          </button>
        );
      })}
    </div>
  );
}

// ─── Spinner ─────────────────────────────────────────────────
function RootSpinner({ size = 32, color = rootTokens.violet }) {
  return (
    <>
      <style>{`@keyframes rootspin{to{transform:rotate(360deg)}}`}</style>
      <div style={{
        width: size, height: size, animation: 'rootspin 1s linear infinite',
        display: 'grid', placeItems: 'center',
      }}>
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
          stroke={color} strokeWidth="2.2" strokeLinecap="round">
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        </svg>
      </div>
    </>
  );
}

// ─── Brand mark (rounded square + Sprout) ────────────────────
function RootMark({ size = 56 }) {
  return (
    <div style={{
      width: size, height: size, background: rootTokens.deep,
      borderRadius: size * 0.26, display: 'grid', placeItems: 'center',
      flexShrink: 0,
    }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none"
        stroke={rootTokens.cream} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 20h10" />
        <path d="M10 20c5.5-2.5.8-6.4 3-10" />
        <path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z" />
        <path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z" />
      </svg>
    </div>
  );
}

// ─── Progress bar ────────────────────────────────────────────
function RootProgress({ value, variant = 'normal', height = 8 }) {
  const fills = {
    normal: rootTokens.violet,
    caution: rootTokens.honey,
    exceeded: '#F87171',
  };
  return (
    <div style={{
      height, background: rootTokens.lavender, borderRadius: 9999, overflow: 'hidden',
    }}>
      <div style={{
        height: '100%', width: `${Math.min(value, 100)}%`,
        background: fills[variant], borderRadius: 9999,
        transition: 'width 500ms ease',
      }} />
    </div>
  );
}

Object.assign(window, {
  rootTokens, RootButton, RootInput, RootPill, RootCard,
  RootHeader, RootBottomNav, RootSpinner, RootMark, RootProgress,
});
})();
