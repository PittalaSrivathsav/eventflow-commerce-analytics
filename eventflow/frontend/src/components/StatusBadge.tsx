import { cn } from '@/lib/utils';

export function StatusBadge({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  let style = 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';

  if (['success', 'connected', 'valid', 'processed', 'completed', 'running', 'active'].includes(s)) {
    style = 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]';
  } else if (['pending', 'partial', 'configuration required', 'local-dev'].includes(s)) {
    style = 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';
  } else if (['failed', 'error', 'invalid', 'disconnected'].includes(s)) {
    style = 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]';
  }

  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border', style)}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}
