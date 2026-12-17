import { AuthPlaceholder } from '@/pages/AuthPlaceholder';

export function LoginPage() {
  return (
    <AuthPlaceholder
      pageTitle="Sign in"
      title="Welcome back"
      description="Sign in to see your readings."
      switchPrompt="New to Sweety?"
      switchLabel="Create an account"
      switchTo="/register"
    />
  );
}
