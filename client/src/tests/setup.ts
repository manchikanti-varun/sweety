import '@testing-library/jest-dom/vitest';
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
