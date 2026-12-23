'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export const meQueryKey = ['me'];

/** Current user (or undefined while loading). 401s redirect via the global handler. */
export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: () => api.get('/auth/me').then((d) => d.user),
    staleTime: 5 * 60_000,
  });
}

function useAuthMutation(path, { redirectTo = '/today' } = {}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (body) => api.post(path, body).then((d) => d.user),
    onSuccess: (user) => {
      queryClient.clear();
      queryClient.setQueryData(meQueryKey, user);
      router.replace(redirectTo);
    },
  });
}

export const useLogin = (opts) => useAuthMutation('/auth/login', opts);
export const useRegister = (opts) => useAuthMutation('/auth/register', opts);

export function useLogout() {
  return useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSettled: () => {
      // Full reload, which also drops everything cached for this user. Clearing the cache
      // here instead would make visible screens refetch, get a 401 and redirect elsewhere.
      window.location.assign('/login');
    },
  });
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.patch('/auth/me', body).then((d) => d.user),
    onSuccess: (user) => queryClient.setQueryData(meQueryKey, user),
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: (body) => api.post('/auth/me/password', body) });
}

/** Browser's IANA timezone, e.g. "Asia/Kolkata". */
export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
