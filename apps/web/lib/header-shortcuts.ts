import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import type { RemoteHeader } from '@acongm-peng/platform-header/remote';

// The mobile links duplicate the desktop menus. Only send the menus and their real links.
export const getShortcuts = (links: BaseLayoutProps['links'] = []): RemoteHeader['shortcuts'] =>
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
