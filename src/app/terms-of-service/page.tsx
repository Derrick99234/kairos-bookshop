import type { Metadata } from "next";
import InfoPage, { InfoSection } from "@/components/InfoPage";

export const metadata: Metadata = {
  title: "Terms of Service | Kairos Bookshop",
};

export default function TermsOfService() {
  return (
    <InfoPage current="/terms-of-service" title="Terms of service" updated="July 2026">
      <InfoSection title="Use of our site">
        <p>By accessing Kairos Bookshop, you agree to use the site for lawful purposes only. You may not use the site to distribute harmful content, infringe on intellectual property, or engage in fraudulent activities.</p>
      </InfoSection>
      <InfoSection title="Account responsibility">
        <p>You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account. Please notify us immediately of any unauthorized use.</p>
      </InfoSection>
      <InfoSection title="Pricing & availability">
        <p>All prices are listed in the currency selected at checkout and are subject to change without notice. We reserve the right to cancel orders affected by pricing errors or stock unavailability.</p>
      </InfoSection>
      <InfoSection title="Intellectual property">
        <p>All content on this site, including book titles, descriptions, images, and logos, is the property of Kairos Bookshop and Gospel Pillars International. Unauthorized reproduction or distribution is prohibited.</p>
      </InfoSection>
      <InfoSection title="Limitation of liability">
        <p>Kairos Bookshop shall not be liable for any indirect, incidental, or consequential damages arising from the use of our site or products.</p>
      </InfoSection>
    </InfoPage>
  );
}
