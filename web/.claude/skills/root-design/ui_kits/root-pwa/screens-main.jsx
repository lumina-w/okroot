// Root — Main app screens: Scanner, Diario, Recetas
(() => {
const { RootButton, RootInput, RootPill, RootCard, RootHeader, RootSpinner, RootProgress, rootTokens: rt } = window;

// ──────────────────────────────────────────────────────────────
// SCANNER
// ──────────────────────────────────────────────────────────────
const sampleResults = [
  {
    id: 'galletas-arroz',
    name: 'Galletas de arroz integral',
    verdict: 'ok',
    analysis: 'Apto para tu perfil. Bajo IG y sin trazas de gluten declaradas. Buen snack entre comidas.',
    tags: ['Sin TACC', 'Sin lactosa', 'Bajo IG'],
    macros: { kcal: 120, prot: 3, carbs: 22, fat: 2 },
  },
  {
    id: 'yogur-frutilla',
    name: 'Yogur de frutilla 0%',
    verdict: 'caution',
    analysis: 'Contiene 9g de azúcar agregada por porción. Considerá yogur natural sin azúcar como alternativa.',
    tags: ['Sin TACC', 'Sin lactosa', 'Azúcar añadida'],
    macros: { kcal: 95, prot: 4, carbs: 14, fat: 0 },
  },
  {
    id: 'pan-multi',
    name: 'Pan multicereal artesanal',
    verdict: 'no',
    analysis: 'Contiene trigo, centeno y avena no certificada. No es apto para celíacas.',
    tags: ['Contiene TACC', 'Contiene gluten'],
    macros: { kcal: 240, prot: 8, carbs: 42, fat: 3 },
  },
];

const verdictStyles = {
  ok:      { bar: '#10B981', topBg: '#ECFDF5', dot: '#059669', text: '#047857', label: '✓ Podés comerlo' },
  caution: { bar: rt.honey,  topBg: rt.stone,  dot: rt.honey,  text: rt.honey,  label: '⚠ Tener cuidado' },
  no:      { bar: '#DC2626', topBg: '#FEF2F2', dot: '#DC2626', text: '#B91C1C', label: '✕ No recomendado' },
};

function VerdictCard({ data, onSave, onRescan }) {
  const s = verdictStyles[data.verdict];
  const tagVariant = data.verdict === 'no' ? 'no' : (data.verdict === 'caution' ? 'caution' : 'condition');
  return (
    <div style={{
      background: '#fff', borderRadius: 16, border: `0.5px solid ${rt.border}`,
      overflow: 'hidden', boxShadow: '0 4px 20px rgba(42,22,80,0.10)',
      animation: 'rootFadeIn 300ms cubic-bezier(0.22,1,0.36,1) both',
    }}>
      <style>{`@keyframes rootFadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}`}</style>
      <div style={{ height: 4, background: s.bar }} />
      <div style={{
        padding: '12px 16px', background: s.topBg, display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <div style={{ width: 8, height: 8, borderRadius: 50, background: s.dot }} />
        <div style={{
          fontFamily: rt.fontBody, fontWeight: 600, fontSize: 13, color: s.text,
          letterSpacing: '0.02em',
        }}>{s.label}</div>
      </div>
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <div style={{
            fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 20, color: rt.text,
            lineHeight: 1.2, marginBottom: 6,
          }}>{data.name}</div>
          <div style={{
            fontFamily: rt.fontBody, fontSize: 13, color: rt.muted, lineHeight: 1.5,
          }}>{data.analysis}</div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {data.tags.map((t, i) => <RootPill key={i} variant={tagVariant}>{t}</RootPill>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
          {[
            { v: data.macros.kcal, l: 'Kcal' },
            { v: `${data.macros.prot} g`, l: 'Prot' },
            { v: `${data.macros.carbs} g`, l: 'Carbs' },
            { v: `${data.macros.fat} g`, l: 'Grasa' },
          ].map((m, i) => (
            <div key={i} style={{
              background: rt.cream, borderRadius: 10, padding: '8px 4px',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
            }}>
              <div style={{ fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 16, color: rt.deep }}>{m.v}</div>
              <div style={{
                fontFamily: rt.fontBody, fontWeight: 600, fontSize: 9, color: rt.muted,
                letterSpacing: '0.08em', textTransform: 'uppercase',
              }}>{m.l}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <RootButton variant="primary" onClick={onSave} style={{ flex: 1 }}>Guardar al diario</RootButton>
          <RootButton variant="ghost" onClick={onRescan} fullWidth={false} style={{ padding: '14px 16px' }}>
            Nuevo escaneo
          </RootButton>
        </div>
      </div>
    </div>
  );
}

function ScreenScanner({ user, history, onSaveScan }) {
  const [state, setState] = React.useState('idle'); // idle | loading | result
  const [result, setResult] = React.useState(null);
  const [pickIdx, setPickIdx] = React.useState(0);

  const startScan = () => {
    setState('loading');
    setTimeout(() => {
      const r = sampleResults[pickIdx % sampleResults.length];
      setPickIdx((i) => i + 1);
      setResult(r);
      setState('result');
    }, 1400);
  };

  const reset = () => { setResult(null); setState('idle'); };
  const save = () => { if (result) { onSaveScan(result); reset(); } };

  return (
    <div style={{ minHeight: '100%', background: rt.cream, paddingBottom: 110 }}>
      <RootHeader
        eyebrow={`Hola, ${user?.name || 'Ana'}`}
        title="Escanear etiqueta"
        avatar={(user?.name || 'A').slice(0, 1).toUpperCase()}
        badges={user?.conditions || []}
      />
      <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {state === 'idle' && (
          <button onClick={startScan} style={{
            background: '#fff', border: `1.5px dashed rgba(123,79,216,0.40)`,
            borderRadius: 16, padding: '36px 20px 32px', cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
            transition: 'background 200ms',
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: 14, background: rt.lavender,
              display: 'grid', placeItems: 'center',
            }}>
              <window.IcCamera size={26} color={rt.violet} />
            </div>
            <div style={{
              fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 16,
              color: rt.text,
            }}>Fotografiar etiqueta</div>
            <div style={{
              fontFamily: rt.fontBody, fontSize: 12, color: rt.muted,
            }}>o tocá para elegir una foto</div>
          </button>
        )}

        {state === 'loading' && (
          <div style={{
            background: '#fff', border: `0.5px solid ${rt.border}`, borderRadius: 16,
            padding: '36px 24px', display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 16,
          }}>
            <RootSpinner size={36} />
            <div style={{ textAlign: 'center' }}>
              <div style={{
                fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 16, color: rt.text,
              }}>Analizando con IA…</div>
              <div style={{
                marginTop: 4, fontFamily: rt.fontBody, fontSize: 12, color: rt.muted,
              }}>Revisando ingredientes para tu perfil</div>
            </div>
          </div>
        )}

        {state === 'result' && result && (
          <VerdictCard data={result} onSave={save} onRescan={reset} />
        )}

        {state === 'idle' && history.length > 0 && (
          <div>
            <div style={{
              fontFamily: rt.fontBody, fontWeight: 600, fontSize: 11, color: rt.muted,
              letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10,
            }}>Historial reciente</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {history.slice(0, 5).map((h, i) => {
                const s = verdictStyles[h.verdict];
                return (
                  <div key={i} style={{
                    background: '#fff', border: `0.5px solid ${rt.border}`,
                    borderRadius: 12, padding: '12px 14px',
                    display: 'flex', alignItems: 'center', gap: 12,
                  }}>
                    <div style={{ width: 8, height: 8, borderRadius: 50, background: s.dot, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontFamily: rt.fontBody, fontWeight: 600, fontSize: 13, color: rt.text,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      }}>{h.name}</div>
                      <div style={{ fontFamily: rt.fontBody, fontSize: 11, color: rt.muted }}>
                        Hoy · {h.macros.kcal} kcal
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// DIARIO
// ──────────────────────────────────────────────────────────────
function MealAccordion({ emoji, title, kcalGoal, items, onAdd, onRemove }) {
  const [open, setOpen] = React.useState(items.length > 0);
  const totalKcal = items.reduce((s, x) => s + (x.macros?.kcal || 0), 0);
  return (
    <div style={{
      background: '#fff', border: `0.5px solid ${rt.border}`, borderRadius: 16, overflow: 'hidden',
    }}>
      <button onClick={() => setOpen((o) => !o)} style={{
        width: '100%', background: 'none', border: 'none', cursor: 'pointer',
        padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <span style={{ fontSize: 18 }}>{emoji}</span>
        <span style={{
          flex: 1, textAlign: 'left', fontFamily: rt.fontDisplay, fontWeight: 600,
          fontSize: 15, color: rt.text,
        }}>{title}</span>
        <span style={{ fontFamily: rt.fontBody, fontSize: 12, color: rt.muted }}>
          {totalKcal}/{kcalGoal} kcal
        </span>
        <div style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms' }}>
          <window.IcChevDown size={16} color={rt.muted} />
        </div>
      </button>
      {open && (
        <div style={{ borderTop: `0.5px solid ${rt.border}`, padding: '8px 16px 12px' }}>
          {items.length === 0 ? (
            <div style={{
              padding: '10px 0', fontFamily: rt.fontBody, fontSize: 13, color: rt.muted,
            }}>Sin registros todavía</div>
          ) : items.map((it, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0',
              borderBottom: i < items.length - 1 ? `0.5px solid ${rt.border}` : 'none',
            }}>
              <div style={{ width: 8, height: 8, borderRadius: 50, background: '#10B981', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontFamily: rt.fontBody, fontWeight: 500, fontSize: 13, color: rt.text,
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>{it.name}</div>
                <div style={{ fontFamily: rt.fontBody, fontSize: 11, color: rt.muted }}>
                  {it.macros.kcal} kcal · P {it.macros.prot}g · C {it.macros.carbs}g
                </div>
              </div>
              <button onClick={() => onRemove(i)} style={{
                background: 'none', border: 'none', cursor: 'pointer', padding: 4,
              }}><window.IcTrash size={16} color={rt.muted} /></button>
            </div>
          ))}
          <button onClick={onAdd} style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: '8px 0 0',
            display: 'flex', alignItems: 'center', gap: 6,
            fontFamily: rt.fontBody, fontWeight: 600, fontSize: 13, color: rt.violet,
          }}>
            <window.IcPlus size={14} color={rt.violet} />Agregar alimento
          </button>
        </div>
      )}
    </div>
  );
}

function ScreenDiario({ user, scanHistory, onAddManual }) {
  const groups = React.useMemo(() => {
    const byMeal = { desayuno: [], almuerzo: [], cena: [], snack: [] };
    scanHistory.forEach((h, i) => {
      const slot = ['desayuno', 'snack', 'almuerzo', 'snack', 'cena'][i % 5];
      byMeal[slot].push(h);
    });
    return byMeal;
  }, [scanHistory]);

  const totals = scanHistory.reduce((acc, h) => ({
    kcal: acc.kcal + h.macros.kcal,
    prot: acc.prot + h.macros.prot,
    carbs: acc.carbs + h.macros.carbs,
    fat: acc.fat + h.macros.fat,
  }), { kcal: 0, prot: 0, carbs: 0, fat: 0 });

  const goalKcal = 1800;
  const goalProt = 95;
  const days = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const today = 2;

  return (
    <div style={{ minHeight: '100%', background: rt.cream, paddingBottom: 110 }}>
      <RootHeader
        eyebrow="Miércoles 12 de mayo"
        title="Mi diario"
        avatar={(user?.name || 'A').slice(0, 1).toUpperCase()}
      />
      <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <RootCard padding={16}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <div>
              <div style={{ fontFamily: rt.fontBody, fontWeight: 600, fontSize: 10, color: rt.muted, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                Consumidas hoy
              </div>
              <div style={{ fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 26, color: rt.deep, lineHeight: 1.1, marginTop: 2, whiteSpace: 'nowrap' }}>
                {totals.kcal} <span style={{ fontSize: 13, color: rt.muted, fontWeight: 500 }}>/ {goalKcal} kcal</span>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: rt.fontBody, fontWeight: 600, fontSize: 10, color: rt.muted, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Restantes</div>
              <div style={{ fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 20, color: rt.violet, marginTop: 2 }}>{Math.max(0, goalKcal - totals.kcal)}</div>
            </div>
          </div>
          <RootProgress value={(totals.kcal / goalKcal) * 100}
            variant={totals.kcal > goalKcal ? 'exceeded' : totals.kcal > goalKcal * 0.9 ? 'caution' : 'normal'} />
          <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {[
              { label: 'Prot', val: totals.prot, goal: goalProt, unit: 'g' },
              { label: 'Carbs', val: totals.carbs, goal: 220, unit: 'g' },
              { label: 'Grasa', val: totals.fat, goal: 60, unit: 'g' },
            ].map((m, i) => (
              <div key={i}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                  <span style={{ fontFamily: rt.fontBody, fontWeight: 600, fontSize: 10, color: rt.muted, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{m.label}</span>
                  <span style={{ fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 13, color: rt.deep }}>{m.val}<span style={{ fontSize: 10, color: rt.muted }}>/{m.goal}{m.unit}</span></span>
                </div>
                <RootProgress value={(m.val / m.goal) * 100} height={4} />
              </div>
            ))}
          </div>
        </RootCard>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <MealAccordion emoji="☀️" title="Desayuno" kcalGoal={500} items={groups.desayuno}
            onAdd={onAddManual} onRemove={() => {}} />
          <MealAccordion emoji="🌤️" title="Almuerzo" kcalGoal={650} items={groups.almuerzo}
            onAdd={onAddManual} onRemove={() => {}} />
          <MealAccordion emoji="🌙" title="Cena" kcalGoal={500} items={groups.cena}
            onAdd={onAddManual} onRemove={() => {}} />
          <MealAccordion emoji="🍎" title="Snack" kcalGoal={200} items={groups.snack}
            onAdd={onAddManual} onRemove={() => {}} />
        </div>

        <div style={{
          background: '#fff', border: `0.5px solid ${rt.border}`, borderRadius: 16,
          padding: '14px 16px',
        }}>
          <div style={{
            fontFamily: rt.fontBody, fontWeight: 600, fontSize: 10, color: rt.muted,
            letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10,
          }}>Esta semana</div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            {days.map((d, i) => {
              const isToday = i === today;
              const isPast = i < today;
              return (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <div style={{
                    width: 30, height: 30, borderRadius: '50%',
                    background: isToday ? rt.violet : isPast ? rt.lavender : 'transparent',
                    border: !isToday && !isPast ? `0.5px solid ${rt.border}` : 'none',
                    color: isToday ? '#fff' : rt.text,
                    display: 'grid', placeItems: 'center',
                    fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 12,
                  }}>{i + 9}</div>
                  <span style={{ fontFamily: rt.fontBody, fontSize: 10, color: rt.muted, fontWeight: 500 }}>{d}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// RECETAS
// ──────────────────────────────────────────────────────────────
const recipes = [
  { id: 'r1', emoji: '🥣', name: 'Avena nocturna con cacao', meal: 'Desayuno', dif: 'Fácil', time: '5 min', tags: ['Sin TACC', 'Sin lactosa', 'Alto en proteína'], macros: { kcal: 320, prot: 14, carbs: 42 }, fav: true },
  { id: 'r2', emoji: '🍳', name: 'Tortilla de zucchini al horno', meal: 'Almuerzo', dif: 'Media', time: '25 min', tags: ['Sin TACC', 'Bajo IG', 'Vegetariana'], macros: { kcal: 280, prot: 18, carbs: 12 }, fav: false },
  { id: 'r3', emoji: '🥗', name: 'Bowl de quinoa, palta y huevo', meal: 'Almuerzo', dif: 'Fácil', time: '15 min', tags: ['Sin TACC', 'Sin lactosa', 'Completa'], macros: { kcal: 410, prot: 19, carbs: 38 }, fav: true },
  { id: 'r4', emoji: '🐟', name: 'Salmón a la plancha con verdes', meal: 'Cena', dif: 'Fácil', time: '20 min', tags: ['Sin TACC', 'Sin lactosa', 'Alto en Omega-3'], macros: { kcal: 380, prot: 32, carbs: 8 }, fav: false },
  { id: 'r5', emoji: '🍪', name: 'Galletas de banana y avena', meal: 'Snack', dif: 'Fácil', time: '20 min', tags: ['Sin TACC', 'Sin lactosa', 'Sin azúcar'], macros: { kcal: 95, prot: 2, carbs: 16 }, fav: false },
];

function ScreenRecetas({ user }) {
  const [filter, setFilter] = React.useState('Todas');
  const [favs, setFavs] = React.useState(new Set(recipes.filter((r) => r.fav).map((r) => r.id)));
  const [query, setQuery] = React.useState('');

  const filters = ['Todas', 'Desayuno', 'Almuerzo', 'Cena', 'Snack'];
  const filtered = recipes.filter((r) => {
    if (filter !== 'Todas' && r.meal !== filter) return false;
    if (query && !r.name.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  const toggleFav = (id) => {
    setFavs((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  return (
    <div style={{ minHeight: '100%', background: rt.cream, paddingBottom: 110 }}>
      <RootHeader eyebrow="Filtrado para tu perfil" title="Recetas">
        <div style={{ position: 'relative', marginTop: 14 }}>
          <window.IcSearch size={16} color="rgba(250,248,244,0.6)"
            style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar receta…"
            style={{
              width: '100%', padding: '11px 14px 11px 38px', borderRadius: 12,
              background: 'rgba(255,255,255,0.10)', border: '0.5px solid rgba(255,255,255,0.15)',
              color: rt.cream, outline: 'none', boxSizing: 'border-box',
              fontFamily: rt.fontBody, fontSize: 14,
            }}
          />
        </div>
      </RootHeader>

      <div style={{
        padding: '14px 24px 0', display: 'flex', gap: 6, overflowX: 'auto',
        scrollbarWidth: 'none',
      }}>
        {filters.map((f) => {
          const active = filter === f;
          return (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding: '7px 14px', borderRadius: 9999, whiteSpace: 'nowrap', cursor: 'pointer',
              border: active ? 'none' : `0.5px solid ${rt.border}`,
              background: active ? rt.deep : '#fff',
              color: active ? rt.cream : rt.text,
              fontFamily: rt.fontBody, fontWeight: 500, fontSize: 12,
            }}>{f}</button>
          );
        })}
      </div>

      <div style={{
        padding: '10px 24px 4px',
        fontFamily: rt.fontBody, fontSize: 12, color: rt.muted,
      }}>{filtered.length} recetas · todas sin TACC y sin lactosa</div>

      <div style={{ padding: '8px 24px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {filtered.map((r) => (
          <div key={r.id} style={{
            background: '#fff', border: `0.5px solid ${rt.border}`, borderRadius: 16,
            overflow: 'hidden',
          }}>
            <div style={{
              background: 'rgba(237,232,248,0.55)', padding: '14px 16px',
              display: 'flex', alignItems: 'center', gap: 12, borderBottom: `0.5px solid ${rt.border}`,
            }}>
              <div style={{
                width: 48, height: 48, background: '#fff', borderRadius: 12,
                display: 'grid', placeItems: 'center', fontSize: 26,
                border: `0.5px solid ${rt.border}`,
              }}>{r.emoji}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{
                  fontFamily: rt.fontDisplay, fontWeight: 600, fontSize: 16, color: rt.text,
                  lineHeight: 1.25,
                }}>{r.name}</div>
                <div style={{
                  marginTop: 2, fontFamily: rt.fontBody, fontSize: 11, color: rt.muted,
                }}>{r.meal} · {r.dif} · {r.time}</div>
              </div>
              <button onClick={() => toggleFav(r.id)} style={{
                background: 'none', border: 'none', cursor: 'pointer', padding: 4,
              }}>
                {favs.has(r.id)
                  ? <window.IcHeartFilled size={20} color={rt.violet} />
                  : <window.IcHeart size={20} color={rt.muted} />}
              </button>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 14, fontFamily: rt.fontBody, fontSize: 11, color: rt.muted }}>
                <span><b style={{ fontFamily: rt.fontDisplay, fontWeight: 600, color: rt.deep, fontSize: 14 }}>{r.macros.kcal}</b> kcal</span>
                <span><b style={{ fontFamily: rt.fontDisplay, fontWeight: 600, color: rt.deep, fontSize: 14 }}>{r.macros.prot}</b>g prot</span>
                <span><b style={{ fontFamily: rt.fontDisplay, fontWeight: 600, color: rt.deep, fontSize: 14 }}>{r.macros.carbs}</b>g carbs</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {r.tags.map((t, i) => <RootPill key={i} variant="condition">{t}</RootPill>)}
              </div>
              <RootButton variant="primary" style={{ marginTop: 4 }}>Ver receta completa</RootButton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

Object.assign(window, { ScreenScanner, ScreenDiario, ScreenRecetas });
})();
