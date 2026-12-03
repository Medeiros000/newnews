import { create } from 'zustand';
import { authService, setAccessToken, userService } from '@/services';

let authInitializationPromise;

export const useUserStore = create((set, get) => ({
  user: null,
  isLoadingUser: true,
  notifications: [],

  initAuth: async () => {
    if (authInitializationPromise) return authInitializationPromise;
    authInitializationPromise = (async () => {
      try {
        const refreshed = await authService.refresh();
        if (!refreshed.success || !refreshed.data?.accessToken) throw new Error('Sessão ausente');
      } catch {
        setAccessToken(null);
        set({ user: null, isLoadingUser: false });
        return;
      }

      try {
        set({ isLoadingUser: true });
        const res = await authService.getMe();
        if (res.success && res.data) set({ user: res.data, isLoadingUser: false });
        else set({ user: null, isLoadingUser: false });
      } catch {
        setAccessToken(null);
        set({ user: null, isLoadingUser: false });
      }
    })();
    try {
      return await authInitializationPromise;
    } finally {
      authInitializationPromise = null;
    }
  },

  login: (authData) => {
    setAccessToken(authData.accessToken);
    set({ user: authData.user || authData, isLoadingUser: false });
  },

  logout: async () => {
    try {
      await authService.logout();
    } catch {}
    setAccessToken(null);
    set({ user: null, notifications: [] });
  },

  updateUserProfile: async (profileData) => {
    const res = await userService.updateProfile(profileData);
    if (res.success && res.data) {
      set((state) => ({
        user: { ...state.user, ...res.data },
      }));
    }
    return res;
  },

  updateUserPreferences: async (prefData) => {
    const res = await userService.updatePreferences(prefData);
    if (res.success && res.data) {
      set((state) => ({
        user: {
          ...state.user,
          preferences: res.data,
        },
      }));
    }
    return res;
  },

  clearUser: () => set({ user: null }),

  dismissNotification: (id) =>
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    })),
}));
