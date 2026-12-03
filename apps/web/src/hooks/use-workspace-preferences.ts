'use client';

import { useState, useEffect, useCallback } from 'react';
import type { MobileWorkspaceTab } from '@/components/layout/workspace-layout';

const PREFERENCES_STORAGE_KEY = 'texly:workspace-preferences:v1';

export interface WorkspacePreferences {
  isSidebarCollapsed: boolean;
  isPdfCollapsed: boolean;
  isAiExpanded: boolean;
  sidebarTab: 'files' | 'chats';
  mobileTab: MobileWorkspaceTab;
  lastProjectId: string | null;
}

const DEFAULT_PREFERENCES: WorkspacePreferences = {
  isSidebarCollapsed: false,
  isPdfCollapsed: false,
  isAiExpanded: false,
  sidebarTab: 'files',
  mobileTab: 'editor',
  lastProjectId: null,
};

function validatePreferences(raw: unknown): WorkspacePreferences {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_PREFERENCES;
  }

  const obj = raw as Partial<WorkspacePreferences>;

  return {
    isSidebarCollapsed:
      typeof obj.isSidebarCollapsed === 'boolean' ? obj.isSidebarCollapsed : false,
    isPdfCollapsed: typeof obj.isPdfCollapsed === 'boolean' ? obj.isPdfCollapsed : false,
    isAiExpanded: typeof obj.isAiExpanded === 'boolean' ? obj.isAiExpanded : false,
    sidebarTab: obj.sidebarTab === 'chats' ? 'chats' : 'files',
    mobileTab:
      obj.mobileTab === 'files' ||
      obj.mobileTab === 'editor' ||
      obj.mobileTab === 'ai' ||
      obj.mobileTab === 'pdf'
        ? obj.mobileTab
        : 'editor',
    lastProjectId: typeof obj.lastProjectId === 'string' ? obj.lastProjectId : null,
  };
}

export function useWorkspacePreferences() {
  const [preferences, setPreferences] = useState<WorkspacePreferences>(DEFAULT_PREFERENCES);
  const [isHydrated, setIsHydrated] = useState(false);

  // Load from localStorage on client mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(PREFERENCES_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        setPreferences(validatePreferences(parsed));
      }
    } catch {
      // Fallback to defaults on corrupted localStorage
      setPreferences(DEFAULT_PREFERENCES);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Save partial preference update
  const updatePreference = useCallback(
    <K extends keyof WorkspacePreferences>(key: K, value: WorkspacePreferences[K]) => {
      setPreferences((prev) => {
        if (prev[key] === value) {
          return prev;
        }
        const next = { ...prev, [key]: value };
        try {
          localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota / private browsing errors
        }
        return next;
      });
    },
    [],
  );

  const setSidebarCollapsed = useCallback(
    (val: boolean) => updatePreference('isSidebarCollapsed', val),
    [updatePreference],
  );
  const setPdfCollapsed = useCallback(
    (val: boolean) => updatePreference('isPdfCollapsed', val),
    [updatePreference],
  );
  const setAiExpanded = useCallback(
    (val: boolean) => updatePreference('isAiExpanded', val),
    [updatePreference],
  );
  const setSidebarTab = useCallback(
    (val: 'files' | 'chats') => updatePreference('sidebarTab', val),
    [updatePreference],
  );
  const setMobileTab = useCallback(
    (val: MobileWorkspaceTab) => updatePreference('mobileTab', val),
    [updatePreference],
  );
  const setLastProjectId = useCallback(
    (val: string | null) => updatePreference('lastProjectId', val),
    [updatePreference],
  );

  return {
    preferences,
    isHydrated,
    setSidebarCollapsed,
    setPdfCollapsed,
    setAiExpanded,
    setSidebarTab,
    setMobileTab,
    setLastProjectId,
  };
}
