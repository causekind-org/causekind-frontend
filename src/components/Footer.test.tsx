import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Footer, getSupportLinks, FOOTER_LEGAL_LINKS } from "./Footer";
import { useAuth } from "@/hooks/useAuth";

let mockPathname = "/";
const TAGLINE = /India's giving website that connects people who give with checked people in need/i;

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

vi.mock("@/components/Navbar", () => ({
  CareNestLogo: () => <div data-testid="carenest-logo">CauseKind</div>,
}));

vi.mock("@/components/LandingTranslation", () => ({
  LandingText: ({ children }: any) => <>{children}</>,
  LandingAttributes: ({ children }: any) => <>{children}</>,
}));

// The footer reads its copy from the catalogue; return the English source text.
vi.mock("next-intl", async () => {
  const en = (await import("../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (ns: string, key: string) =>
    `${ns}.${key}`.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en) as string | undefined;
  return { useTranslations: (ns: string) => (key: string) => lookup(ns, key) ?? key };
});

vi.mock("@/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

// Mock FEATURES to false (production default) to test the Coming Soon state
vi.mock("@/lib/features", () => ({
  FEATURES: {
    ngoRegistration: false,
    money: false,
    bottomBlur: false,
    cinematicLanding: true,
  },
}));

describe("Footer Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/";
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      isLoading: false,
      isRestoring: false,
      setUser: vi.fn(),
      logout: vi.fn(),
      setAuth: vi.fn(),
    });
  });

  describe("getSupportLinks helper", () => {
    it("returns guest links with non-clickable Coming Soon for unauthenticated visitor when NGO signup is not live", () => {
      const links = getSupportLinks(null);
      const labels = links.map((l) => l.label);
      expect(labels).toEqual([
        "Create an account",
        "My dashboard",
        "Register your NGO · Coming soon",
        "Help & FAQ",
        "Read our Blog",
        "For NGOs",
      ]);
      expect(links[0].href).toBe("/register");
      expect(links[1].href).toBe("/login");
      expect(links[2].href).toBe("");
      expect(links[2].disabled).toBe(true);
    });

    it("returns donor links with 'In-kind requests' at the top", () => {
      const links = getSupportLinks("DONOR");
      expect(links[0]).toEqual({ href: "/requests", label: "In-kind requests" });
      expect(links.map((l) => l.label)).toEqual([
        "In-kind requests",
        "My dashboard",
        "Help & FAQ",
        "Read our Blog",
        "For NGOs",
      ]);
      expect(links[1].href).toBe("/dashboard");
    });

    it("returns donee links identical to donor links", () => {
      const links = getSupportLinks("DONEE");
      expect(links[0]).toEqual({ href: "/requests", label: "In-kind requests" });
      expect(links.map((l) => l.label)).toEqual([
        "In-kind requests",
        "My dashboard",
        "Help & FAQ",
        "Read our Blog",
        "For NGOs",
      ]);
      expect(links[1].href).toBe("/dashboard");
    });
  });

  describe("Guest (not logged in)", () => {
    it("renders the 4 columns and non-clickable NGO Coming soon text", () => {
      render(<Footer role={null} />);

      // Column 1: Tagline & Brand
      expect(
        screen.getByText(TAGLINE)
      ).toBeInTheDocument();

      // Column 2: Get Support
      expect(screen.getByText("Get Support")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/register");
      expect(screen.getByRole("link", { name: "My dashboard" })).toHaveAttribute("href", "/login");

      // "Register your NGO · Coming soon" must be plain non-clickable text (not a link)
      const ngoComingSoon = screen.getByText("Register your NGO · Coming soon");
      expect(ngoComingSoon).toBeInTheDocument();
      expect(ngoComingSoon.closest("a")).toBeNull();
      const disabledSpan = ngoComingSoon.closest("span")!;
      expect(disabledSpan).toHaveAttribute("aria-disabled", "true");
      expect(disabledSpan).toHaveAttribute("tabindex", "-1");
      expect(disabledSpan).toHaveClass("text-[#8A7B6B]");
      expect(disabledSpan).toHaveClass("cursor-not-allowed");

      expect(screen.getByRole("link", { name: "Help & FAQ" })).toHaveAttribute("href", "/faq");
      expect(screen.getByRole("link", { name: "Read our Blog" })).toHaveAttribute("href", "/blog");

      // Verify removals: No "Invite a friend", No "WhatsApp Support" text link, No "Give Back" column
      expect(screen.queryByText(/Invite a friend/i)).toBeNull();
      expect(screen.queryByText(/WhatsApp Support/i)).toBeNull();
      expect(screen.queryByText(/Give Back/i)).toBeNull();
      expect(screen.queryByText(/In-kind requests/i)).toBeNull();
    });
  });

  describe("Logged-in Donor", () => {
    it("renders 'In-kind requests' at the top of Get Support and points My dashboard to /dashboard", () => {
      vi.mocked(useAuth).mockReturnValue({
        user: { id: 101, email: "donor@causekind.com", role: "DONOR" } as never,
        isLoading: false,
        isRestoring: false,
        setUser: vi.fn(),
        logout: vi.fn(),
        setAuth: vi.fn(),
      });

      render(<Footer />);

      const supportColumn = screen.getByText("Get Support").parentElement!;
      const links = within(supportColumn).getAllByRole("link");

      expect(links[0]).toHaveTextContent("In-kind requests");
      expect(links[0]).toHaveAttribute("href", "/requests");
      expect(links[1]).toHaveTextContent("My dashboard");
      expect(links[1]).toHaveAttribute("href", "/dashboard");

      // No guest-only links
      expect(screen.queryByText("Create an account")).toBeNull();
      expect(screen.queryByText(/Register your NGO/i)).toBeNull();
      // No removed links
      expect(screen.queryByText(/Invite a friend/i)).toBeNull();
      expect(screen.queryByText(/Give Back/i)).toBeNull();
    });
  });

  describe("Logged-in Donee", () => {
    it("renders identical Get Support structure as donor", () => {
      render(<Footer role="DONEE" />);

      const supportColumn = screen.getByText("Get Support").parentElement!;
      const links = within(supportColumn).getAllByRole("link");

      expect(links[0]).toHaveTextContent("In-kind requests");
      expect(links[0]).toHaveAttribute("href", "/requests");
      expect(links[1]).toHaveTextContent("My dashboard");
      expect(links[1]).toHaveAttribute("href", "/dashboard");

      expect(screen.queryByText("Create an account")).toBeNull();
      expect(screen.queryByText(/Invite a friend/i)).toBeNull();
      expect(screen.queryByText(/Give Back/i)).toBeNull();
    });
  });

  // The footer's Donate button was removed (owner, 2026-12-08).
  describe("Brand column", () => {
    it.each([null, "DONOR", "DONEE"])("has no Donate button (role %s)", (role) => {
      const { container } = render(<Footer role={role} />);
      expect(screen.queryByRole("link", { name: "Donate" })).toBeNull();
      expect(container.querySelector("[data-donate-cta]")).toBeNull();
    });

    it("shows the logo, then the tagline, then the social icons", () => {
      const { container } = render(<Footer role={null} />);
      const brandColumn = container.querySelector(".col-span-2.md\\:col-span-1") as HTMLElement;
      const logo = within(brandColumn).getByTestId("carenest-logo");
      const tagline = within(brandColumn).getByText(TAGLINE);
      const social = within(brandColumn).getByLabelText("Social media links");
      expect(logo.compareDocumentPosition(tagline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(tagline.compareDocumentPosition(social) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("maintains consistent layout classes at mobile (360px, 390px, 414px), tablet (768px), and desktop (1280px) across all three login states", () => {
      [null, "DONOR", "DONEE"].forEach((role) => {
        const { container, unmount } = render(<Footer role={role} />);

        // Brand Column: Centered on mobile (<768px), left-aligned on desktop (>=768px)
        const brandCol = container.querySelector(".col-span-2.md\\:col-span-1")!;
        expect(brandCol).toBeInTheDocument();
        expect(brandCol).toHaveClass("flex", "flex-col", "items-center", "text-center", "md:items-start", "md:text-left");

        // Tagline: max-w-xs mx-auto on mobile for neat wrapping, md:mx-0 on desktop
        const tagline = within(brandCol as HTMLElement).getByText(TAGLINE);
        expect(tagline).toHaveClass("max-w-xs", "mx-auto", "md:mx-0");

        // Social Icons: One-line flex-nowrap row (w-9 h-9) on mobile; 3x2 grid (md:w-10 md:h-10) on desktop
        const socialGrid = within(brandCol as HTMLElement).getByLabelText("Social media links");
        expect(socialGrid).toHaveClass("flex", "flex-nowrap", "justify-center", "gap-2", "md:grid", "md:grid-cols-3", "md:gap-3", "md:w-fit");

        // Contact rows remain left aligned and retain 44px mobile tap targets.
        const contactHeading = screen.getByText("Contact");
        expect(contactHeading.parentElement).toHaveClass("col-span-2", "md:col-span-1");

        const phoneLink = screen.getByRole("link", { name: "WhatsApp: +91 7887890208" });
        expect(phoneLink).toHaveClass("min-h-[44px]", "md:min-h-0");

        const emailLink = screen.getByRole("link", { name: "support@causekind.com" });
        expect(emailLink).toHaveClass("min-h-[44px]", "md:min-h-0");

        unmount();
      });
    });
  });

  describe("Our Trust Promise column", () => {
    it("renders all three promise items with uniform copper #B4541A dots and no teal or blue dots", () => {
      render(<Footer />);
      expect(screen.getByText("Our Trust Promise")).toBeInTheDocument();
      expect(screen.getByText("Every listing checked by AI and our team")).toBeInTheDocument();
      expect(screen.getByText("Handovers confirmed with a code")).toBeInTheDocument();
      expect(screen.getByText("Certificate for every handover")).toBeInTheDocument();

      const promiseColumn = screen.getByText("Our Trust Promise").parentElement!;
      const dots = promiseColumn.querySelectorAll("span.rounded-full");
      expect(dots).toHaveLength(3);
      dots.forEach((dot) => {
        expect(dot).toHaveClass("bg-[#B4541A]");
        expect(dot).not.toHaveClass("bg-[#0F7A6C]");
        expect(dot).not.toHaveClass("bg-[#4a7fba]");
      });
    });
  });

  describe("Contact column", () => {
    it("renders address, phone link, and email link with proper hrefs, left-aligned icon rows and accessible mobile targets", () => {
      render(<Footer />);
      const heading = screen.getByText("Contact");
      expect(heading).toBeInTheDocument();
      expect(heading.parentElement).toHaveClass("col-span-2", "md:col-span-1");

      const address = screen.getByText(/3rd Floor, Apoorva CHS, 19,/i);
      expect(address).toBeInTheDocument();
      expect(address.parentElement).toHaveClass("flex-row", "text-left");
      expect(screen.getByText(/Vasai West, Vasai-Virar, Maharashtra 401202/i)).toBeInTheDocument();

      const phoneLink = screen.getByRole("link", { name: "WhatsApp: +91 7887890208" });
      expect(phoneLink).toHaveAttribute("href", "https://wa.me/917887890208");
      expect(phoneLink).toHaveClass("min-h-[44px]");
      expect(phoneLink).toHaveClass("md:min-h-0");

      const emailLink = screen.getByRole("link", { name: "support@causekind.com" });
      expect(emailLink).toHaveAttribute("href", "mailto:support@causekind.com");
      expect(emailLink).toHaveClass("min-h-[44px]");
      expect(emailLink).toHaveClass("md:min-h-0");
    });
  });

  describe("Social Icons", () => {
    it("renders single row on mobile and 3-column grid on desktop with exactly 5 platforms and dark theme button styling", () => {
      render(<Footer />);

      const socialContainer = screen.getByLabelText("Social media links");
      // Mobile: single line flex-nowrap row with 8px gap
      expect(socialContainer).toHaveClass("flex");
      expect(socialContainer).toHaveClass("flex-nowrap");
      expect(socialContainer).toHaveClass("justify-center");
      expect(socialContainer).toHaveClass("gap-2");
      // Desktop: 3-column grid
      expect(socialContainer).toHaveClass("md:grid");
      expect(socialContainer).toHaveClass("md:grid-cols-3");
      expect(socialContainer).toHaveClass("md:gap-3");
      expect(socialContainer).toHaveClass("md:w-fit");

      const socialLinks = within(socialContainer).getAllByRole("link");
      expect(socialLinks).toHaveLength(5);

      // Verify button sizes and dark theme styling
      socialLinks.forEach((link) => {
        expect(link).toHaveClass("w-9");
        expect(link).toHaveClass("h-9");
        expect(link).toHaveClass("md:w-10");
        expect(link).toHaveClass("md:h-10");
        expect(link).toHaveClass("bg-white/[0.08]");
        expect(link).toHaveClass("text-white");
        expect(link).toHaveClass("hover:bg-[#B4541A]");
        expect(link).toHaveClass("hover:text-white");
        expect(link).toHaveClass("focus-visible:ring-[#E58A4B]");
        expect(link).not.toHaveClass("border");
        expect(link).not.toHaveClass("bg-white");
      });

      const expected = [
        // Row 1
        { label: "CauseKind on Instagram", href: "https://instagram.com/causekind" },
        { label: "CauseKind on LinkedIn", href: "https://www.linkedin.com/company/causekind/" },
        { label: "CauseKind on YouTube", href: "https://www.youtube.com/@causekind_org" },
        // Row 2
        { label: "CauseKind on Facebook", href: "https://www.facebook.com/people/CauseKind/61590465683967/" },
        { label: "CauseKind on X", href: "https://x.com/causekind_" },
      ];

      expected.forEach((item, index) => {
        expect(socialLinks[index]).toHaveAttribute("aria-label", item.label);
        expect(socialLinks[index]).toHaveAttribute("href", item.href);
        expect(socialLinks[index]).toHaveAttribute("target", "_blank");
        expect(socialLinks[index]).toHaveAttribute("rel", "noopener noreferrer");
      });
    });
  });

  describe("Bottom Bar & Legal Links", () => {
    it("renders copyright with CauseKind branding and all 7 legal links with dark theme colors", () => {
      render(<Footer />);

      expect(screen.getByText(/Made with care in India/i)).toBeInTheDocument();
      const causeSpan = screen.getByText("Cause");
      const kindSpan = screen.getByText("Kind");
      expect(causeSpan).toHaveClass("text-white");
      expect(kindSpan).toHaveClass("text-[#E58A4B]");

      FOOTER_LEGAL_LINKS.forEach((item) => {
        const link = screen.getByRole("link", { name: item.label });
        expect(link).toHaveAttribute("href", item.href);
        expect(link).toHaveClass("text-[#D9CCBB]");
        expect(link).toHaveClass("hover:text-[#E58A4B]");
      });
    });
  });

  describe("Visibility and Layout classes", () => {
    it("renders the dark brown background and 80px mobile padding (pb-20)", () => {
      const { container } = render(<Footer />);
      const footerElement = container.querySelector("#footer");
      expect(footerElement).toBeInTheDocument();
      expect(footerElement).toHaveClass("bg-[#120c04]");
      expect(footerElement).toHaveClass("pb-20");
      expect(footerElement).toHaveClass("md:pb-0");
    });

    it("hides the footer on admin and wizard paths", () => {
      mockPathname = "/super-admin";
      const { container: c1 } = render(<Footer />);
      expect(c1.querySelector("#footer")).toBeNull();

      mockPathname = "/admin/dashboard";
      const { container: c2 } = render(<Footer />);
      expect(c2.querySelector("#footer")).toBeNull();

      mockPathname = "/items/new";
      const { container: c3 } = render(<Footer />);
      expect(c3.querySelector("#footer")).toBeNull();

      mockPathname = "/items/123/edit";
      const { container: c4 } = render(<Footer />);
      expect(c4.querySelector("#footer")).toBeNull();
    });
  });

  describe("Dark Theme Styling and Warm Sand Cleanup", () => {
    it("renders headings in #FFFFFF, body/links in #D9CCBB, accents in #E58A4B, and no leftover warm sand colors", () => {
      const { container } = render(<Footer />);
      const footerHtml = container.innerHTML;

      // No Warm Sand hex values anywhere in rendered HTML
      expect(footerHtml).not.toContain("#3B2416");
      expect(footerHtml).not.toContain("#6B5242");
      expect(footerHtml).not.toContain("#E2D2B8");
      expect(footerHtml).not.toContain("#F1E6D3");
      expect(footerHtml).not.toContain("#A8957F");

      // The logo sits straight on the dark footer: no white card behind it (2026-12-14),
      // and its dark letters are recoloured so they stay readable.
      const logoBox = screen.getByTestId("carenest-logo").parentElement!;
      expect(logoBox).not.toHaveClass("bg-white");
      expect(logoBox.className).toContain("[&_.text-stone-900]:text-[#F7EFE4]!");

      // Top border and divider above bottom bar are rgba(255,255,255,0.12)
      const footerElement = container.querySelector("#footer")!;
      expect(footerElement).toHaveClass("border-t", "border-white/[0.12]");
    });
  });
});
