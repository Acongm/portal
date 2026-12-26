import { useCallback, useEffect } from 'react';
import { useSearchContext } from 'fumadocs-ui/contexts/search';
import { useSidebar } from 'fumadocs-ui/layouts/docs/slots/sidebar';
import { getShortcuts } from '@/lib/header-shortcuts';
import { getDomainNavLinks } from '@/lib/domain-nav-links';
import { useBridge, useLocation } from './navigation';

const shortcuts = getShortcuts(getDomainNavLinks());
type Props = { title?: string; toggleSidebar?: () => void };

export const HeaderBindings = ({ title, toggleSidebar }: Props) => {
  const bridge = useBridge();
  const { active } = useLocation();
  const { open, setOpenSearch } = useSearchContext();
  useEffect(() => {
    if (!active) {
      if (open) setOpenSearch(false);
      return;
    }
    return bridge.setHeader(
      { detail: title, sidebar: !!toggleSidebar, search: true, shortcuts },
      (action) => action === 'sidebar' ? toggleSidebar?.() : setOpenSearch(true),
    );
  }, [bridge, active, title, toggleSidebar, setOpenSearch, open]);
  return null;
};

export const DocumentBindings = ({ title }: { title: string }) => {
  const { active } = useLocation();
  const { open, setOpen } = useSidebar();
  useEffect(() => {
    if (!open) return;
    if (!active) {
      setOpen(false);
      return;
    }
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setOpen(false);
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [open, active, setOpen]);
  const toggleSidebar = useCallback(() => setOpen((value) => !value), [setOpen]);
  return <HeaderBindings title={title} toggleSidebar={toggleSidebar} />;
};
