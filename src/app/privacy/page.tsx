import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — fiveplate",
  description: "How fiveplate collects, uses, and protects your data.",
};

const EFFECTIVE_DATE = "July 28, 2026";
const CONTACT_EMAIL = "support@fiveplate.com";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-bg text-ink">
      <div className="mx-auto max-w-2xl px-6 py-16">
        <Link href="/" className="text-sm text-ink-muted hover:text-ink">← fiveplate</Link>
        <h1 className="mt-6 font-display text-4xl">Privacy Policy</h1>
        <p className="mt-2 text-sm text-ink-muted">Effective {EFFECTIVE_DATE}</p>

        <Section title="Summary">
          <p>
            fiveplate is a personal health analytics platform built around meal logging and a social feed. We collect the
            minimum data needed to give you AI macro analysis, a personal diary,
            and a social feed. We don&apos;t sell your data. You can delete your
            account and all associated data from inside the app at any time.
          </p>
        </Section>

        <Section title="Information we collect">
          <List>
            <li><strong>Account info:</strong> email, username, display name, password hash, and (optionally) avatar, bio, city, and dietary preferences.</li>
            <li><strong>Sign-in providers:</strong> if you sign in with Apple or Google we receive a verified email and a provider user ID. We do not receive your password.</li>
            <li><strong>Meal data:</strong> photos you upload, AI-generated macros (calories, protein, carbs, fat), meal names, captions, and timestamps.</li>
            <li><strong>Health data you choose to upload:</strong> if you use the blood-panel feature, we receive the lab report file (photo or PDF) you upload and the individual markers parsed from it — for example LDL, HbA1c, or haemoglobin — along with the date of the sample and the lab&apos;s name. Blood panels are private to your account and are never shown on the feed or to other users.</li>
            <li><strong>Body metrics you enter:</strong> height, weight, age, sex, activity level and goals, if you fill them in to get macro targets.</li>
            <li><strong>Hydration:</strong> water you log, and your daily water goal.</li>
            <li><strong>Approximate and precise location, only when you tag a place:</strong> when you attach a restaurant or place to a meal, we use your device location to find nearby places and we store the coordinates of the place you pick alongside that meal. Location is requested only in that flow, you can decline it, and you can log meals without a place.</li>
            <li><strong>Social activity:</strong> likes, comments, saves, follows, competition memberships and scores.</li>
            <li><strong>Safety data:</strong> if you report content or block an account, we store the report, the reason you chose, any note you write, and a copy of the reported content so our team can review it. Reports are not shown to the person you reported.</li>
            <li><strong>Device &amp; technical:</strong> IP address (for rate-limiting and fraud prevention), device platform (iOS/Android/web), and basic request logs. If you opt into push notifications, we store a device push token.</li>
          </List>
          <p>
            We do not collect your contacts or your browsing history outside fiveplate. We do not use any of the above for advertising, and we never sell it.
          </p>
        </Section>

        <Section title="Apple Health and Health Connect">
          <p>
            If you connect Apple Health (iOS) or Health Connect (Android), fiveplate reads four things: active energy burned,
            basal energy burned, step count, and body weight. We use them on your device to show your energy balance — what
            you ate measured against what you burned.
          </p>
          <p>
            <strong>This data never leaves your device.</strong> It is not uploaded to our servers, not sent to our AI
            provider, and not shared with anyone. It is not used for advertising, and it is never shared with data brokers
            or sold. Connecting is entirely optional and every screen in the app works without it — you can revoke access at
            any time in Apple Health or Health Connect, and fiveplate stops reading it immediately.
          </p>
        </Section>

        <Section title="How we use it">
          <List>
            <li>To run your account and the core product (logging meals, showing your diary, surfacing the feed).</li>
            <li>To send your meal photos to our AI provider (Google Gemini) to estimate macros. Photos are sent over TLS and are not used by Google to train models.</li>
            <li>To send any blood-panel file you upload to the same AI provider (Google Gemini) so it can be read into individual markers, and to show you how those markers trend over time. Lab files are sent over TLS and are not used to train models.</li>
            <li>To send you in-app and (with consent) push notifications about likes, comments, follows, and competitions.</li>
            <li>To review reports, act on violations of our Terms, and keep blocked accounts apart.</li>
            <li>To investigate abuse, prevent spam, and enforce our Terms.</li>
            <li>To produce anonymous, aggregated product metrics.</li>
          </List>
        </Section>

        <Section title="Sharing">
          <p>We share data with a small set of processors who operate under contract:</p>
          <List>
            <li><strong>Cloudflare R2</strong> — meal photo and avatar storage.</li>
            <li><strong>Google Gemini API</strong> — image analysis for macros, and parsing of blood-panel files you upload.</li>
            <li><strong>Google Places</strong> — restaurant and place search, when you tag a place on a meal.</li>
            <li><strong>Database / cache providers</strong> — managed Postgres and Redis for our application data.</li>
            <li><strong>Apple Push / Firebase Cloud Messaging</strong> — delivery of push notifications, if enabled.</li>
          </List>
          <p>
            We do not sell personal data. We do not share data with advertisers. We may disclose data when required by law or to protect our users.
          </p>
        </Section>

        <Section title="What other users see">
          <p>
            Your username, display name, avatar, bio, city, meals you post, any place you tag on a meal, and your
            competition activity are visible to other fiveplate users.
          </p>
          <p>
            Private to you: your email, password, push token, macro goals, body metrics, any blood panel you upload and the
            markers parsed from it, anything read from Apple Health or Health Connect, and any report you file.
          </p>
        </Section>

        <Section title="Reporting, blocking, and moderation">
          <p>
            Every plate, comment and profile in fiveplate can be reported from the ••• menu next to it, and any account can
            be blocked from the same menu. Blocking is mutual: neither of you will see the other&apos;s plates, comments or
            profile, and any follow between you is removed. You can see and undo your blocks in Settings → Blocked accounts.
          </p>
          <p>
            We review reports within 24 hours and remove content that breaches our Terms, which prohibit harassment, hate
            speech, nudity, graphic violence, spam, impersonation, and content promoting self-harm or disordered eating.
            Repeat violations lose the account. To reach a human about a moderation decision, email {CONTACT_EMAIL}.
          </p>
        </Section>

        <Section title="Retention">
          <p>
            We keep your account data until you delete your account. When you tap <em>Delete account</em> in Settings, we permanently remove your user record, meals, photos, blood panels and their markers, body metrics, likes, comments, follows, competition entries, blocks, and notifications. Cached copies on edge CDNs roll off within 30 days. Backups containing your data are overwritten on a rolling 30-day cycle. You can also delete an individual blood panel at any time from the Body tab without deleting your account.
          </p>
        </Section>

        <Section title="Your rights">
          <List>
            <li><strong>Access &amp; export:</strong> email {CONTACT_EMAIL} and we&apos;ll send you a copy of your data.</li>
            <li><strong>Correction:</strong> edit your profile from Settings.</li>
            <li><strong>Deletion:</strong> Settings → Manage account → Delete account.</li>
            <li><strong>Withdraw consent:</strong> disable push notifications in your device settings at any time.</li>
          </List>
          <p>
            If you are in the EEA/UK, you have rights under the GDPR including the right to lodge a complaint with your local supervisory authority. If you are in California, you have rights under the CCPA/CPRA. To exercise any of these rights, email {CONTACT_EMAIL}.
          </p>
        </Section>

        <Section title="Children">
          <p>
            fiveplate is not directed to children under 13 (or under 16 in the EEA/UK). We do not knowingly collect data from children. If you believe a child has created an account, email {CONTACT_EMAIL} and we will remove it.
          </p>
        </Section>

        <Section title="Security">
          <p>
            Passwords are hashed with bcrypt. Traffic is encrypted with TLS. Access tokens are short-lived and rotated. No system is perfectly secure — please use a unique password and notify us if you suspect your account has been compromised.
          </p>
        </Section>

        <Section title="Changes">
          <p>
            We&apos;ll update the effective date above when this policy changes. Material changes will be announced in-app before they take effect.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            Questions or requests: <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        </Section>

        <p className="mt-12 text-sm text-ink-muted">
          See also: <Link className="underline" href="/terms">Terms of Service</Link> ·{" "}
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
