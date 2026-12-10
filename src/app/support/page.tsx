import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Support — fiveplate",
  description: "Get help with your fiveplate account, meals, and data.",
};

const CONTACT_EMAIL = "support@fiveplate.com";

export default function SupportPage() {
  return (
    <main className="min-h-screen bg-bg text-ink">
      <div className="mx-auto max-w-2xl px-6 py-16">
        <Link href="/" className="text-sm text-ink-muted hover:text-ink">← fiveplate</Link>
        <h1 className="mt-6 font-display text-4xl">Support</h1>
        <p className="mt-2 text-sm text-ink-muted">We read every message.</p>

        <Section title="Contact us">
          <p>
            Email <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and a
            human will reply within 2 business days. It helps if you include the email address on your
            account, your device (iPhone, Android, or web), and a screenshot if something looks wrong.
          </p>
        </Section>

        <Section title="Account help">
          <List>
            <li>
              <strong>Delete your account:</strong> Settings → Manage account → Delete account. This is
              permanent — your meals, photos, blood panels, comments, and follows are removed. See our{" "}
              <Link className="underline" href="/privacy">Privacy Policy</Link> for what happens to backups.
            </li>
            <li>
              <strong>Export your data:</strong> email {CONTACT_EMAIL} and we&apos;ll send you a copy of
              everything we hold on your account.
            </li>
            <li>
              <strong>Can&apos;t sign in:</strong> if you originally signed up with Apple or Google, use
              that same button rather than a password. If you used email and password, email us and we&apos;ll
              help you recover the account.
            </li>
            <li>
              <strong>Change your profile:</strong> username, display name, avatar, bio, and city are all
              editable from Settings.
            </li>
          </List>
        </Section>

        <Section title="Safety and moderation">
          <p>
            Every plate, comment, and profile can be reported from the ••• menu next to it, and any account
            can be blocked from the same menu. We review reports within 24 hours and remove content that
            breaches our <Link className="underline" href="/terms">Terms of Service</Link>. You can see and
            undo your blocks in Settings → Blocked accounts.
          </p>
          <p>
            To reach a human about a moderation decision, email {CONTACT_EMAIL} and tell us what was removed
            or restricted.
          </p>
        </Section>

        <Section title="Meals, macros, and blood panels">
          <List>
            <li>
              <strong>The macros look wrong:</strong> AI estimates are approximate. You can edit a meal&apos;s
              name and macros after logging it. They are for personal tracking only and are not medical advice.
            </li>
            <li>
              <strong>Delete a blood panel:</strong> open the Body tab and delete the individual panel — you
              don&apos;t need to delete your account. Blood panels are private and never appear on the feed.
            </li>
            <li>
              <strong>Turn off push notifications:</strong> disable them for fiveplate in your device settings
              at any time. In-app notifications keep working.
            </li>
          </List>
        </Section>

        <p className="mt-12 text-sm text-ink-muted">
          See also: <Link className="underline" href="/privacy">Privacy Policy</Link> ·{" "}
          <Link className="underline" href="/terms">Terms of Service</Link>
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
