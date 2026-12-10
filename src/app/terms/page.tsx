import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — fiveplate",
  description: "The rules for using fiveplate.",
};

const EFFECTIVE_DATE = "May 15, 2026";
const CONTACT_EMAIL = "support@fiveplate.com";

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-bg text-ink">
      <div className="mx-auto max-w-2xl px-6 py-16">
        <Link href="/" className="text-sm text-ink-muted hover:text-ink">← fiveplate</Link>
        <h1 className="mt-6 font-display text-4xl">Terms of Service</h1>
        <p className="mt-2 text-sm text-ink-muted">Effective {EFFECTIVE_DATE}</p>

        <Section title="The short version">
          <p>
            fiveplate is a personal health analytics platform built around meal logging and a social feed. Be honest, be kind, don&apos;t break the law, don&apos;t use the AI output as medical advice. We can change the service. You can leave any time.
          </p>
        </Section>

        <Section title="1. Who&apos;s providing this service">
          <p>
            fiveplate (&ldquo;we,&rdquo; &ldquo;us&rdquo;) provides the mobile and web app at fiveplate.com (the &ldquo;Service&rdquo;). By creating an account or using the Service you agree to these Terms and our <Link className="underline" href="/privacy">Privacy Policy</Link>.
          </p>
        </Section>

        <Section title="2. Eligibility">
          <p>
            You must be at least 13 years old (16 in the EEA/UK) to use fiveplate. If you&apos;re using it on behalf of an organization, you represent that you have authority to bind that organization.
          </p>
        </Section>

        <Section title="3. Your account">
          <List>
            <li>You&apos;re responsible for activity on your account and for keeping your password secure.</li>
            <li>You can sign up with email + password, Apple, or Google. We rely on those providers to verify your email.</li>
            <li>You can delete your account at any time from Settings. Deletion is permanent — your meals, photos, comments, and follows are removed.</li>
          </List>
        </Section>

        <Section title="4. Your content">
          <p>
            You keep ownership of the photos, captions, and other content you post (&ldquo;Your Content&rdquo;). You grant fiveplate a worldwide, non-exclusive, royalty-free license to host, store, reproduce, modify (e.g. resize), and display Your Content as needed to run the Service — including showing it to other users in the feed, on your profile, and in competitions you join. This license ends when you delete the content or your account, except for backups that roll off on a normal schedule.
          </p>
          <p>
            You represent that Your Content is yours to post and doesn&apos;t violate anyone else&apos;s rights.
          </p>
        </Section>

        <Section title="5. Acceptable use">
          <p>You agree not to:</p>
          <List>
            <li>Post content that is illegal, hateful, harassing, sexually explicit, or that depicts violence or self-harm.</li>
            <li>Impersonate someone else or misrepresent who you&apos;re affiliated with.</li>
            <li>Scrape, crawl, or copy the Service or other users&apos; content without permission.</li>
            <li>Attempt to break, probe, or overload our systems, or interfere with other users.</li>
            <li>Use the Service to send spam, malware, or unsolicited promotional material.</li>
            <li>Submit photos that aren&apos;t actually food (e.g. to game competitions or streaks).</li>
            <li>Use automated means to inflate likes, follows, scores, or streaks.</li>
          </List>
          <p>
            We may remove content, suspend accounts, or terminate the Service for users who break these rules.
          </p>
        </Section>

        <Section title="6. AI macro analysis — not medical advice">
          <p>
            fiveplate uses AI (currently Google Gemini) to estimate calories and macronutrients from your meal photos. <strong>These estimates are approximate and can be wrong.</strong> They are for personal tracking and entertainment only. Do not rely on them for medical, dietary, or clinical decisions. If you have a medical condition, food allergy, eating disorder, or pregnancy-related dietary needs, consult a qualified professional.
          </p>
        </Section>

        <Section title="7. Competitions">
          <p>
            Competitions inside fiveplate are between users and are not games of chance. We may adjust scoring, disqualify entries, or end a competition early if we detect cheating or technical issues. No prizes are guaranteed unless explicitly stated in the competition&apos;s description.
          </p>
        </Section>

        <Section title="8. Purchases &amp; subscriptions">
          <p>
            If we offer paid features in the future, the terms of purchase will be presented at the point of sale, and payments will be handled by the Apple App Store, Google Play, or another listed provider under that provider&apos;s terms.
          </p>
        </Section>

        <Section title="9. Termination">
          <p>
            You can stop using fiveplate and delete your account at any time. We may suspend or terminate your account if you violate these Terms, if your account creates legal risk for us, or if we discontinue the Service. Sections that by their nature should survive termination (ownership, disclaimers, limitation of liability, governing law) will survive.
          </p>
        </Section>

        <Section title="10. Disclaimers">
          <p>
            The Service is provided &ldquo;as is&rdquo; and &ldquo;as available,&rdquo; without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, and non-infringement. We don&apos;t guarantee that the Service will be uninterrupted, error-free, or that AI estimates will be accurate.
          </p>
        </Section>

        <Section title="11. Limitation of liability">
          <p>
            To the maximum extent permitted by law, fiveplate will not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of profits, data, or goodwill, arising out of or in connection with the Service. Our total liability for any claim relating to the Service will not exceed the greater of (a) US$50 or (b) the amount you paid us in the 12 months before the claim.
          </p>
        </Section>

        <Section title="12. Indemnification">
          <p>
            You agree to indemnify and hold fiveplate harmless from claims, damages, and expenses (including reasonable legal fees) arising out of Your Content, your use of the Service, or your violation of these Terms.
          </p>
        </Section>

        <Section title="13. Changes to the Terms or Service">
          <p>
            We may update these Terms from time to time. If we make material changes, we&apos;ll notify you in-app or by email before they take effect. Continued use of the Service after the effective date means you accept the updated Terms. We may also add, change, or remove features at any time.
          </p>
        </Section>

        <Section title="14. Governing law">
          <p>
            These Terms are governed by the laws of the jurisdiction in which fiveplate is established, without regard to conflict-of-laws principles. Disputes will be resolved in the courts located in that jurisdiction, except where mandatory consumer-protection law gives you the right to sue locally.
          </p>
        </Section>

        <Section title="15. Apple App Store terms">
          <p>
            If you obtained the iOS app from the Apple App Store, you acknowledge that these Terms are between you and fiveplate (not Apple), that Apple has no obligation to provide support for the app, and that Apple is a third-party beneficiary of these Terms entitled to enforce them against you. Your use of the app must comply with the Apple Media Services Terms.
          </p>
        </Section>

        <Section title="16. Contact">
          <p>
            Questions: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        </Section>

        <p className="mt-12 text-sm text-ink-muted">
          See also: <Link className="underline" href="/privacy">Privacy Policy</Link> ·{" "}
          <Link className="underline" href="/support">Support</Link>
        </p>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl">{title}</h2>
      <div className="mt-3 space-y-3 text-ink leading-relaxed">{children}</div>
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc pl-6 space-y-2">{children}</ul>;
}
