'use client';

import { createContext, useContext } from 'react';
import { generalDefaults, type GeneralSettings } from '@/lib/settings/model';

const Preferences = createContext(generalDefaults);

export function WorkspacePreferencesProvider({ settings, children }: { settings: GeneralSettings; children: React.ReactNode }) {
  return <Preferences.Provider value={settings}>{children}</Preferences.Provider>;
}

export function useWorkspacePreferences() {
  return useContext(Preferences);
}
