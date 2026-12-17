import { AuthPlaceholder } from '@/pages/AuthPlaceholder';

export function RegisterPage() {
  return (
    <AuthPlaceholder
      pageTitle="Create account"
      title="Create your account"
      description="Start keeping track of your glucose readings."
      switchPrompt="Already have an account?"
      switchLabel="Sign in"
      switchTo="/login"
    />
  );
}
