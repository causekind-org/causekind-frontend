import { ContactPageClient } from "./ContactPageClient";
import { HomeContact } from "@/components/home/give/HomeContact";

export const metadata = {
  title: "Contact Us: Help With Donations and NGOs",
  description: "Reach the CauseKind team directly by email or phone — no bots, no middlemen.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  const schemaData = {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    "name": "Contact — CauseKind",
    "description": "Reach the CauseKind team directly by email or phone — no bots, no middlemen.",
    "url": "https://www.causekind.com/contact",
    "mainEntity": {
      "@type": "Organization",
      "name": "CauseKind",
      "url": "https://www.causekind.com",
      "logo": "https://www.causekind.com/logo-filled.webp",
      "contactPoint": {
        "@type": "ContactPoint",
        "contactType": "customer support",
        "email": "support@causekind.com",
        "url": "https://www.causekind.com/contact"
      }
    }
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaData) }}
      />
      <ContactPageClient />
      {/* The homepage contact form, reused (UI audit: /contact had only email and phone). */}
      <HomeContact />
    </>
  );
}
