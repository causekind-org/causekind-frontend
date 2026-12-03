/**
 * Explicit theme tokens for the Super Admin console.
 *
 * The console does NOT participate in the app's shadcn theme. It manages dark
 * mode itself with an `isDark` flag and inline classes on its own wrapper —
 * nothing ever toggles a `.dark` class on `<html>`. So semantic utilities like
 * `bg-background`, `bg-muted` and `text-muted-foreground`, and any shadcn
 * `<Button variant="outline">`, resolve against the *light* palette no matter
 * which console theme is active. On the dark ground that renders as a pale
 * block with invisible text, which is exactly how the Phase 2 controls shipped
 * before this existed.
 *
 * Every Phase 2 component therefore takes `isDark` and styles through these
 * tokens. Same approach DisputesPanel and EntityTable already use; this just
 * puts one copy in a shared place instead of a fourth private one.
 *
 * Light branch = the staff console forest-glass palette (styles/staff-console.css).
 */
export type SaTheme = ReturnType<typeof saTheme>;

export function saTheme(isDark: boolean) {
  return isDark
    ? {
        accent: "#f0b97a",
        heading: "text-white",
        text: "text-stone-200",
        muted: "text-stone-400",
        dim: "text-stone-500",
        card: "border-white/10 bg-white/[0.03]",
        cardFlat: "border-white/10",
        divide: "divide-white/10",
        tableHead: "bg-white/[0.04] border-white/10",
        rowHover: "hover:bg-white/[0.05]",
        input:
          "border-white/10 bg-[#0b0f1a] text-stone-200 placeholder:text-stone-600 " +
          "focus:border-[#f0b97a]/50 focus:outline-none",
        btn:
          "border-white/10 bg-white/[0.04] text-stone-300 " +
          "hover:bg-white/[0.08] hover:text-white " +
          "disabled:opacity-35 disabled:pointer-events-none",
        btnAccent: "bg-[#f0b97a] text-stone-950 hover:bg-[#e0a96a] border-[#f0b97a]",
        chipActive: "bg-[#f0b97a] text-stone-950 border-[#f0b97a]",
        chipInactive:
          "border-white/10 text-stone-400 hover:border-white/25 hover:text-white",
        badge: "border-white/10 bg-white/[0.06] text-stone-300",
        badgeAccent: "border-[#f0b97a]/30 bg-[#f0b97a]/10 text-[#f0b97a]",
        badgeDanger: "border-red-500/30 bg-red-500/10 text-red-400",
        badgeOk: "border-emerald-500/25 bg-emerald-500/10 text-emerald-400",
        tabActive: "border-[#f0b97a] text-white",
        tabInactive: "border-transparent text-stone-400 hover:text-white",
        tabLocked: "border-transparent text-stone-600",
        dangerPanel: "border-red-500/25 bg-red-500/[0.07] text-stone-300",
        accentPanel: "border-[#f0b97a]/25 bg-[#f0b97a]/[0.04]",
        overlay: "bg-black/70",
        surface: "border-white/10 bg-[#0b0f1a]",
        surfaceAlt: "bg-white/[0.05]",
        kbd: "border-white/15 bg-white/[0.06] text-stone-400",
        // A literal string, not composed from another token. Tailwind's scanner
        // only sees class names that appear verbatim in source, so building one
        // like `placeholder:${t.dim}` at runtime silently produces no CSS.
        placeholder: "placeholder:text-stone-600",
      }
    : {
        // Staff console "forest glass" palette (2026-11-19). The console has a
        // single theme now, so this branch is the one every panel renders.
        accent: "#b04a15",
        heading: "text-[#1c1917]",
        text: "text-[#292524]",
        muted: "text-[#57534e]",
        dim: "text-[#78716c]",
        card: "border-white/80 bg-white/90 shadow-[0_16px_34px_-28px_rgba(16,30,24,0.45)]",
        cardFlat: "border-[#faf7f2]",
        divide: "divide-[#e3ebe6]",
        tableHead: "bg-[#f5f0ea] border-[#faf7f2]",
        rowHover: "hover:bg-[#faf7f2]",
        input:
          "border-[#e5e2d5] bg-white text-[#1c1917] placeholder:text-[#a8a29e] " +
          "focus:border-[#c45520] focus:outline-none focus:ring-2 focus:ring-[#c45520]/20",
        btn:
          "border-[#e5e2d5] bg-white/90 text-[#292524] " +
          "hover:bg-white hover:text-[#1c1917] " +
          "disabled:opacity-40 disabled:pointer-events-none",
        btnAccent: "bg-[#1c1917] text-white hover:bg-[#b04a15] border-[#1c1917]",
        chipActive: "bg-[#1c1917] text-white border-[#1c1917]",
        chipInactive:
          "border-white/80 bg-white/60 text-[#44403c] hover:bg-white hover:text-[#1c1917]",
        badge: "border-[#faf7f2] bg-[#f0ebe4] text-[#57534e]",
        badgeAccent: "border-[#b9d9e0] bg-[#dcedf1] text-[#1f5f6d]",
        badgeDanger: "border-red-200 bg-[#fbe1dc] text-[#9a2a1b]",
        badgeOk: "border-emerald-200 bg-[#dcf1e7] text-[#1c6b4c]",
        tabActive: "border-[#c45520] text-[#1c1917]",
        tabInactive: "border-transparent text-[#57534e] hover:text-[#1c1917]",
        tabLocked: "border-transparent text-[#a8a29e]",
        dangerPanel: "border-red-200 bg-red-50/90 text-[#292524]",
        accentPanel: "border-[#b9d9e0] bg-[#eef6f8]/80",
        overlay: "bg-[#12101a]/55 backdrop-blur-sm",
        surface: "border-white/80 bg-white",
        surfaceAlt: "bg-[#f5f0ea]",
        kbd: "border-[#e5e2d5] bg-[#f5f0ea] text-[#57534e]",
        placeholder: "placeholder:text-[#a8a29e]",
      };
}
