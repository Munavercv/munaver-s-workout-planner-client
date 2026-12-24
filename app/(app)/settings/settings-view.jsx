'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { ChevronRight, Loader2, LogOut, Monitor, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import { PRESET_SESSION_TYPES } from '@/lib/session-types';
import { LevelBar } from '@/components/progress-strip';
import { SessionTypeBadge } from '@/components/session-type-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { FormField, fieldClass, applyServerErrors } from '@/components/form-field';
import { NativeSelect } from '@/components/native-select';
import { hasProgress } from '@/lib/game';
import { useStats } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { browserTimezone, useChangePassword, useLogout, useMe, useUpdateMe } from '@/lib/auth';

function Section({ title, description, children }) {
  return (
    <section className="grid grid-cols-1 gap-4 border-b py-6 last:border-b-0 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  timezone: z.string().min(1),
});

function ProfileForm({ user }) {
  const updateMe = useUpdateMe();
  const timezones = useMemo(() => {
    const list = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
    return list.includes(user.timezone) ? list : [user.timezone, ...list];
  }, [user.timezone]);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, timezone: user.timezone },
  });

  useEffect(() => reset({ name: user.name, timezone: user.timezone }), [user, reset]);

  const detected = browserTimezone();

  const onSubmit = (values) =>
    updateMe.mutate(values, {
      onSuccess: () => toast.success('Profile saved'),
      onError: (err) => applyServerErrors(err, setError) || toast.error(err.message),
    });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <FormField id="name" label="Name" error={errors.name?.message}>
        <Input id="name" className={fieldClass} autoComplete="name" {...register('name')} />
      </FormField>

      <FormField
        id="timezone"
        label="Timezone"
        error={errors.timezone?.message}
        hint="Decides which day counts as “today” for your plan."
      >
        <NativeSelect id="timezone" {...register('timezone')}>
          {timezones.map((tz) => (
            <option key={tz} value={tz}>
              {tz.replaceAll('_', ' ')}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {detected !== user.timezone && (
        <button
          type="button"
          className="-mt-2 text-sm font-medium text-primary hover:underline"
          onClick={() => setValue('timezone', detected, { shouldDirty: true })}
        >
          Use this device&apos;s timezone ({detected.replaceAll('_', ' ')})
        </button>
      )}

      <div className="flex justify-end">
        <Button type="submit" className="h-10 md:h-11 w-full px-5 md:w-auto" disabled={!isDirty || updateMe.isPending}>
          {updateMe.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Save
        </Button>
      </div>
    </form>
  );
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Required'),
    newPassword: z.string().min(8, 'At least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: "Passwords don't match",
  });

function PasswordForm() {
  const changePassword = useChangePassword();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = ({ currentPassword, newPassword }) =>
    changePassword.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          toast.success('Password changed');
          reset();
        },
        onError: (err) => {
          if (applyServerErrors(err, setError)) return;
          if (err.status === 400) setError('currentPassword', { message: err.message });
          else toast.error(err.message);
        },
      },
    );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <FormField id="currentPassword" label="Current password" error={errors.currentPassword?.message}>
        <Input
          id="currentPassword"
          type="password"
          autoComplete="current-password"
          className={fieldClass}
          {...register('currentPassword')}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="newPassword" label="New password" error={errors.newPassword?.message}>
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            className={fieldClass}
            {...register('newPassword')}
          />
        </FormField>
        <FormField id="confirmPassword" label="Confirm new password" error={errors.confirmPassword?.message}>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            className={fieldClass}
            {...register('confirmPassword')}
          />
        </FormField>
      </div>
      <div className="flex justify-end">
        <Button
          type="submit"
          variant="outline"
          className="h-10 md:h-11 w-full px-5 md:w-auto"
          disabled={changePassword.isPending}
        >
          {changePassword.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Change password
        </Button>
      </div>
    </form>
  );
}

function SessionTypes({ user }) {
  const updateMe = useUpdateMe();
  const [value, setValue] = useState('');
  const custom = user.customSessionTypes || [];

  const save = (list, msg) =>
    updateMe.mutate(
      { customSessionTypes: list },
      { onSuccess: () => msg && toast.success(msg), onError: (e) => toast.error(e.message) },
    );

  const add = (e) => {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    const exists = [...PRESET_SESSION_TYPES, ...custom].some((t) => t.toLowerCase() === v.toLowerCase());
    if (exists) return toast.info(`"${v}" is already in the list`);
    save([...custom, v], `Added "${v}"`);
    setValue('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {PRESET_SESSION_TYPES.map((t) => (
          <SessionTypeBadge key={t} type={t} />
        ))}
        {custom.map((t) => (
          <span key={t} className="inline-flex h-6 items-center gap-1 rounded-full bg-primary/10 pl-2 text-xs font-medium text-primary">
            {t}
            <button
              type="button"
              onClick={() => save(custom.filter((c) => c !== t))}
              aria-label={`Remove ${t}`}
              className="flex size-6 items-center justify-center rounded-full hover:bg-primary/20"
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <Input
          value={value}
          maxLength={40}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Add your own, e.g. Climbing"
          aria-label="New session type"
          className={fieldClass}
        />
        <Button type="submit" variant="outline" className="h-10 md:h-11 shrink-0 px-4" disabled={!value.trim() || updateMe.isPending}>
          Add
        </Button>
      </form>
    </div>
  );
}

const THEMES = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

function ThemePicker() {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
      {THEMES.map(({ value, label, icon: Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={cn(
              'flex h-16 flex-col items-center justify-center gap-1 rounded-lg border text-sm transition-colors',
              active ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function SettingsView() {
  const { data: user, isLoading } = useMe();
  const { data: stats } = useStats();
  const logout = useLogout();

  if (isLoading || !user) {
    return (
      <div className="space-y-4 py-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-10 md:h-11 w-full" />
        <Skeleton className="h-10 md:h-11 w-full" />
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-5 border-b py-6">
        <div className="flex items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium">{user.name}</p>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
          {user.role === 'admin' && (
            <Badge variant="secondary" className="ml-auto">
              Admin
            </Badge>
          )}
        </div>
        {/* On desktop the sidebar already shows it. */}
        {hasProgress(stats) && <LevelBar stats={stats} className="md:hidden" />}
      </div>

      <Section title="Profile" description="Your name and the timezone your daily plan follows.">
        <ProfileForm user={user} />
      </Section>

      <Section title="Session types" description="Shown when you add sessions to a plan. Add your own sports.">
        <SessionTypes user={user} />
      </Section>

      {user.role === 'admin' && (
        <Section title="Admin" description="Invite friends and manage accounts.">
          <Link
            href="/admin"
            className="flex h-12 items-center gap-3 rounded-lg border px-3 text-sm font-medium hover:bg-muted"
          >
            <ShieldCheck className="size-5 text-primary" aria-hidden />
            <span className="flex-1">Users &amp; invites</span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </Link>
        </Section>
      )}

      <Section title="Password">
        <PasswordForm />
      </Section>

      <Section title="Appearance">
        <ThemePicker />
      </Section>

      <Section title="Session">
        <Button
          variant="destructive"
          className="h-10 md:h-11 w-full px-5 md:w-auto"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
        >
          <LogOut aria-hidden />
          Sign out
        </Button>
      </Section>
    </div>
  );
}
