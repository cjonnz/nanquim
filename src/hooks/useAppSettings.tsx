import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppSettings } from '../types';
import { yomiFirestore } from '../services/yomiFirestore';

interface AppSettingsContextValue {
  settings: AppSettings;
  loaded: boolean;
  setSettings: (next: AppSettings) => void;
  refreshSettings: () => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettings = {
  id: 'platform',
  maintenance_mode: false,
  allow_new_registrations: true,
  adSenseReady: false,
  offline_downloads_enabled: false,
  comments_enabled: true,
  institutional_notice: '',
  updated_at: new Date(0).toISOString(),
};

const AppSettingsContext = createContext<AppSettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  setSettings: () => {},
  refreshSettings: async () => {},
});

export const AppSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettingsState] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const refreshSettings = useCallback(async () => {
    const next = await yomiFirestore.getAppSettings();
    setSettingsState(next);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  const setSettings = useCallback((next: AppSettings) => {
    setSettingsState(next);
    setLoaded(true);
  }, []);

  return (
    <AppSettingsContext.Provider value={{ settings, loaded, setSettings, refreshSettings }}>
      {children}
    </AppSettingsContext.Provider>
  );
};

export function useAppSettings(): AppSettingsContextValue {
  return useContext(AppSettingsContext);
}
