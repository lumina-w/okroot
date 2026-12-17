// Root — Auth & Onboarding screens
(() => {
const { RootButton, RootInput, RootPill, RootCard, RootMark, RootProgress, rootTokens } = window;

// ──────────────────────────────────────────────────────────────
// LOGIN
// ──────────────────────────────────────────────────────────────
function ScreenLogin({ onLogin, onGoRegister }) {
  const [email, setEmail] = React.useState('ana@hola.ar');
  const [password, setPassword] = React.useState('demo1234');

  return (
    <div style={{
      minHeight: '100%', background: rootTokens.cream,
      padding: '72px 24px 32px',
      display: 'flex', flexDirection: 'column', gap: 28,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <RootMark size={56} />
        <div style={{
          fontFamily: rootTokens.fontDisplay, fontWeight: 700, fontSize: 28,
          color: rootTokens.deep, letterSpacing: '-0.02em',
        }}>Root</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 style={{
          margin: 0, fontFamily: rootTokens.fontDisplay, fontWeight: 700, fontSize: 32,
          color: rootTokens.deep, letterSpacing: '-0.01em', lineHeight: 1.1,
        }}>Bienvenida de vuelta</h1>
        <p style={{
          margin: 0, fontFamily: rootTokens.fontBody, fontSize: 14,
          color: rootTokens.muted, lineHeight: 1.5,
        }}>Entrá para retomar tu diario.</p>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); onLogin(email); }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <RootInput label="Email" type="email" value={email} onChange={setEmail} placeholder="tu@email.com" />
        <RootInput label="Contraseña" type="password" value={password} onChange={setPassword} placeholder="••••••••" />
        <a href="#" onClick={(e) => e.preventDefault()} style={{
          fontFamily: rootTokens.fontBody, fontSize: 13, color: rootTokens.violet,
          fontWeight: 500, textDecoration: 'none', marginTop: -4, alignSelf: 'flex-start',
        }}>¿Olvidaste tu contraseña?</a>

        <div style={{ height: 4 }} />
        <RootButton variant="primary" type="submit">Ingresar</RootButton>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          fontFamily: rootTokens.fontBody, fontSize: 11, color: rootTokens.muted,
          letterSpacing: '0.1em', textTransform: 'uppercase', margin: '8px 0',
        }}>
          <div style={{ flex: 1, height: 0.5, background: rootTokens.border }} />
          <span>o</span>
          <div style={{ flex: 1, height: 0.5, background: rootTokens.border }} />
        </div>

        <RootButton variant="ghost" onClick={onGoRegister}>Crear cuenta gratis</RootButton>
      </form>

      <div style={{ flex: 1 }} />
      <div style={{
        textAlign: 'center', fontFamily: rootTokens.fontDisplay,
        fontStyle: 'italic', fontWeight: 400, fontSize: 15,
        color: 'rgba(122,110,138,0.7)',
      }}>Comé limpio. Vivé libre.</div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// REGISTER
// ──────────────────────────────────────────────────────────────
function ScreenRegister({ onCreate, onBack }) {
  const [form, setForm] = React.useState({ name: '', email: '', password: '', confirm: '' });
  const setField = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div style={{
      minHeight: '100%', background: rootTokens.cream,
      padding: '60px 24px 32px',
      display: 'flex', flexDirection: 'column', gap: 22,
    }}>
      <button
        onClick={onBack}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0,
          fontFamily: rootTokens.fontBody, fontSize: 13, fontWeight: 500,
          color: rootTokens.deep, alignSelf: 'flex-start',
        }}
      >
        <window.IcChevLeft size={16} color={rootTokens.deep} />Volver
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 style={{
          margin: 0, fontFamily: rootTokens.fontDisplay, fontWeight: 700, fontSize: 30,
          color: rootTokens.deep, letterSpacing: '-0.01em', lineHeight: 1.1,
        }}>Crear cuenta</h1>
        <p style={{
          margin: 0, fontFamily: rootTokens.fontBody, fontSize: 14,
          color: rootTokens.muted, lineHeight: 1.5,
        }}>Gratis. Sin tarjeta. Sin excusas.</p>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); onCreate(form); }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <RootInput label="Nombre" value={form.name} onChange={setField('name')} placeholder="Ana" />
        <RootInput label="Email" type="email" value={form.email} onChange={setField('email')} placeholder="tu@email.com" />
        <RootInput label="Contraseña" type="password" value={form.password} onChange={setField('password')} placeholder="Mínimo 8 caracteres" />
        <RootInput label="Confirmar contraseña" type="password" value={form.confirm} onChange={setField('confirm')} placeholder="Repetí la contraseña" />
        <div style={{ height: 4 }} />
        <RootButton variant="primary" type="submit" icon={<window.IcArrowRight size={16} color={rootTokens.cream} />}>
          Crear cuenta y continuar
        </RootButton>
      </form>

      <div style={{ flex: 1 }} />
      <div style={{
        textAlign: 'center', fontFamily: rootTokens.fontBody, fontSize: 12,
        color: rootTokens.muted,
      }}>
        Al crear cuenta aceptás los <span style={{ color: rootTokens.violet, fontWeight: 500 }}>términos</span> y la <span style={{ color: rootTokens.violet, fontWeight: 500 }}>política de privacidad</span>.
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────
// ONBOARDING (3 steps)
// ──────────────────────────────────────────────────────────────
function SelectableCard({ selected, onClick, title, sub, icon }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: selected ? rootTokens.lavender : '#fff',
        border: `${selected ? 1.5 : 0.5}px solid ${selected ? rootTokens.violet : rootTokens.border}`,
        borderRadius: 16, padding: '14px 16px', cursor: 'pointer',
        display: 'flex', alignItems: 'center', gap: 14, width: '100%',
        textAlign: 'left', transition: 'all 200ms cubic-bezier(0.22,1,0.36,1)',
        fontFamily: rootTokens.fontBody,
      }}
    >
      {icon && (
        <div style={{
          width: 40, height: 40, borderRadius: 10, flexShrink: 0,
          background: selected ? '#fff' : rootTokens.lavender,
          display: 'grid', placeItems: 'center',
        }}>{icon}</div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontFamily: rootTokens.fontDisplay, fontWeight: 600, fontSize: 15,
          color: rootTokens.text, marginBottom: 2,
        }}>{title}</div>
        {sub && (
          <div style={{ fontSize: 12, color: rootTokens.muted, lineHeight: 1.4 }}>{sub}</div>
        )}
      </div>
      <div style={{
        width: 20, height: 20, borderRadius: '50%',
        background: selected ? rootTokens.violet : 'transparent',
        border: selected ? 'none' : `1.5px solid ${rootTokens.border}`,
        display: 'grid', placeItems: 'center', flexShrink: 0,
      }}>
        {selected && <window.IcCheck size={12} color="#fff" strokeWidth={2.4} />}
      </div>
    </button>
  );
}

function ScreenOnboarding({ onFinish, onBack }) {
  const [step, setStep] = React.useState(0);
  const [conditions, setConditions] = React.useState(['celiaca']);
  const [goal, setGoal] = React.useState('mejor');
  const [data, setData] = React.useState({ edad: 28, peso: 62, altura: 165, activity: 'leve' });

  const toggleCondition = (id) => {
    setConditions((c) => c.includes(id) ? c.filter((x) => x !== id) : [...c, id]);
  };

  const canNext = () => {
    if (step === 0) return conditions.length > 0;
    if (step === 1) return !!goal;
    if (step === 2) return data.edad && data.peso && data.altura && data.activity;
    return false;
  };

  const next = () => {
    if (step < 2) setStep(step + 1);
    else onFinish({ conditions, goal, data });
  };
  const prev = () => { if (step > 0) setStep(step - 1); else onBack(); };

  const pct = ((step + 1) / 3) * 100;

  return (
    <div style={{
      minHeight: '100%', background: rootTokens.cream,
      padding: '56px 24px 32px', display: 'flex', flexDirection: 'column', gap: 24,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button onClick={prev} style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: 0,
            display: 'inline-flex', alignItems: 'center', gap: 4,
            fontFamily: rootTokens.fontBody, fontSize: 13, fontWeight: 500, color: rootTokens.deep,
          }}>
            <window.IcChevLeft size={16} color={rootTokens.deep} />{step === 0 ? 'Volver' : 'Atrás'}
          </button>
          <div style={{
            fontFamily: rootTokens.fontBody, fontSize: 11, fontWeight: 600,
            color: rootTokens.muted, letterSpacing: '0.1em', textTransform: 'uppercase',
          }}>Paso {step + 1} de 3</div>
        </div>
        <RootProgress value={pct} />
      </div>

      {step === 0 && (
        <>
          <div>
            <h1 style={{
              margin: 0, fontFamily: rootTokens.fontDisplay, fontWeight: 700, fontSize: 26,
              color: rootTokens.deep, letterSpacing: '-0.01em', lineHeight: 1.15,
            }}>¿Qué condiciones manejás?</h1>
            <p style={{
              margin: '6px 0 0', fontFamily: rootTokens.fontBody, fontSize: 14,
              color: rootTokens.muted, lineHeight: 1.5,
            }}>Marcá todas las que apliquen. Las recetas se filtran solas.</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <SelectableCard
              selected={conditions.includes('celiaca')}
              onClick={() => toggleCondition('celiaca')}
              title="Celíaca" sub="Sin TACC en absolutamente todo"
              icon={<window.IcWheat size={20} color={rootTokens.violet} />}
            />
            <SelectableCard
              selected={conditions.includes('diabetica')}
              onClick={() => toggleCondition('diabetica')}
              title="Diabética T1 o T2" sub="Atención a IG y azúcares simples"
              icon={<window.IcDroplet size={20} color={rootTokens.violet} />}
            />
            <SelectableCard
              selected={conditions.includes('lactosa')}
              onClick={() => toggleCondition('lactosa')}
              title="Intolerante a la lactosa" sub="Sin leche ni derivados"
              icon={<window.IcMilk size={20} color={rootTokens.violet} />}
            />
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <div>
            <h1 style={{
              margin: 0, fontFamily: rootTokens.fontDisplay, fontWeight: 700, fontSize: 26,
              color: rootTokens.deep, letterSpacing: '-0.01em', lineHeight: 1.15,
            }}>¿Cuál es tu objetivo?</h1>
            <p style={{
              margin: '6px 0 0', fontFamily: rootTokens.fontBody, fontSize: 14,
              color: rootTokens.muted, lineHeight: 1.5,
            }}>Ajustamos tus macros diarios en base a esto.</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <SelectableCard selected={goal === 'bajar'} onClick={() => setGoal('bajar')} title="Bajar grasa corporal" sub="Déficit calórico moderado" />
            <SelectableCard selected={goal === 'musculo'} onClick={() => setGoal('musculo')} title="Ganar músculo" sub="Superávit + alto en proteína" />
            <SelectableCard selected={goal === 'mantener'} onClick={() => setGoal('mantener')} title="Mantener peso" sub="Macros balanceados" />
            <SelectableCard selected={goal === 'mejor'} onClick={() => setGoal('mejor')} title="Comer mejor" sub="Sin objetivo numérico — calidad sobre cantidad" />
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <div>
            <h1 style={{
              margin: 0, fontFamily: rootTokens.fontDisplay, fontWeight: 700, fontSize: 26,
              color: rootTokens.deep, letterSpacing: '-0.01em', lineHeight: 1.15,
            }}>Contanos sobre vos</h1>
            <p style={{
              margin: '6px 0 0', fontFamily: rootTokens.fontBody, fontSize: 14,
              color: rootTokens.muted, lineHeight: 1.5,
            }}>Para calcular tu TDEE. Podés cambiarlo después.</p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <RootInput label="Edad" type="number" value={data.edad}
                onChange={(v) => setData((d) => ({ ...d, edad: v }))} suffix="años" />
              <RootInput label="Peso" type="number" value={data.peso}
                onChange={(v) => setData((d) => ({ ...d, peso: v }))} suffix="kg" />
            </div>
            <RootInput label="Altura" type="number" value={data.altura}
              onChange={(v) => setData((d) => ({ ...d, altura: v }))} suffix="cm" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
              <label style={{
                fontFamily: rootTokens.fontBody, fontWeight: 600, fontSize: 11,
                color: rootTokens.muted, letterSpacing: '0.06em', textTransform: 'uppercase',
              }}>Nivel de actividad</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { id: 'sedentaria', label: 'Sedentaria' },
                  { id: 'leve', label: 'Leve' },
                  { id: 'moderada', label: 'Moderada' },
                  { id: 'intensa', label: 'Intensa' },
                ].map(({ id, label }) => {
                  const active = data.activity === id;
                  return (
                    <button key={id} onClick={() => setData((d) => ({ ...d, activity: id }))}
                      style={{
                        flex: '1 1 calc(50% - 3px)',
                        padding: '10px 8px', borderRadius: 9999, cursor: 'pointer',
                        border: active ? 'none' : `0.5px solid ${rootTokens.border}`,
                        background: active ? rootTokens.violet : '#fff',
                        color: active ? '#fff' : rootTokens.text,
                        fontFamily: rootTokens.fontBody, fontSize: 13, fontWeight: 500,
                      }}
                    >{label}</button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      <div style={{ flex: 1, minHeight: 16 }} />
      <RootButton variant="primary" onClick={next} disabled={!canNext()}
        icon={<window.IcArrowRight size={16} color={rootTokens.cream} />}>
        {step === 2 ? 'Empezar a usar Root' : 'Continuar'}
      </RootButton>
    </div>
  );
}

Object.assign(window, { ScreenLogin, ScreenRegister, ScreenOnboarding });
})();
