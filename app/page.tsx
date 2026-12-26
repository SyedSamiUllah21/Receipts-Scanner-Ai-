import { NewClaim } from '@/components/NewClaim';
import { today } from '@/lib/checks';
import { TIME_ZONE } from '@/lib/config';

export default async function Page({ searchParams }: { searchParams: Promise<{ fix?: string | string[] }> }) {
  const { fix } = await searchParams;
  return <NewClaim today={today(TIME_ZONE)} fix={typeof fix === 'string' ? fix : null} />;
}
