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
import { useLogin } from '@/lib/auth';

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').pipe(z.email('Enter a valid email')),
  password: z.string().min(1, 'Password is required'),
});

/** Only allow same-site relative redirects (no "//evil.com"). */
function safeNext(next) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/today';
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const login = useLogin({ redirectTo: safeNext(searchParams.get('next')) });

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const onSubmit = (values) =>
    login.mutate(values, { onError: (err) => applyServerErrors(err, setError) });

  const formError = login.error && !login.error.details ? login.error.message : null;

  return (
    <>
      <h1 className="text-xl font-semibold">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to see today&apos;s workout.</p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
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

        <FormField id="password" label="Password" error={errors.password?.message}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            className={fieldClass}
            aria-invalid={!!errors.password}
            {...register('password')}
          />
        </FormField>

        {formError && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        )}

        <Button type="submit" className={buttonClass} disabled={login.isPending}>
          {login.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Got an invite code?{' '}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
