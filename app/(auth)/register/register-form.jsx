'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField, fieldClass, buttonClass, applyServerErrors } from '@/components/form-field';
import { useRegister, browserTimezone } from '@/lib/auth';

const schema = z
  .object({
    inviteCode: z.string().trim().min(1, 'Invite code is required'),
    name: z.string().trim().min(1, 'Name is required').max(80),
    email: z.string().trim().min(1, 'Email is required').pipe(z.email('Enter a valid email')),
    password: z.string().min(8, 'At least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: "Passwords don't match",
  });

export function RegisterForm() {
  // Invite links can prefill the code: /register?code=ABCD-EFGH
  const searchParams = useSearchParams();
  const registerUser = useRegister();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      inviteCode: searchParams.get('code') || '',
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = ({ confirmPassword, ...values }) =>
    registerUser.mutate(
      { ...values, timezone: browserTimezone() },
      { onError: (err) => applyServerErrors(err, setError) },
    );

  const formError =
    registerUser.error && !registerUser.error.details ? registerUser.error.message : null;

  return (
    <>
      <h1 className="text-xl font-semibold">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">You&apos;ll need an invite code from the admin.</p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
        <FormField id="inviteCode" label="Invite code" error={errors.inviteCode?.message}>
          <Input
            id="inviteCode"
            placeholder="ABCD-EFGH"
            autoComplete="off"
            autoCapitalize="characters"
            className={`${fieldClass} font-mono uppercase tracking-wider`}
            aria-invalid={!!errors.inviteCode}
            {...register('inviteCode')}
          />
        </FormField>

        <FormField id="name" label="Name" error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="name"
            className={fieldClass}
            aria-invalid={!!errors.name}
            {...register('name')}
          />
        </FormField>

        <FormField id="email" label="Email" error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            className={fieldClass}
            aria-invalid={!!errors.email}
            {...register('email')}
          />
        </FormField>

        <FormField id="password" label="Password" error={errors.password?.message} hint="At least 8 characters">
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            className={fieldClass}
            aria-invalid={!!errors.password}
            {...register('password')}
          />
        </FormField>

        <FormField id="confirmPassword" label="Confirm password" error={errors.confirmPassword?.message}>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            className={fieldClass}
            aria-invalid={!!errors.confirmPassword}
            {...register('confirmPassword')}
          />
        </FormField>

        {formError && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        )}

        <Button type="submit" className={buttonClass} disabled={registerUser.isPending}>
          {registerUser.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
