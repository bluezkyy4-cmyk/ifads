import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const CffAlertSurfaceContext = createContext(null);

export function CffAlertSurfaceProvider({ children }) {
  const [hubSurface, setHubSurface] = useState(null);
  const [dualSurface, setDualSurface] = useState(null);

  const registerHubSurface = useCallback((surface) => {
    setHubSurface(surface || null);
    return () => {
      setHubSurface((current) => (
        current?.registrationId === surface?.registrationId ? null : current
      ));
    };
  }, []);

  const registerDualSurface = useCallback((surface) => {
    setDualSurface(surface || null);
    return () => {
      setDualSurface((current) => (
        current?.registrationId === surface?.registrationId ? null : current
      ));
    };
  }, []);

  const value = useMemo(() => ({
    hubSurface,
    dualSurface,
    registerHubSurface,
    registerDualSurface,
  }), [dualSurface, hubSurface, registerDualSurface, registerHubSurface]);
  return <CffAlertSurfaceContext.Provider value={value}>{children}</CffAlertSurfaceContext.Provider>;
}

export function useCffAlertSurface() {
  return useContext(CffAlertSurfaceContext) || {
    hubSurface: null,
    dualSurface: null,
    registerHubSurface: () => () => {},
    registerDualSurface: () => () => {},
  };
}
