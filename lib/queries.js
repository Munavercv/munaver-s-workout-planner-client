'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { extraFromActivity, resultsFromActivity } from '@/lib/metrics';
import { periodOf, stepPeriod } from '@/lib/analytics';

export const keys = {
  plans: ['plans'],
  plan: (id) => ['plans', id],
  templates: ['templates'],
  day: (date) => ['day', date],
  today: ['day', 'today'],
  history: (from, to) => ['history', from, to],
  // Under 'history', so whatever reloads history reloads this too.
  analytics: (unit, from) => ['history', 'analytics', unit, from],
  stats: ['stats'],
  upcoming: ['upcoming'],
  exercises: ['exercises'],
  mediaConfig: ['media-config'],
  adminUsers: ['admin', 'users'],
  adminInvites: ['admin', 'invites'],
};

// ---------- Plans ----------

export const usePlans = () =>
  useQuery({ queryKey: keys.plans, queryFn: () => api.get('/plans').then((d) => d.plans) });

export const usePlan = (id) =>
  useQuery({
    queryKey: keys.plan(id),
    queryFn: () => api.get(`/plans/${id}`).then((d) => d.plan),
    enabled: !!id,
  });

export const useTemplates = (enabled = true) =>
  useQuery({
    queryKey: keys.templates,
    queryFn: () => api.get('/plans/templates').then((d) => d.templates),
    enabled,
  });

/** Anything that changes which sessions are scheduled invalidates day/history views too. */
function useInvalidateSchedule() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.plans }),
      qc.invalidateQueries({ queryKey: keys.templates }),
      qc.invalidateQueries({ queryKey: ['day'] }),
      qc.invalidateQueries({ queryKey: ['history'] }),
      qc.invalidateQueries({ queryKey: keys.stats }),
      qc.invalidateQueries({ queryKey: keys.upcoming }),
    ]);
}

export function usePlanMutation(fn) {
  const invalidate = useInvalidateSchedule();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      if (data?.plan) qc.setQueryData(keys.plan(data.plan.id), data.plan);
      return invalidate();
    },
  });
}

export const useCreatePlan = () => usePlanMutation((body) => api.post('/plans', body));
export const useSavePlan = (id) => usePlanMutation((body) => api.put(`/plans/${id}`, body));
export const useDeletePlan = () => usePlanMutation((id) => api.del(`/plans/${id}`));
export const useActivatePlan = () => usePlanMutation((id) => api.post(`/plans/${id}/activate`));
export const useDeactivatePlan = () => usePlanMutation((id) => api.post(`/plans/${id}/deactivate`));
export const useDuplicatePlan = () => usePlanMutation((id) => api.post(`/plans/${id}/duplicate`));
export const useCopyTemplate = () =>
  usePlanMutation((id) => api.post(`/plans/templates/${id}/copy`));

// ---------- Days & logging ----------

export const useToday = () =>
  useQuery({ queryKey: keys.today, queryFn: () => api.get('/today').then((d) => d.day) });

export const useDay = (date) =>
  useQuery({
    queryKey: keys.day(date),
    queryFn: () => api.get(`/days/${date}`).then((d) => d.day),
    enabled: !!date,
  });

/**
 * Update a session log with an optimistic update, so ticking feels instant.
 * `queryKey` is the day query being displayed (today or a specific date).
 */
export function useUpdateLog(queryKey) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ date, sessionId, ...body }) =>
      api.put(`/logs/${date}/${sessionId}`, body).then((d) => d.day),
    onMutate: async ({ sessionId, ...body }) => {
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData(queryKey);
      if (previous) {
        qc.setQueryData(queryKey, {
          ...previous,
          sessions: previous.sessions.map((s) =>
            s._id !== sessionId
              ? s
              : {
                  ...s,
                  log: {
                    completed: false,
                    itemsDone: [],
                    notes: '',
                    rating: null,
                    ...s.log,
                    ...body,
                    ...(body.completed ? { completedAt: new Date().toISOString() } : {}),
                  },
                },
          ),
        });
      }
      return { previous };
    },
    onError: (err, vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKey, ctx.previous);
    },
    onSuccess: (day) => {
      qc.setQueryData(queryKey, day);
      qc.setQueryData(keys.day(day.date), day);
      if (day.isToday) qc.setQueryData(keys.today, day);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['history'] });
      qc.invalidateQueries({ queryKey: keys.stats });
      qc.invalidateQueries({ queryKey: keys.exercises }); // times done
    },
  });
}

/** Reload everything that depends on what was done or planned on a day. */
function useInvalidateDays() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [['day'], ['history'], keys.stats, keys.upcoming, keys.exercises].map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
}

/** Bulk import. `refresh` once at the end, rather than after every activity. */
export function useBulkImport() {
  const refresh = useInvalidateDays();
  return {
    preview: (activities) => api.post('/imports/preview', { activities }),
    /** `session` is the planned or finished session to save to; without one it's an extra workout. */
    save: ({ date, session, type, activity }) => {
      if (!session) return api.post(`/logs/${date}/extra`, extraFromActivity(activity, type));
      // A finished session keeps the results that were typed in.
      const body = session.log?.completed ? { activity } : resultsFromActivity(session, activity);
      return api.put(`/logs/${date}/${session._id}`, body);
    },
    refresh,
  };
}

/** One-off changes to a day: skip, move, breaks and extra workouts. */
export function useDayMutations() {
  const onSuccess = useInvalidateDays();
  const change = useMutation({
    mutationFn: ({ date, sessionId, ...body }) => api.put(`/changes/${date}/${sessionId}`, body),
    onSuccess,
  });
  const undoChange = useMutation({
    mutationFn: ({ date, sessionId }) => api.del(`/changes/${date}/${sessionId}`),
    onSuccess,
  });
  const startBreak = useMutation({ mutationFn: (body) => api.post('/breaks', body), onSuccess });
  const endBreak = useMutation({ mutationFn: (id) => api.post(`/breaks/${id}/end`), onSuccess });
  const removeBreak = useMutation({ mutationFn: (id) => api.del(`/breaks/${id}`), onSuccess });
  const addExtra = useMutation({
    mutationFn: ({ date, ...body }) => api.post(`/logs/${date}/extra`, body),
    onSuccess,
  });
  const removeExtra = useMutation({
    mutationFn: ({ date, sessionId }) => api.del(`/logs/${date}/${sessionId}`),
    onSuccess,
  });
  return { change, undoChange, startBreak, endBreak, removeBreak, addExtra, removeExtra };
}

/** The next day (within a week) with something planned: `{ date, sessions }` or null. */
export const useUpcoming = () =>
  useQuery({ queryKey: keys.upcoming, queryFn: () => api.get('/upcoming').then((d) => d.next) });

export const useHistory = (from, to) =>
  useQuery({
    queryKey: keys.history(from, to),
    queryFn: () => api.get(`/history?from=${from}&to=${to}`).then((d) => d.days),
    enabled: !!from && !!to,
    placeholderData: (prev) => prev,
  });

/**
 * Finished workouts in the week, month or year containing `date`, and in the one before.
 * The result says which period it's for, as the last one stays while another loads.
 */
export function useAnalytics(unit, date) {
  const period = periodOf(unit, date);
  const load = ({ from, to }) => api.get(`/analytics?from=${from}&to=${to}`);
  return useQuery({
    queryKey: keys.analytics(unit, period.from),
    queryFn: async () => {
      const [current, before] = await Promise.all([
        load(period),
        load(periodOf(unit, stepPeriod(unit, period.from, -1))),
      ]);
      return { ...current, unit, period, before: before.workouts };
    },
    placeholderData: (prev) => prev,
  });
}

export const useStats = () =>
  useQuery({ queryKey: keys.stats, queryFn: () => api.get('/stats').then((d) => d.stats) });

// ---------- Exercise library ----------

export const useExercises = () =>
  useQuery({
    queryKey: keys.exercises,
    queryFn: () => api.get('/exercises').then((d) => d.exercises),
  });

export const useMediaConfig = () =>
  useQuery({
    queryKey: keys.mediaConfig,
    queryFn: () => api.get('/media/config'),
    staleTime: Infinity,
  });

function useExerciseMutation(fn) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.exercises }),
        qc.invalidateQueries({ queryKey: ['day'] }), // demo videos shown on Today
      ]),
  });
}

export const useCreateExercise = () =>
  useExerciseMutation((body) => api.post('/exercises', body).then((d) => d.exercise));
export const useUpdateExercise = () =>
  useExerciseMutation(({ id, ...body }) => api.put(`/exercises/${id}`, body).then((d) => d.exercise));
export const useDeleteExercise = () => useExerciseMutation((id) => api.del(`/exercises/${id}`));
export const useCopyExercise = () =>
  useExerciseMutation((id) => api.post(`/exercises/${id}/copy`).then((d) => d.exercise));

// ---------- Admin ----------

export const useAdminUsers = () =>
  useQuery({ queryKey: keys.adminUsers, queryFn: () => api.get('/admin/users').then((d) => d.users) });

export const useAdminInvites = () =>
  useQuery({
    queryKey: keys.adminInvites,
    queryFn: () => api.get('/admin/invites').then((d) => d.invites),
  });

function useAdminMutation(fn, key) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: key }) });
}

export const useUpdateUser = () =>
  useAdminMutation(({ id, ...body }) => api.patch(`/admin/users/${id}`, body), keys.adminUsers);
export const useDeleteUser = () =>
  useAdminMutation((id) => api.del(`/admin/users/${id}`), keys.adminUsers);
export const useResetPassword = () =>
  useAdminMutation((id) => api.post(`/admin/users/${id}/reset-password`).then((d) => d.password), keys.adminUsers);
export const useCreateInvite = () =>
  useAdminMutation((body) => api.post('/admin/invites', body).then((d) => d.invite), keys.adminInvites);
export const useDeleteInvite = () =>
  useAdminMutation((id) => api.del(`/admin/invites/${id}`), keys.adminInvites);
