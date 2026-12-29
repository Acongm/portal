import { Link } from 'fumadocs-core/framework';
import type { LucideIcon } from 'lucide-react';
import {
  AppWindow,
  Atom,
  BookOpen,
  Braces,
  Bug,
  ClipboardList,
  Code2,
  Component,
  FileType,
  FileUser,
  Flower2,
  Gauge,
  GitBranch,
  GraduationCap,
  MessageSquare,
  Newspaper,
  Package,
  Palette,
  School,
  Server,
  Shapes,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { docDomains, getDomainHref, getModuleHref } from '@/lib/modules.registry';

const iconMap: Record<string, LucideIcon> = {
  Code2,
  Flower2,
  School,
  Newspaper,
  Braces,
  FileType,
  Palette,
  Atom,
  Component,
  Shapes,
  Package,
  Server,
  GitBranch,
  Gauge,
  Wrench,
  AppWindow,
  BookOpen,
  Sparkles,
  Bug,
  ClipboardList,
  GraduationCap,
  MessageSquare,
  FileUser,
};

export function HomeModuleCards() {
  return (
    <div className="space-y-7 md:space-y-16">
      {docDomains.map((domain) => {
        const DomainIcon = iconMap[domain.icon ?? ''] ?? BookOpen;
        const domainAccent = domain.accent ?? 'var(--primary)';
        const hasModules = (domain.categories ?? []).some((c) => c.modules.length > 0);

        return (
          <section key={domain.id}>
            <div className="mb-2 flex items-start justify-between gap-2 md:mb-6 md:flex-wrap md:items-end md:gap-4">
              <div className="max-w-2xl">
                <div className="mb-1 flex items-center gap-2 md:mb-2">
                  <Badge
                    variant="outline"
                    className="size-8 justify-center rounded-lg p-0"
                    style={{ color: domainAccent }}
                  >
                    <DomainIcon className="size-4" aria-hidden />
                  </Badge>
                  <h2 className="text-xl font-semibold tracking-tight md:text-2xl">{domain.title}</h2>
                </div>
                {domain.description ? (
                  <p className="text-sm text-muted-foreground">{domain.description}</p>
                ) : null}
              </div>
              <Link
                href={getDomainHref(domain.id)}
                className="shrink-0 text-sm font-medium text-primary hover:underline max-md:flex max-md:min-h-11 max-md:items-center"
              >
                进入领域 →
              </Link>
            </div>

            {!hasModules ? (
              <Card className="text-sm text-muted-foreground max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:py-2 max-md:shadow-none md:border-dashed md:bg-card/50 md:px-6 md:py-10 md:text-center">
                内容筹备中，后续将在此领域下新增模块。
              </Card>
            ) : (
              <div className="space-y-4 md:space-y-10">
                {domain.categories.map((category) => (
                  <div key={category.title}>
                    <h3 className="mb-1 text-sm font-medium text-muted-foreground md:mb-4">
                      {category.title}
                    </h3>
                    <div className="grid md:grid-cols-2 md:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                      {category.modules.map((module) => {
                        const Icon = iconMap[module.icon ?? ''] ?? BookOpen;
                        const accent = module.accent ?? domainAccent;

                        return (
                          <Card
                            key={module.folder}
                            className="group relative overflow-hidden p-0 transition-all max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:shadow-none md:hover:-translate-y-0.5 md:hover:border-primary/40 md:hover:shadow-md"
                          >
                            <Link
                              href={getModuleHref(domain.id, module.folder)}
                              className="grid h-full grid-cols-[auto_1fr] items-center gap-x-3 gap-y-0.5 py-3 md:block md:p-5"
                            >
                              <div
                                className="absolute inset-x-0 top-0 hidden h-1 opacity-80 md:block"
                                style={{ background: accent }}
                              />
                              <div
                                className="row-span-2 flex size-8 items-center justify-center self-start md:mb-4 md:size-11 md:rounded-xl md:border md:border-border md:bg-background md:shadow-sm"
                                style={{ color: accent }}
                              >
                                <Icon className="size-5" aria-hidden />
                              </div>
                              <h4 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                                {module.title}
                              </h4>
                              {module.description ? (
                                <p className="text-sm leading-relaxed text-muted-foreground md:mt-2">
                                  {module.description}
                                </p>
                              ) : null}
                              <span className="mt-4 hidden text-xs font-medium text-primary md:inline-flex">
                                进入文档 →
                              </span>
                            </Link>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
