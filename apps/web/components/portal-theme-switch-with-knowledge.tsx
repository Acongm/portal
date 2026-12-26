'use client';

import type { ReactNode } from 'react';
import { ThemeSwitch } from 'fumadocs-ui/layouts/shared/slots/theme-switch';
import {
  AuthAccountButton,
  getAuthBaseUrl,
  useSession,
} from '@acongm-peng/auth-client';
import { buttonVariants } from '@/components/ui/button';

export const PortalThemeSwitchWithKnowledge = ({ children }: { children: ReactNode }) => {
  const iconButtonClass = buttonVariants({
    variant: 'ghost',
    size: 'icon',
    className: 'size-8 rounded-full text-muted-foreground',
  });
  return (
    <div className="portal-chrome-actions inline-flex shrink-0 items-center gap-1.5">
      {children}
      <PortalAccountControl iconButtonClass={iconButtonClass} />
      <ThemeSwitch mode="light-dark-system" />
    </div>
  );
};

function PortalAccountControl({
  iconButtonClass,
}: {
  iconButtonClass: string;
}) {
  const { status, error, retry } = useSession();
  const settingsHref = `${getAuthBaseUrl().replace(/\/$/, '')}/account#settings`;

  if (status === 'error') {
    return (
      <button
        type="button"
        className={iconButtonClass}
        onClick={retry}
        title={error || '重试登录'}
        aria-label="重试登录"
      >
        重试
      </button>
    );
  }

  return (
    <AuthAccountButton
      variant="icon"
      className={iconButtonClass}
      menu
      menuFooter={
        <a
          href={settingsHref}
          target="_top"
          className="block w-full rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          模型与 Prompt
        </a>
      }
    />
  );
}
