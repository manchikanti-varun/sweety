import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { loginSchema, type LoginFormInput, type LoginValues } from '@/features/auth/auth.schemas';
import { FormAlert, FormField, PasswordInput } from '@/features/auth/FormField';
import { showServerErrors } from '@/features/auth/formErrors';
import { useLogin } from '@/features/auth/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';

export function LoginPage() {
  usePageTitle('Sign in');
  const location = useLocation();
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginFormInput, unknown, LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = (values: LoginValues) => {
    if (login.isPending) return;
    setFormError(null);
    // On success the guest route sees the signed-in user and redirects.
    login.mutate(values, {
      onError: (error) => setFormError(showServerErrors(error, ['email', 'password'], setError)),
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-[28px] font-semibold">Welcome back</h1>
        <p className="text-muted-foreground">Sign in to continue tracking your glucose readings.</p>
      </div>

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <FormField id="email" label="Email address" error={errors.email?.message}>
          {(control) => (
            <Input
              {...control}
              {...register('email')}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
            />
          )}
        </FormField>

        <FormField id="password" label="Password" error={errors.password?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...register('password')}
              autoComplete="current-password"
              placeholder="Your password"
            />
          )}
        </FormField>

        <FormAlert message={formError} />

        <Button type="submit" className="w-full" disabled={login.isPending}>
          {login.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{' '}
        {/* Passing the state on keeps the page the user originally asked for. */}
        <Link
          to="/register"
          state={location.state}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Create one
        </Link>
      </p>
    </div>
  );
}
