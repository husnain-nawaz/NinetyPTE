import HeroSection from '../components/landing/HeroSection';
import FeaturesSection from '../components/landing/FeaturesSection';
import GlobalStatsSection from '../components/landing/GlobalStatsSection';
import ProductTabsSection from '../components/landing/ProductTabsSection';
import PTEInfoSections from '../components/landing/PTEInfoSections';
import SuccessStoriesSection from '../components/landing/SuccessStoriesSection';
import InstituteSoftwareSection from '../components/landing/InstituteSoftwareSection';
import GlobalPresenceSection from '../components/landing/GlobalPresenceSection';
import FAQSection from '../components/landing/FAQSection';
import EventThemeSurface from '../theme/EventThemeSurface';
import { useTheme } from '../theme/themeContext';

export default function LandingPage() {
  const { effectiveTheme } = useTheme();
  const sections = {
    features: <FeaturesSection />,
    stats: <GlobalStatsSection />,
    products: <ProductTabsSection />,
    guides: <PTEInfoSections />,
    stories: <SuccessStoriesSection />,
    institutes: <InstituteSoftwareSection />,
    regions: <GlobalPresenceSection />,
    faq: <FAQSection />,
  };

  if (effectiveTheme.eventDesign) return <EventThemeSurface surface="LandingPage" sections={sections} />;

  return (
    <>
      <HeroSection />
      {sections.features}
      {sections.stats}
      {sections.products}
      {sections.guides}
      {sections.stories}
      {sections.institutes}
      {sections.regions}
      {sections.faq}
    </>
  );
}
