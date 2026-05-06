import { useSEO } from "@/hooks/use-seo";

export default function PrivacyPolicyPage() {
  useSEO({
    title: "Privacy Policy | Nixron",
    description: "Privacy Policy for Nixron - Learn how we collect, use, and protect your information when you use our AI tools directory.",
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16" data-testid="page-privacy-policy">
      <h1 className="text-3xl font-bold tracking-tight mb-2" data-testid="text-privacy-title">Privacy Policy</h1>
      <p className="text-sm text-muted-foreground mb-10">Last updated: March 8, 2026</p>

      <div className="prose prose-sm dark:prose-invert max-w-none space-y-8 text-foreground/90">
        <section>
          <h2 className="text-xl font-semibold mb-3">1. Introduction</h2>
          <p className="leading-relaxed">
            Welcome to Nixron ("we," "our," or "us"). This Privacy Policy explains how we collect, use, disclose,
            and safeguard your information when you visit our website nixron.com (the "Site"). Please read this
            policy carefully. By using the Site, you agree to the collection and use of information in accordance
            with this policy.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">2. Information We Collect</h2>

          <h3 className="text-base font-medium mt-4 mb-2">Tool Research and Reviews</h3>
          <p className="leading-relaxed">
            The AI tool listings and reviews on the Site are researched and reviewed by our experts using both
            manual and automated methods. Our team evaluates tools through hands-on testing as well as
            technology-assisted analysis to ensure accurate, up-to-date information. When you visit the Site,
            we may also collect certain information about your device and usage, including your browser type,
            pages viewed, and the dates and times of your visits, to help us understand how visitors use the
            Site and improve the experience.
          </p>

          <h3 className="text-base font-medium mt-4 mb-2">Session Data</h3>
          <p className="leading-relaxed">
            We use session-based identifiers to enable features like the upvoting system. These identifiers are
            stored locally in your browser and are used solely to prevent duplicate votes. We do not use them to
            track you across other websites or to build personal profiles.
          </p>

          <h3 className="text-base font-medium mt-4 mb-2">Information You Provide</h3>
          <p className="leading-relaxed">
            We do not require you to create an account or provide personal information to browse the Site.
            If you contact us directly, we may receive additional information such as your name, email address,
            and the contents of your message.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">3. How We Use Your Information</h2>
          <p className="leading-relaxed mb-3">We use the information we collect to:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Operate and maintain the Site</li>
            <li>Improve and personalize the user experience</li>
            <li>Understand how visitors interact with the Site</li>
            <li>Prevent duplicate upvotes and ensure fair voting</li>
            <li>Monitor and analyze usage trends</li>
            <li>Detect and prevent technical issues or abuse</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">4. Cookies and Tracking Technologies</h2>
          <p className="leading-relaxed">
            The Site may use cookies and similar tracking technologies to enhance your experience. Cookies are
            small data files stored on your device. We use essential cookies for site functionality (such as
            remembering your theme preference). You can instruct your browser to refuse all cookies or to indicate
            when a cookie is being sent. However, some features of the Site may not function properly without cookies.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">5. Third-Party Links</h2>
          <p className="leading-relaxed">
            The Site contains links to third-party websites and AI tools. We are not responsible for the privacy
            practices or content of these external sites. We encourage you to review the privacy policies of any
            third-party sites you visit through links on our Site. Our listing or review of a tool does not
            constitute an endorsement of that tool's privacy practices.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">6. Data Sharing and Disclosure</h2>
          <p className="leading-relaxed mb-3">
            We do not sell, trade, or rent your personal information to third parties. We may share information in
            the following limited circumstances:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>To comply with legal obligations or respond to lawful requests</li>
            <li>To protect our rights, privacy, safety, or property</li>
            <li>With service providers who assist in operating the Site, subject to confidentiality agreements</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">7. Data Security</h2>
          <p className="leading-relaxed">
            We implement reasonable administrative, technical, and physical security measures to protect the
            information we collect. However, no method of transmission over the Internet or electronic storage
            is 100% secure. While we strive to protect your information, we cannot guarantee its absolute security.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">8. Children's Privacy</h2>
          <p className="leading-relaxed">
            The Site is not directed to children under 13 years of age. We do not knowingly collect personal
            information from children under 13. If we become aware that we have collected personal information
            from a child under 13, we will take steps to delete such information.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">9. Your Rights</h2>
          <p className="leading-relaxed">
            Depending on your location, you may have certain rights regarding your personal information, including
            the right to access, correct, or delete information we hold about you. Since we collect minimal personal
            data and do not require accounts, most users will not have identifiable data stored on our systems. If you
            have questions about your data, please contact us using the information below.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">10. Changes to This Policy</h2>
          <p className="leading-relaxed">
            We may update this Privacy Policy from time to time. Any changes will be posted on this page with an
            updated "Last updated" date. Your continued use of the Site after changes are posted constitutes your
            acceptance of the revised policy.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">11. Contact Us</h2>
          <p className="leading-relaxed">
            If you have any questions or concerns about this Privacy Policy, please contact us at{" "}
            <a href="mailto:privacy@nixron.com" className="text-primary hover:underline" data-testid="link-privacy-email">
              privacy@nixron.com
            </a>.
          </p>
        </section>
      </div>
    </div>
  );
}
