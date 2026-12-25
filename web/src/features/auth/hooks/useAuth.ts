import { useCallback, useEffect, useMemo } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";

import { isApiError } from "@/shared/api";
import { authApi } from "@/features/auth/api/authApi";
import { useTokenRefresh } from "@/shared/sync/useTokenRefresh";
import { useAuthStore } from "@/features/auth/stores/auth";
import { useReactivationNoticeStore } from "@/features/auth/stores/reactivationNotice";
import { useLogoutCleanup } from "@/shared/hooks/useLogoutCleanup";
import type { ApiError } from "@/shared/types/http";
import type {
  AccountDeletionResult,
  AuthResponse,
  AppleAuthPayload,
  DeleteAccountPayload,
  GoogleAuthPayload,
  LoginPayload,
  RegisterPayload,
  SetPasswordPayload,
  User,
} from "@/features/auth/types/auth";

export const ME_QUERY_KEY = ["auth", "me"] as const;

export interface UseAuthResult {
  isLogged: boolean;
  user: User | null;
  isLoadingUser: boolean;
  login: (payload: LoginPayload) => Promise<AuthResponse>;
  googleLogin: (payload: GoogleAuthPayload) => Promise<AuthResponse>;
  appleLogin: (payload: AppleAuthPayload) => Promise<AuthResponse>;
  register: (payload: RegisterPayload) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  setPassword: (payload: SetPasswordPayload) => Promise<User>;
  deleteAccount: (
    payload: DeleteAccountPayload,
  ) => Promise<AccountDeletionResult>;
  loginMutation: UseMutationResult<AuthResponse, ApiError, LoginPayload>;
  googleMutation: UseMutationResult<AuthResponse, ApiError, GoogleAuthPayload>;
  appleMutation: UseMutationResult<AuthResponse, ApiError, AppleAuthPayload>;
  registerMutation: UseMutationResult<AuthResponse, ApiError, RegisterPayload>;
  logoutMutation: UseMutationResult<void, ApiError, void>;
  setPasswordMutation: UseMutationResult<User, ApiError, SetPasswordPayload>;
  deleteAccountMutation: UseMutationResult<
    AccountDeletionResult,
    ApiError,
    DeleteAccountPayload
  >;
  isPending: boolean;
  error: ApiError | null;
}

export function useAuth(): UseAuthResult {
  const queryClient = useQueryClient();

  const user = useAuthStore((s) => s.user);
  const access = useAuthStore((s) => s.access);
  const setSession = useAuthStore((s) => s.setSession);
  const setUser = useAuthStore((s) => s.setUser);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const logoutCleanup = useLogoutCleanup();

  const isLogged = Boolean(access && user);

  /* ── /auth/me — validates token + hydrates user on boot ───── */
  const meQuery = useQuery<User, ApiError>({
    queryKey: ME_QUERY_KEY,
    queryFn: () => authApi.me(),
    enabled: Boolean(access),
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, err) => {
      if (isApiError(err) && (err.status === 401 || err.status === 403))
        return false;
      return failureCount < 1;
    },
  });

  useEffect(() => {
    if (meQuery.data) {
      setUser(meQuery.data);
    }
  }, [meQuery.data, setUser]);

  useEffect(() => {
    const err = meQuery.error;
    if (err && isApiError(err) && (err.status === 401 || err.status === 403)) {
      clearAuth();
    }
  }, [meQuery.error, clearAuth]);

  /* ── Proactive refresh (scheduled, before expiry) ─────────── */
  useTokenRefresh();

  const startSession = useCallback(
    (res: AuthResponse) => {
      setSession(res);
      queryClient.setQueryData(ME_QUERY_KEY, res.user);
      if (res.accountReactivated) useReactivationNoticeStore.getState().show();
    },
    [queryClient, setSession],
  );

  /* ── Mutations ────────────────────────────────────────────── */
  const loginMutation = useMutation<AuthResponse, ApiError, LoginPayload>({
    mutationFn: (payload) => authApi.login(payload),
    onSuccess: startSession,
  });

  const googleMutation = useMutation<AuthResponse, ApiError, GoogleAuthPayload>(
    {
      mutationFn: (payload) => authApi.google(payload),
      onSuccess: startSession,
    },
  );

  const appleMutation = useMutation<AuthResponse, ApiError, AppleAuthPayload>({
    mutationFn: (payload) => authApi.apple(payload),
    onSuccess: startSession,
  });

  const registerMutation = useMutation<AuthResponse, ApiError, RegisterPayload>(
    {
      mutationFn: (payload) => authApi.register(payload),
      onSuccess: startSession,
    },
  );

  /** Drop every trace of the session on this device (no server call). */
  const endLocalSession = useCallback(() => {
    clearAuth();
    useReactivationNoticeStore.getState().dismiss();
    void logoutCleanup();
    queryClient.removeQueries({ queryKey: ME_QUERY_KEY });
    queryClient.removeQueries({ queryKey: ["subscription"] });
  }, [clearAuth, logoutCleanup, queryClient]);

  const setPasswordMutation = useMutation<User, ApiError, SetPasswordPayload>({
    mutationFn: (payload) => authApi.setPassword(payload),
    onSuccess: (updated) => {
      setUser(updated);
      queryClient.setQueryData(ME_QUERY_KEY, updated);
    },
  });

  // The backend blacklists every refresh token when it schedules the
  // deletion, so there is nothing to log out from: just clear locally.
  const deleteAccountMutation = useMutation<
    AccountDeletionResult,
    ApiError,
    DeleteAccountPayload
  >({
    mutationFn: (payload) => authApi.deleteAccount(payload),
    onSuccess: () => endLocalSession(),
  });

  const logoutMutation = useMutation<void, ApiError, void>({
    mutationFn: async () => {
      const r = useAuthStore.getState().refresh;
      if (r) {
        try {
          await authApi.logout({ refresh: r });
        } catch {
          /* swallow — clear local state regardless */
        }
      }
    },
    onSettled: () => endLocalSession(),
  });

  const login = useCallback(
    (payload: LoginPayload) => loginMutation.mutateAsync(payload),
    [loginMutation],
  );
  const register = useCallback(
    (payload: RegisterPayload) => registerMutation.mutateAsync(payload),
    [registerMutation],
  );
  const googleLogin = useCallback(
    (payload: GoogleAuthPayload) => googleMutation.mutateAsync(payload),
    [googleMutation],
  );
  const appleLogin = useCallback(
    (payload: AppleAuthPayload) => appleMutation.mutateAsync(payload),
    [appleMutation],
  );
  const logout = useCallback(
    () => logoutMutation.mutateAsync(),
    [logoutMutation],
  );
  const setPassword = useCallback(
    (payload: SetPasswordPayload) => setPasswordMutation.mutateAsync(payload),
    [setPasswordMutation],
  );
  const deleteAccount = useCallback(
    (payload: DeleteAccountPayload) =>
      deleteAccountMutation.mutateAsync(payload),
    [deleteAccountMutation],
  );

  const isPending =
    loginMutation.isPending ||
    googleMutation.isPending ||
    appleMutation.isPending ||
    registerMutation.isPending ||
    logoutMutation.isPending;

  const error: ApiError | null =
    loginMutation.error ??
    googleMutation.error ??
    appleMutation.error ??
    registerMutation.error ??
    logoutMutation.error ??
    null;

  return useMemo<UseAuthResult>(
    () => ({
      isLogged,
      user,
      isLoadingUser: meQuery.isLoading,
      login,
      googleLogin,
      appleLogin,
      register,
      logout,
      setPassword,
      deleteAccount,
      loginMutation,
      googleMutation,
      appleMutation,
      registerMutation,
      logoutMutation,
      setPasswordMutation,
      deleteAccountMutation,
      isPending,
      error,
    }),
    [
      isLogged,
      user,
      meQuery.isLoading,
      login,
      googleLogin,
      appleLogin,
      register,
      logout,
      setPassword,
      deleteAccount,
      loginMutation,
      googleMutation,
      appleMutation,
      registerMutation,
      logoutMutation,
      setPasswordMutation,
      deleteAccountMutation,
      isPending,
      error,
    ],
  );
}
