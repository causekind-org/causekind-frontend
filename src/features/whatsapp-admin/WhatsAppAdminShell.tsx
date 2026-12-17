"use client";

import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { LogOut, ShieldCheck } from "lucide-react";
import "@/styles/whatsapp-admin.css";

export type WhatsAppRailItem<T extends string> = {
  id: T;
  label: string;
  icon: ComponentType<{ className?: string }>;
  badge?: number;
};

/** The WhatsApp admin frame: a narrow dark icon rail on the left and a white page (light pink theme). */
export function WhatsAppAdminShell<T extends string>({ items, active, onSelect, email, onSignOut, children }: {
  items: WhatsAppRailItem<T>[];
  active: T;
  onSelect: (id: T) => void;
  email: string;
  /** No longer used: every admin may return to the admin console. */
  isSuperAdmin?: boolean;
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <div className="wa-admin">
      <nav className="wa-rail" aria-label="WhatsApp admin">
        <span className="wa-rail-brand mb-3 flex size-11 items-center justify-center rounded-full bg-[#d9467a] text-[14px] font-bold text-white"
          title="CauseKind WhatsApp admin">CK</span>
        {items.map((it) => (
          <button key={it.id} type="button" className="wa-rail-item relative" aria-current={it.id === active ? "page" : undefined}
            onClick={() => onSelect(it.id)}>
            <it.icon className="size-[19px]" />
            {it.label}
            {!!it.badge && <span className="wa-rail-badge">{it.badge > 99 ? "99+" : it.badge}</span>}
          </button>
        ))}
        <span className="wa-rail-spacer flex-1" />
        <Link href="/admin/dashboard" className="wa-rail-item"><ShieldCheck className="size-[19px]" />Admin console</Link>
        <button type="button" className="wa-rail-item" onClick={onSignOut} title={`Sign out ${email}`}>
          <LogOut className="size-[19px]" />Sign out
        </button>
      </nav>
      <main className="wa-main">{children}</main>
    </div>
  );
}

/** Page heading : small rose eyebrow, big title, one line of help. */
export function WhatsAppPageHead({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-[color:var(--wa-line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#d9467a]">WhatsApp admin</p>
        <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.02em] sm:text-[32px]">{title}</h1>
        <p className="mt-1 text-sm text-[color:var(--st-text-2)]">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}
