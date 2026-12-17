// Root — App router
(() => {
function RootApp() {
  const {
    ScreenLogin, ScreenRegister, ScreenOnboarding,
    ScreenScanner, ScreenDiario, ScreenRecetas,
    RootBottomNav, rootTokens,
  } = window;

  const [route, setRoute] = React.useState('login');  // login | register | onboarding | main
  const [tab, setTab] = React.useState('scanner');
  const [user, setUser] = React.useState(null);
  const [scanHistory, setScanHistory] = React.useState([]);

  const handleLogin = (email) => {
    setUser({ name: 'Ana', email, conditions: ['Celíaca', 'Diabética T2'] });
    setRoute('main');
    // seed a bit of history
    setScanHistory([
      { id: 's0', name: 'Galletas de arroz integral', verdict: 'ok',
        analysis: '', tags: ['Sin TACC'], macros: { kcal: 120, prot: 3, carbs: 22, fat: 2 } },
      { id: 's1', name: 'Yogur de frutilla 0%', verdict: 'caution',
        analysis: '', tags: ['Azúcar añadida'], macros: { kcal: 95, prot: 4, carbs: 14, fat: 0 } },
    ]);
  };

  const handleRegister = (form) => {
    setUser({ name: form.name || 'Ana', email: form.email, conditions: [] });
    setRoute('onboarding');
  };

  const handleFinishOnboarding = ({ conditions }) => {
    const labels = { celiaca: 'Celíaca', diabetica: 'Diabética T2', lactosa: 'Sin lactosa' };
    setUser((u) => ({ ...u, conditions: conditions.map((c) => labels[c]) }));
    setRoute('main');
    setTab('scanner');
  };

  const saveScan = (r) => setScanHistory((h) => [r, ...h]);

  return (
    <div style={{ position: 'relative', height: '100%', overflow: 'hidden' }}>
      {route === 'login' && (
        <ScreenLogin
          onLogin={handleLogin}
          onGoRegister={() => setRoute('register')}
        />
      )}
      {route === 'register' && (
        <ScreenRegister
          onCreate={handleRegister}
          onBack={() => setRoute('login')}
        />
      )}
      {route === 'onboarding' && (
        <ScreenOnboarding
          onFinish={handleFinishOnboarding}
          onBack={() => setRoute('register')}
        />
      )}
      {route === 'main' && (
        <>
          {tab === 'scanner' && <ScreenScanner user={user} history={scanHistory} onSaveScan={saveScan} />}
          {tab === 'diario'  && <ScreenDiario user={user} scanHistory={scanHistory} onAddManual={() => {}} />}
          {tab === 'recetas' && <ScreenRecetas user={user} />}
          <RootBottomNav active={tab} onChange={setTab} />
        </>
      )}
    </div>
  );
}

Object.assign(window, { RootApp });
})();
