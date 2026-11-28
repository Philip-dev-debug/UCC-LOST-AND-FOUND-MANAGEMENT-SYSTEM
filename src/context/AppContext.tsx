import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Claim, ClaimStatus, Item, ItemStatus, ReportType, User } from '../data/mockData';

export interface ReportDraft {
  title: string;
  category: string;
  location: string;
  description: string;
  type: ReportType;
  imageUri?: string;
  reward?: string;
}

interface AppContextValue {
  currentUser: User | null;
  items: Item[];
  claims: Claim[];
  isLoading: boolean;
  loadError: string;
  retryLoad: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  submitReport: (draft: ReportDraft) => Promise<void>;
  submitClaim: (itemId: string, message: string) => Promise<void>;
  moderateClaim: (claimId: string, status: Extract<ClaimStatus, 'approved' | 'rejected'>) => Promise<void>;
  updateItemStatus: (itemId: string, status: ItemStatus) => Promise<void>;
  deleteResolvedItem: (itemId: string) => Promise<void>;
}

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });
  if (response.status === 204) return undefined as T;

  const result: unknown = await response.json();
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'error' in result &&
      typeof result.error === 'string'
      ? result.error
      : 'The request could not be completed.';
    throw new ApiError(message, response.status);
  }
  return result as T;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const refreshWorkspace = async (includeClaims = true) => {
    const [nextItems, nextClaims] = await Promise.all([
      apiRequest<Item[]>('/api/items'),
      includeClaims ? apiRequest<Claim[]>('/api/claims') : Promise.resolve<Claim[]>([])
    ]);
    setItems(nextItems);
    setClaims(nextClaims);
  };

  const retryLoad = async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const user = await apiRequest<User>('/api/auth/me');
      setCurrentUser(user);
      await refreshWorkspace();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setCurrentUser(null);
        try {
          await refreshWorkspace(false);
        } catch (publicReportsError) {
          setLoadError(
            publicReportsError instanceof Error
              ? publicReportsError.message
              : 'Reports could not be loaded.'
          );
        }
      } else {
        setLoadError(error instanceof Error ? error.message : 'The application could not connect to the API.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void retryLoad();
  }, []);

  useEffect(() => {
    let refreshInProgress = false;
    const refreshWhenVisible = async () => {
      if (document.visibilityState !== 'visible' || refreshInProgress) return;
      refreshInProgress = true;
      try {
        await refreshWorkspace(currentUser !== null);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          setCurrentUser(null);
          try {
            await refreshWorkspace(false);
          } catch (publicReportsError) {
            console.error('Could not refresh public reports:', publicReportsError);
          }
        } else {
          console.error('Could not refresh shared reports:', error);
        }
      } finally {
        refreshInProgress = false;
      }
    };

    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [currentUser]);

  const signIn = async (email: string, password: string) => {
    const user = await apiRequest<User>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    setCurrentUser(user);
    await refreshWorkspace();
  };

  const register = async (fullName: string, email: string, password: string) => {
    const user = await apiRequest<User>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password })
    });
    setCurrentUser(user);
    await refreshWorkspace();
  };

  const signOut = async () => {
    await apiRequest<void>('/api/auth/logout', { method: 'POST' });
    setCurrentUser(null);
    await refreshWorkspace(false);
  };

  const submitReport = async (draft: ReportDraft) => {
    await apiRequest<Item>('/api/items', {
      method: 'POST',
      body: JSON.stringify(draft)
    });
    await refreshWorkspace();
  };

  const submitClaim = async (itemId: string, message: string) => {
    await apiRequest<Claim>(`/api/items/${encodeURIComponent(itemId)}/claims`, {
      method: 'POST',
      body: JSON.stringify({ message })
    });
    await refreshWorkspace();
  };

  const moderateClaim = async (
    claimId: string,
    status: Extract<ClaimStatus, 'approved' | 'rejected'>
  ) => {
    await apiRequest(`/api/admin/claims/${encodeURIComponent(claimId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    await refreshWorkspace();
  };

  const updateItemStatus = async (itemId: string, status: ItemStatus) => {
    await apiRequest<Item>(`/api/admin/items/${encodeURIComponent(itemId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    await refreshWorkspace();
  };

  const deleteResolvedItem = async (itemId: string) => {
    await apiRequest<void>(`/api/admin/items/${encodeURIComponent(itemId)}`, {
      method: 'DELETE'
    });
    await refreshWorkspace();
  };

  const value = useMemo<AppContextValue>(
    () => ({
      currentUser,
      items,
      claims,
      isLoading,
      loadError,
      retryLoad,
      signIn,
      register,
      signOut,
      submitReport,
      submitClaim,
      moderateClaim,
      updateItemStatus,
      deleteResolvedItem
    }),
    [currentUser, items, claims, isLoading, loadError]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within AppProvider');
  }
  return context;
}
