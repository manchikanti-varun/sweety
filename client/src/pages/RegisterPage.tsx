import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  registerSchema,
  type RegisterFormInput,
  type RegisterValues,
} from '@/features/auth/auth.schemas';
import { FormAlert, FormField, PasswordInput } from '@/features/auth/FormField';
import { showServerErrors } from '@/features/auth/formErrors';
import { useRegister } from '@/features/auth/useAuth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ApiError } from '@/lib/api';

export function RegisterPage() {
  usePageTitle('Create account');
  const location = useLocation();
  const registerUser = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterFormInput, unknown, RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = (values: RegisterValues) => {
    if (registerUser.isPending) return;
    setFormError(null);
    // The server signs the new user in, so no separate login request is needed.
    registerUser.mutate(values, {
      onError: (error) => {
        if (error instanceof ApiError && error.status === 409) {
          setError(
            'email',
            { message: 'An account with this email already exists.' },
            { shouldFocus: true },
          );
          return;
        }
        setFormError(showServerErrors(error, ['name', 'email', 'password'], setError));
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-[28px] font-semibold">Create your account</h1>
        <p className="text-muted-foreground">Start keeping track of your daily glucose readings.</p>
      </div>

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <FormField id="name" label="Full name" error={errors.name?.message}>
          {(control) => (
            <Input
              {...control}
              {...register('name')}
              autoComplete="name"
              placeholder="Your full name"
            />
          )}
        </FormField>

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

        <FormField
          id="password"
          label="Password"
          error={errors.password?.message}
          hint="At least 8 characters."
        >
          {(control) => (
            <PasswordInput
              {...control}
              {...register('password')}
              autoComplete="new-password"
              placeholder="Create a password"
            />
          )}
        </FormField>

        <FormField
          id="confirmPassword"
          label="Confirm password"
          error={errors.confirmPassword?.message}
        >
          {(control) => (
            <PasswordInput
              {...control}
              {...register('confirmPassword')}
              toggleLabel="confirm password"
              autoComplete="new-password"
              placeholder="Repeat your password"
            />
          )}
        </FormField>

        <FormAlert message={formError} />

        <Button type="submit" className="w-full" disabled={registerUser.isPending}>
          {registerUser.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {registerUser.isPending ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          to="/login"
          state={location.state}
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
