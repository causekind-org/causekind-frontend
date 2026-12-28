import { Accessibility, GraduationCap, HandHeart, PawPrint, ShieldCheck, Soup, Stethoscope, Tent, type LucideProps } from "lucide-react";
import type { CauseSlug } from "./causes";

const ICONS: Record<CauseSlug, React.ComponentType<LucideProps>> = {
  "child-education": GraduationCap,
  healthcare: Stethoscope,
  "food-hunger": Soup,
  "elderly-care": HandHeart,
  "disability-support": Accessibility,
  "child-protection": ShieldCheck,
  homelessness: Tent,
  "animal-welfare": PawPrint,
};

export function CauseIcon({ slug, ...props }: { slug: string } & LucideProps) {
  const Icon = ICONS[slug as CauseSlug] ?? HandHeart;
  return <Icon aria-hidden="true" {...props} />;
}
