import { PageIntro, SubTabs } from '@/components/console/ui';
import { ROUTES } from '@/lib/contracts';

/** "My Card" groups the reward, the card's look, and printable counter standee graphics. */
export function MyCardHeader({ slug, current }: { slug: string; current: 'reward' | 'look' | 'standee' }) {
  const tabs = [
    { name: 'Reward', href: ROUTES.staff.settings(slug) },
    { name: 'Look & feel', href: ROUTES.staff.cardLook(slug) },
    { name: 'Counter standee', href: ROUTES.staff.standee(slug) },
  ];
  const currentHref =
    current === 'reward' ? tabs[0]!.href : current === 'look' ? tabs[1]!.href : tabs[2]!.href;
  return (
    <div className="space-y-5">
      <PageIntro
        title="My Card"
        description="Set the reward, style your card, and generate printable counter standees for your shop."
      />
      <SubTabs tabs={tabs} current={currentHref} />
    </div>
  );
}
