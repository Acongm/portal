import type { LinkItemType } from 'fumadocs-ui/layouts/shared';
import { getDomainIcon } from '@/lib/domain-icons';
import {
  docDomains,
  getDomainHref,
  getModuleHref,
} from '@/lib/modules.registry';

function DomainIcon({ name }: { name?: string }) {
  const Icon = getDomainIcon(name);
  return <Icon aria-hidden />;
}

/**
 * Fumadocs 原生 `type: 'menu'` 链接。
 * HomeLayout 会自动把二级项渲染为卡片（icon + 标题 + 描述）。
 */
export function getDomainNavLinks(): LinkItemType[] {
  return docDomains.map((domain) => {
    const modules = (domain.categories ?? []).flatMap((c) => c.modules);

    return {
      type: 'menu' as const,
      // 顶栏展示二级卡片，手机菜单仅展示领域直达链接。
      on: 'nav' as const,
      text: domain.title,
      url: getDomainHref(domain.id),
      icon: <DomainIcon name={domain.icon} />,
      items:
        modules.length === 0
          ? [
              {
                type: 'custom' as const,
                children: (
                  <span className="col-span-full rounded-lg border border-dashed border-fd-border px-3 py-6 text-center text-sm text-fd-muted-foreground">
                    内容筹备中，敬请期待
                  </span>
                ),
              },
            ]
          : modules.map((module) => ({
              text: module.title,
              description: module.description,
              url: getModuleHref(domain.id, module.folder),
              icon: <DomainIcon name={module.icon} />,
            })),
    };
  });
}
