'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { SidebarTrigger, useSidebar } from 'fumadocs-ui/layouts/docs/slots/sidebar';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { PanelLeft } from '@acongm-peng/platform-header/icons';
import { ProjectSwitcher, useHistorySwipe } from '@acongm-peng/platform-header';
import { openStandaloneProject } from '@acongm-peng/platform-header/remote';
import '@acongm-peng/platform-header/style.css';
import { HomeContainer } from './home-container';
import { PortalThemeSwitchWithKnowledge } from './portal-theme-switch-with-knowledge';

const HeaderTool = createContext<HTMLSpanElement | null>(null);

const StandaloneSwitcher = () => (
  <ProjectSwitcher current="portal" edu="https://edu.acongm.com/" life="https://acongm.com/life" notes="https://acongm.com/notes" onProjectChange={openStandaloneProject} />
);

const HeaderActions = () => (
  <PortalThemeSwitchWithKnowledge>
    <span className="hidden lg:inline-flex"><StandaloneSwitcher /></span>
  </PortalThemeSwitchWithKnowledge>
);

export const PlatformBar = ({ children, nav, ...options }: BaseLayoutProps) => {
  useHistorySwipe();
  const [tool, setTool] = useState<HTMLSpanElement | null>(null);
  return (
    <HeaderTool.Provider value={tool}>
      <HomeLayout
        {...options}
        nav={{
          ...nav,
          children: (
            <>
              <span className="portal-header-tools" ref={setTool} />
              <span className="inline-flex shrink-0 lg:hidden"><StandaloneSwitcher /></span>
            </>
          ),
        }}
        slots={{ container: HomeContainer, themeSwitch: HeaderActions }}
      >
        {children}
      </HomeLayout>
    </HeaderTool.Provider>
  );
};

// Keep the trigger under DocsLayout's sidebar provider, including on mobile.
export const DocumentHeader = ({ title }: { title: string }) => {
  const tool = useContext(HeaderTool);
  const trigger = useRef<HTMLButtonElement>(null);
  const { open, setOpen } = useSidebar();

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setOpen(false);
      trigger.current?.focus();
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [open, setOpen]);
  return (
    tool &&
    createPortal(
      <>
        <SidebarTrigger ref={trigger} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-fd-accent md:hidden">
          <PanelLeft size={17} />
        </SidebarTrigger>
        <span className="portal-header-title" title={title}>
          {title}
        </span>
      </>,
      tool,
    )
  );
};
