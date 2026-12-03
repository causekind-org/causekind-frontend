'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Shield, FileText, Award } from 'lucide-react';
import { CertificateCard } from './CertificateCard';
import { SahasLogo } from './SahasLogo';
import styles from './TrustCredibility.module.css';

/**
 * The trust's registration and tax certificates, restored 2026-10-16 at the
 * owner's request. This is the certificates block of the old TrustCredibility
 * section (deleted in 21a6e21), copied as it was; the rest of that section
 * (fund allocation) stays removed per the 2026-10-08 "no Trust section" call,
 * and it sits on the page background rather than its own band.
 */
export function TrustCertificates() {
  return (
    <section className="py-8 md:min-h-[calc(100dvh_-_max(var(--ck-nav-h,0px),3.5rem))] md:py-12 lg:py-16" aria-label="Trust certificates">
      <div className="max-w-[90rem] mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <div className="hidden md:block max-w-2xl mb-14">
            <SahasLogo size={48} className="mb-4" />
            <span className="inline-block text-xs font-bold tracking-wider uppercase text-amber-900 dark:text-amber-200 mb-4 bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300/60 dark:border-amber-700/50 px-3.5 py-1 rounded-full shadow-xs">
              Trust &amp; Credibility
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground leading-tight">
              See how your money is looked after.
            </h2>
          </div>

          <div className={styles.mobileTrustHeading}>
            <p>Sahas Charitable Trust</p>
            <h2>Trust, on record.</h2>
            <span>See our certificates.</span>
          </div>

          <div className={`${styles.certificates} grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 mb-14`}>
            <CertificateCard
              title="12A Registration Certificate"
              mobileSummary={{ title: '12A', subtitle: 'Charitable institution' }}
              description="Shows that the government accepts us as a charity under Section 12AB of the Income Tax Act."
              icon={<Award className="w-7 h-7" />}
              benefits={[
                'No income tax on the trust',
                'Accepted as a charity',
                'Form 10AD approved (12AB)'
              ]}
              documentUrl="/certificates/12A Approval Order_1083926425(1)_20122025.pdf"
              imageUrl="/certificates/12a-approval-page-1.webp"
              extraImages={[
                '/certificates/12a-approval-page-2.webp',
                '/certificates/12a-approval-page-3.webp',
                '/certificates/12a-approval-page-4.webp'
              ]}
            />

            <CertificateCard
              title="80G Tax Exemption Certificate"
              mobileSummary={{ title: '80G', subtitle: 'Donation tax certificate' }}
              description="Lets you save tax on 50% of what you give, under Section 80G."
              icon={<FileText className="w-7 h-7" />}
              benefits={[
                'Save tax on 50% of your gift',
                'Valid across India',
                'Form 10AD approved'
              ]}
              documentUrl="/certificates/80G Approval Order_1083926453(1)_20122025.pdf"
              imageUrl="/certificates/80g-approval-page-1.webp"
              extraImages={[
                '/certificates/80g-approval-page-2.webp',
                '/certificates/80g-approval-page-3.webp',
                '/certificates/80g-approval-page-4.webp'
              ]}
            />

            <CertificateCard
              title="Trust Registration Certificate"
              mobileSummary={{ title: 'Trust registration', subtitle: 'Legal registration document', wide: true }}
              description="The official paper that set up Sahas Charitable Trust."
              icon={<Shield className="w-7 h-7" />}
              benefits={[
                'Legally registered',
                'Allowed to work as a trust',
                'Follows the rules'
              ]}
              documentUrl="/certificates/trust-registration.webp"
              imageUrl="/certificates/trust-registration.webp"
              extraImages={[]}
            />
          </div>

          <div className="hidden md:inline-flex items-center gap-3 px-5 py-3 rounded-full bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300/60 dark:border-amber-700/50 text-amber-950 dark:text-amber-100 text-sm font-semibold shadow-xs">
            <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            Checked charity partner
          </div>
        </motion.div>
      </div>
    </section>
  );
}
