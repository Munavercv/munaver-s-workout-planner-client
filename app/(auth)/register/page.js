import { Suspense } from 'react';
import { RegisterForm } from './register-form';

export const metadata = { title: 'Create account · Planner' };

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
