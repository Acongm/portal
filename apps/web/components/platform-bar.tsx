'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { SidebarTrigger, useSidebar } from 'fumadocs-ui/layouts/docs/slots/sidebar';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { useTheme } from 'fumadocs-ui/provider/base';
import { PanelLeft } from 'lucide-react';
import { ProjectSwitcher } from '@acongm-peng/platform-header';
import { useShellFrame, type FrameHeader } from '@acongm-peng/platform-header/bridge';
import '@acongm-peng/platform-header/style.css';
import { HomeContainer } from './home-container';
import { PortalThemeSwitchWithKnowledge } from './portal-theme-switch-with-knowledge';

type DocumentNavigation = {
  title: string;
  toggleSidebar: () => void;
};

const HeaderContext = createContext<{
  tool: HTMLSpanElement | null;
  projectSwitcher: ReactNode;
  setDocument: (navigation: DocumentNavigation | undefined) => void;
} | null>(null);

// The mobile links duplicate the desktop menus. Only send the menus and their real links.
const getShortcuts = (links: BaseLayoutProps['links'] = []): FrameHeader['shortcuts'] =>
  links.flatMap((menu) => {
    if (menu.type !== 'menu' || !menu.url || typeof menu.text !== 'string') return [];
    const items = menu.items.flatMap((item) => {
      if (item.type === 'custom' || typeof item.text !== 'string') return [];
      return [{
        label: item.text,
        path: item.url,
        description: typeof item.description === 'string' ? item.description : undefined,
      }];
    });
    return [{ label: menu.text, path: menu.url, items }];
  });

// Subscribe after the handshake so standalone static pages remain prerenderable.
const FrameLocation = ({ notify }: { notify: () => void }) => {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(notify, [notify, pathname, search]);
  return null;
};

const HeaderActions = () => (
  <PortalThemeSwitchWithKnowledge>
    <span className="hidden lg:inline-flex">{useContext(HeaderContext)?.projectSwitcher}</span>
  </PortalThemeSwitchWithKnowledge>
);

export const PlatformBar = ({ children, nav, ...options }: BaseLayoutProps) => {
  const router = useRouter();
  const { setTheme } = useTheme();
  const { enabled: search, setOpenSearch } = useSearchContext();
  const [tool, setTool] = useState<HTMLSpanElement | null>(null);
  const [activeDocument, setDocument] = useState<DocumentNavigation>();
  const header = useMemo<FrameHeader>(() => ({
    shortcuts: getShortcuts(options.links),
    search,
    sidebar: Boolean(activeDocument),
    detail: activeDocument?.title,
  }), [options.links, search, activeDocument]);
  const { embedded, hosted, notify, project, openProject } = useShellFrame({
    app: 'portal',
    replace: router.replace,
    setTheme,
    header,
    onHeaderAction(action) {
      if (action === 'search') setOpenSearch(true);
      if (action === 'sidebar') activeDocument?.toggleSidebar();
    },
  });
  const projectSwitcher = (
    <ProjectSwitcher
      current={project}
      onProjectChange={openProject}
      edu={embedded ? 'https://edu.acongm.com/' : undefined}
    />
  );
  return (
    <HeaderContext.Provider value={{ tool, projectSwitcher, setDocument }}>
      {embedded && <FrameLocation notify={notify} />}
      <HomeLayout
        {...options}
        data-header-hosted={hosted || undefined}
        nav={{
          ...nav,
          enabled: !hosted && nav?.enabled !== false,
          children: (
            <>
              <span className="portal-header-tools" ref={setTool} />
              {/* The narrow theme slot is inside the collapsible navigation menu. */}
              <span className="inline-flex shrink-0 lg:hidden">{projectSwitcher}</span>
            </>
          ),
        }}
        slots={{ container: HomeContainer, themeSwitch: HeaderActions }}
      >
        {children}
      </HomeLayout>
    </HeaderContext.Provider>
  );
};

// Keep the trigger under DocsLayout's sidebar provider, including on mobile.
export const DocumentHeader = ({ title }: { title: string }) => {
  const { tool, setDocument } = useContext(HeaderContext) ?? {};
  const trigger = useRef<HTMLButtonElement>(null);
  const { open, setOpen } = useSidebar();
  useEffect(() => {
    setDocument?.({ title, toggleSidebar: () => setOpen((current) => !current) });
    return () => setDocument?.(undefined);
  }, [setDocument, setOpen, title]);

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

export const NoSidebarBrand = () => null;
