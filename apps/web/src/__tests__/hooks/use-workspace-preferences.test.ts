import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { useWorkspacePreferences } from '@/hooks/use-workspace-preferences';

describe('useWorkspacePreferences Hook', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('initializes with default preferences when localStorage is empty', () => {
    const { result } = renderHook(() => useWorkspacePreferences());

    expect(result.current.preferences).toEqual({
      isSidebarCollapsed: false,
      isPdfCollapsed: false,
      isAiExpanded: false,
      sidebarTab: 'files',
      mobileTab: 'editor',
      lastProjectId: null,
    });
  });

  it('updates and persists preferences to localStorage', () => {
    const { result } = renderHook(() => useWorkspacePreferences());

    act(() => {
      result.current.setSidebarCollapsed(true);
      result.current.setSidebarTab('chats');
      result.current.setLastProjectId('p-100');
    });

    expect(result.current.preferences.isSidebarCollapsed).toBe(true);
    expect(result.current.preferences.sidebarTab).toBe('chats');
    expect(result.current.preferences.lastProjectId).toBe('p-100');

    const stored = JSON.parse(localStorage.getItem('texly:workspace-preferences:v1')!);
    expect(stored.isSidebarCollapsed).toBe(true);
    expect(stored.sidebarTab).toBe('chats');
    expect(stored.lastProjectId).toBe('p-100');
  });

  it('falls back to defaults when localStorage contains corrupted JSON', () => {
    localStorage.setItem('texly:workspace-preferences:v1', 'corrupted-invalid-json{');

    const { result } = renderHook(() => useWorkspacePreferences());

    expect(result.current.preferences.sidebarTab).toBe('files');
    expect(result.current.preferences.isSidebarCollapsed).toBe(false);
  });

  it('validates partial/malformed stored values against schema', () => {
    localStorage.setItem(
      'texly:workspace-preferences:v1',
      JSON.stringify({
        isSidebarCollapsed: 'not-a-boolean',
        sidebarTab: 'invalid-tab',
        mobileTab: 'unknown',
        lastProjectId: 12345,
      }),
    );

    const { result } = renderHook(() => useWorkspacePreferences());

    expect(result.current.preferences.isSidebarCollapsed).toBe(false);
    expect(result.current.preferences.sidebarTab).toBe('files');
    expect(result.current.preferences.mobileTab).toBe('editor');
    expect(result.current.preferences.lastProjectId).toBeNull();
  });
});

