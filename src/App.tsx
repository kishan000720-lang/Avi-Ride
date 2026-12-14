import React, { Component, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  CustomerAppPreview,
  FirebaseConfigModal,
  type RiderSubView,
} from './components/CustomerAppPreview';
import { SearchAgentDesk } from './components/SearchAgentDesk';
import {
  AndroidProjectExplorerView,
  CryptoSecurityLabView,
} from './components/CryptoAndCodeViews';
import { AviChatbotWidget } from './components/AviChatbotWidget';
import {
  initFirebaseClients,
  type FirebaseClients,
  type FirebaseRuntimeConfig,
} from './lib/firebaseClient';
import { getAppStrings, type AppLang } from './lib/i18n';

type AppTab = 'ride' | 'trips' | 'safety' | 'ai' | 'android' | 'profile';

interface StatusResponse {
  hasGemini: boolean;
  hasFirebaseConfig: boolean;
  firebaseConfig: FirebaseRuntimeConfig | null;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected application error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
          <div className="max-w-md rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
            <h1 className="text-xl font-semibold text-stone-900">Something went wrong</h1>
            <p className="text-sm text-stone-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-[#C81E32] px-4 py-2 text-xs font-semibold text-white"
            >
              Reload Avi Ride
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('ride');
  const [riderSubView, setRiderSubView] = useState<RiderSubView>('ride');
  const [lang, setLang] = useState<AppLang>(() => {
    try {
      return window.localStorage.getItem('avi_ride_lang') === 'ne' ? 'ne' : 'en';
    } catch {
      return 'en';
    }
  });
  const [hasGemini, setHasGemini] = useState(false);
  const [serverFirebaseConfig, setServerFirebaseConfig] =
    useState<FirebaseRuntimeConfig | null>(null);
  const [firebaseClients, setFirebaseClients] = useState<FirebaseClients | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [firebaseModalOpen, setFirebaseModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [rideContext, setRideContext] = useState('');

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const t = getAppStrings(lang);

  const handleLanguageChange = useCallback((next: AppLang) => {
    setLang(next);
    try {
      window.localStorage.setItem('avi_ride_lang', next);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const refreshFirebase = useCallback(async (serverCfg: FirebaseRuntimeConfig | null) => {
    try {
      const clients = await initFirebaseClients(serverCfg);
      setFirebaseClients(clients);
    } catch (err) {
      console.error('Firebase initialization failed:', err);
      setFirebaseClients(null);
    }
  }, []);

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((data: StatusResponse) => {
        setHasGemini(Boolean(data.hasGemini));
        setServerFirebaseConfig(data.firebaseConfig ?? null);
        void refreshFirebase(data.firebaseConfig ?? null);
      })
      .catch(() => {
        void refreshFirebase(null);
      });
  }, [refreshFirebase]);

  useEffect(() => {
    if (!firebaseClients) {
      setSignedInEmail(null);
      return;
    }
    const unsub = onAuthStateChanged(firebaseClients.auth, (user) => {
      setSignedInEmail(user?.email ?? null);
    });
    return () => unsub();
  }, [firebaseClients]);

  const handleNavClick = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab === 'ride') setRiderSubView('ride');
    if (tab === 'trips') setRiderSubView('trips');
    if (tab === 'profile') setRiderSubView('profile');
  };

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'ride', label: t.nav.ride },
    { id: 'trips', label: t.nav.trips },
    { id: 'profile', label: t.nav.account },
    { id: 'safety', label: t.nav.safety },
    { id: 'ai', label: t.nav.ai },
    { id: 'android', label: t.nav.android },
  ];

  return (
    <AppErrorBoundary>
      <div className="min-h-screen bg-[#FAF9F7] text-[#111827] flex flex-col">
        {/* Clean Consumer Uber / inDrive Top Bar */}
        <header className="sticky top-0 z-30 border-b border-stone-200 bg-white">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleNavClick('ride')}
              className="flex items-baseline gap-2 shrink-0"
            >
              <span className="text-2xl font-bold tracking-tight text-stone-900 font-['Fraunces']">
                Avi <span className="text-[#C81E32]">Ride</span>
              </span>
              <span className="hidden sm:inline text-xs font-medium text-stone-500">
                {t.brandSubtitle}
              </span>
            </button>

            <nav aria-label="Primary navigation" className="flex items-center gap-1 overflow-x-auto">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === item.id ||
                    (item.id === 'ride' && activeTab === 'ride' && riderSubView === 'tracking')
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              {/* English / नेपाली Language Switcher */}
              <div
                className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5"
                role="group"
                aria-label="Language switcher"
              >
                <button
                  type="button"
                  onClick={() => handleLanguageChange('en')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                    lang === 'en' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleLanguageChange('ne')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                    lang === 'ne' ? 'bg-[#C81E32] text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  नेपाली
                </button>
              </div>

              {signedInEmail ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('profile')}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-stone-100 text-stone-900 hover:bg-stone-200 whitespace-nowrap"
                >
                  {signedInEmail.split('@')[0]}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-stone-900 text-white hover:bg-[#C81E32] transition-colors whitespace-nowrap"
                >
                  {t.nav.signIn}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFirebaseModalOpen(true)}
                className="hidden lg:inline-flex px-3 py-2 rounded-lg text-xs font-medium border border-stone-200 text-stone-700 hover:bg-stone-50 whitespace-nowrap"
              >
                {firebaseClients ? t.nav.firebaseReady : t.nav.firebaseSetup}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 pb-16">
          {(activeTab === 'ride' || activeTab === 'trips' || activeTab === 'profile') && (
            <CustomerAppPreview
              firebaseClients={firebaseClients}
              mapsApiKey={mapsApiKey}
              activeSubView={riderSubView}
              onSubViewChange={(v) => {
                setRiderSubView(v);
                if (v === 'trips') setActiveTab('trips');
                else if (v === 'profile') setActiveTab('profile');
                else setActiveTab('ride');
              }}
              onOpenFirebaseModal={() => setFirebaseModalOpen(true)}
              onRideContextChange={setRideContext}
              authModalOpen={authModalOpen}
              onCloseAuthModal={() => setAuthModalOpen(false)}
              onOpenAuthModal={() => setAuthModalOpen(true)}
              lang={lang}
              onLangChange={handleLanguageChange}
            />
          )}
          {activeTab === 'safety' && <CryptoSecurityLabView />}
          {activeTab === 'ai' && <SearchAgentDesk hasGemini={hasGemini} />}
          {activeTab === 'android' && <AndroidProjectExplorerView />}
        </main>

        <FirebaseConfigModal
          open={firebaseModalOpen}
          onClose={() => setFirebaseModalOpen(false)}
          onConfigured={() => void refreshFirebase(serverFirebaseConfig)}
        />

        <AviChatbotWidget hasGemini={hasGemini} rideContext={rideContext} lang={lang} />
      </div>
    </AppErrorBoundary>
  );
}
