'use client';

import { useTheme } from 'fumadocs-ui/provider/base';
import { useEffect } from 'react';
import { isAcongmTheme, persistTheme } from '@acongm-peng/platform-header/theme';

/**
 * __CUSTOM__TAG__
 * @purpose 将 Fumadocs 选择的主题同步给其他子域与宿主。
 * @reason 保留 system 偏好，避免用浏览器当前解析出的颜色覆盖用户设置。
 */
export const ThemeCookieBridge = () => {
  const { theme } = useTheme();

  useEffect(() => {
    if (!isAcongmTheme(theme)) return;
    persistTheme(theme);
    window.dispatchEvent(new Event('acongm-theme-change'));
  }, [theme]);

  return null;
};
