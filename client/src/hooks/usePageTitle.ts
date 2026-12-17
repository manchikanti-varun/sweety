import { useEffect } from 'react';

/** Sets the browser tab title, which screen readers also announce on navigation. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · Sweety`;
  }, [title]);
}
