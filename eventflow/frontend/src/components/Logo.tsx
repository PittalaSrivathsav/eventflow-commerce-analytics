import { ShoppingBag } from 'lucide-react';

export function Logo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2563EB] via-[#7C3AED] to-[#EA580C] flex items-center justify-center shadow-sm shrink-0">
        <ShoppingBag className="w-4 h-4 text-white" />
      </div>
      {!collapsed && (
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="leading-tight">
            <span className="font-semibold text-[15px] tracking-tight text-[#0F172A] block">
              EventFlow
            </span>
            <span className="text-[10px] font-medium text-[#64748B] block -mt-0.5">
              Commerce Analytics
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
