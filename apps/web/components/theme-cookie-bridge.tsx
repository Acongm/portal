'use client';

import { useTheme } from 'fumadocs-ui/provider/base';
import { useEffect } from 'react';
import { isAcongmTheme, persistTheme } from '@/lib/theme';

export const ThemeCookieBridge = () => {
  const { theme } = useTheme();

  useEffect(() => {
    // Keep the selected preference, including system, across subdomains.
    if (!isAcongmTheme(theme)) return;
    persistTheme(theme);
    window.dispatchEvent(new Event('acongm-theme-change'));
  }, [theme]);

  return null;
};
