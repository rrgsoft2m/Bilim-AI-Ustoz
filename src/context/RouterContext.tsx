import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';

interface RouterValue {
  pathname: string;
  search: string;
  navigate: (to: string, replace?: boolean) => void;
}

const RouterContext = createContext<RouterValue | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  });

  useEffect(() => {
    const onPop = () => {
      setLoc({ pathname: window.location.pathname || '/', search: window.location.search || '' });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string, replace = false) => {
    if (to.startsWith('#')) {
      const el = document.querySelector(to);
      el?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (replace) {
      window.history.replaceState({}, '', to);
    } else {
      window.history.pushState({}, '', to);
    }
    const url = new URL(to, window.location.origin);
    setLoc({ pathname: url.pathname, search: url.search });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <RouterContext.Provider value={{ pathname: loc.pathname, search: loc.search, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used within RouterProvider');
  return ctx;
}
