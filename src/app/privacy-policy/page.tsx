import type { Metadata } from "next";
import InfoPage, { InfoSection } from "@/components/InfoPage";

export const metadata: Metadata = {
  title: "Privacy Policy | Kairos Bookshop",
};

export default function PrivacyPolicy() {
  return (
    <InfoPage current="/privacy-policy" title="Privacy policy" updated="July 2026">
      <InfoSection title="Information we collect">
        <p>When you create an account, place an order, or subscribe to our newsletter, we collect personal information such as your name, email address, phone number, and shipping address. We also collect payment information through our secure payment processor; we do not store credit card details on our servers.</p>
      </InfoSection>
      <InfoSection title="How we use your information">
        <p>Your information is used to process orders, deliver books, send order confirmations, respond to inquiries, and occasionally send newsletters if you have opted in. We do not sell or share your personal data with third parties for their marketing purposes.</p>
      </InfoSection>
      <InfoSection title="Data security">
        <p>We implement industry-standard security measures to protect your personal data. All payment transactions are encrypted via SSL and processed through PCI-compliant gateways.</p>
      </InfoSection>
      <InfoSection title="Your rights">
        <p>You have the right to access, correct, or delete your personal data at any time. You may unsubscribe from marketing emails using the link provided in each email or by contacting us directly.</p>
      </InfoSection>
      <InfoSection title="Contact">
        <p>For privacy-related inquiries, email us at <a href="mailto:info@kairosbookshop.org" className="text-primary font-medium">info@kairosbookshop.org</a> or call <a href="tel:+2348135672235" className="text-primary font-medium">+234 813 567 2235</a>.</p>
      </InfoSection>
    </InfoPage>
  );
}
