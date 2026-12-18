import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { toast } from 'sonner';

// jsdom has no ResizeObserver; Recharts' ResponsiveContainer needs one to mount.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Sonner keeps toasts in module state; clear them so one test's toast cannot leak into the next.
afterEach(() => {
  toast.dismiss();
});

// Pages are lazily loaded, so the first test to open each one waits for Vitest to
// compile it. Under load (server and client suites in parallel) that can exceed the
// default 1 s, so findBy/waitFor get more time. Assertions are unchanged.
configure({ asyncUtilTimeout: 5000 });
