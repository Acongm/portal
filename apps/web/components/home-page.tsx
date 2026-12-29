import { Image, Link } from 'fumadocs-core/framework';
import { HomeModuleCards } from '@/components/home-module-cards';
import { docDomains, getDomainHref } from '@/lib/modules.registry';
import { cn } from '@/lib/ui-cn';

const featuredDomains = ['core', 'engineering', 'career'];

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <section className="relative overflow-hidden md:border-b md:border-fd-border">
        <div className="pointer-events-none absolute inset-0 hidden md:block bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#3eaf7c]/10 via-transparent to-transparent" />
        <div className="relative mx-auto flex w-full min-w-0 max-w-[min(80rem,100%)] flex-col items-center text-center md:px-8 md:py-24">
          <Image
            src="/logo.jpg"
            alt="acongm"
            width={96}
            height={96}
            className="hidden md:mb-6 md:block md:size-24 md:rounded-2xl md:shadow-md md:ring-1 md:ring-fd-border"
            priority
          />
          <h1 className="max-md:sr-only md:mb-3 md:text-5xl font-bold tracking-tight">acongm</h1>
          <p className="hidden max-w-2xl text-fd-muted-foreground md:mb-8 md:block md:text-lg">
            按领域阅读：前端核心、工程实践、工具、面试求职、资讯。
          </p>
          <nav
            aria-label="按领域浏览"
            className="flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain px-3 py-2 md:w-auto md:flex-wrap md:justify-center md:gap-3 md:overflow-visible md:p-0"
          >
            {docDomains.map((domain) => (
              <Link
                key={domain.id}
                href={getDomainHref(domain.id)}
                className={cn(
                  'inline-flex h-11 shrink-0 items-center rounded-full px-3 text-sm font-medium transition-colors md:h-10 md:px-6',
                  domain.id === 'core'
                    ? 'bg-[#3eaf7c] text-white hover:bg-[#359e6c]'
                    : 'border border-fd-border bg-fd-background hover:bg-fd-accent',
                  !featuredDomains.includes(domain.id) && 'md:hidden',
                )}
              >
                {domain.title}
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[min(80rem,100%)] px-3 py-2 md:px-8 md:py-16">
        <div className="hidden md:mb-10 md:block md:text-center">
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">按领域浏览</h2>
          <p className="mt-3 text-sm text-fd-muted-foreground md:text-base">
            领域之间互相隔离；进入详情后可通过侧栏下拉切换领域
          </p>
        </div>
        <HomeModuleCards />
      </section>

      <footer className="border-t border-fd-border py-6 text-center text-sm text-fd-muted-foreground">
        <a
          href="http://beian.miit.gov.cn/"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-fd-foreground"
        >
          粤ICP备16105234号-1
        </a>
        <span className="mx-2">·</span>
        <span>Copyright © 2022-present Acongm</span>
      </footer>
    </div>
  );
}
