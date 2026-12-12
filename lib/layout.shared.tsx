import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { Logo } from '@/components/logo';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <span className="flex items-center gap-2">
          <Logo size={26} />
          <span className="text-[17px] font-extrabold tracking-[-0.04em]">
            On<span className="text-fd-primary">Air</span>
            <span className="ml-1.5 text-[13px] font-medium tracking-normal text-fd-muted-foreground">
              Docs
            </span>
          </span>
        </span>
      ),
    },
    githubUrl: 'https://github.com/TokenOnAir/onair-docs',
    links: [
      { text: 'User guide', url: '/docs/guide', active: 'nested-url' },
      { text: 'Developers', url: '/docs/developers', active: 'nested-url' },
      { text: 'Playground', url: '/playground', active: 'url' },
      { text: 'llms.txt', url: '/llms.txt', external: true },
    ],
  };
}
