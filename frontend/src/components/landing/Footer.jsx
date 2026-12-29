import { Link } from 'react-router-dom';
import { 
  Apple, 
  Navigation
} from 'lucide-react';

import SocialBrandIcon from '../common/SocialBrandIcon';
import { SAMPLE_OFFICE_ADDRESSES, SAMPLE_WHATSAPP_NUMBER } from '../../data/publicContactData';

export default function Footer() {
  return (
    <footer data-event-footer className="bg-white border-t border-slate-200 text-slate-600 text-xs pt-16 pb-12 font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-12">
        
        {/* ===================================================================== */}
        {/* Main 4-Column Footer Grid matching PDF Screenshots                    */}
        {/* ===================================================================== */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          
          {/* ------------------------------------------------------------------- */}
          {/* Column 1: Brand Logo, Language, Global Addresses, Socials, Stores    */}
          {/* ------------------------------------------------------------------- */}
          <div className="lg:col-span-4 space-y-4">
            
            {/* Logo */}
            <Link to="/" className="flex items-center gap-1.5 group shrink-0">
              <span className="text-3xl font-black tracking-tighter text-slate-900">
                ninety<span className="text-cyan-500 font-extrabold">pte</span>
              </span>
              <span className="w-2 h-2 rounded-full bg-cyan-500 mb-2"></span>
            </Link>

            {/* Language Selector */}
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold cursor-pointer hover:text-cyan-600 transition">
              <Navigation className="w-3.5 h-3.5 text-cyan-500 rotate-45" />
              <span>English (English)</span>
            </div>

            <div className="space-y-3 text-[11px] text-slate-500 leading-relaxed pt-1">
              <h4 className="font-extrabold text-slate-800">Sample office addresses</h4>
              <div>
                <span className="font-extrabold text-slate-800 block">Melbourne</span>
                <span>{SAMPLE_OFFICE_ADDRESSES.melbourne}</span>
              </div>
              
              <div>
                <span className="font-extrabold text-slate-800 block">Adelaide</span>
                <span>{SAMPLE_OFFICE_ADDRESSES.adelaide}</span>
              </div>

              <div>
                <span className="font-extrabold text-slate-800 block">Hyderabad</span>
                <span>{SAMPLE_OFFICE_ADDRESSES.hyderabad}</span>
              </div>

              <div>
                <span className="font-extrabold text-slate-800 block">Sample WhatsApp number</span>
                <span>{SAMPLE_WHATSAPP_NUMBER}</span>
              </div>
            </div>

            {/* Social Icons matching Reference: YouTube, Facebook, Instagram, LinkedIn, X, Pinterest */}
            <div className="flex items-center gap-2.5 pt-2">
              {/* YouTube */}
              <a 
                href="#youtube" 
                className="w-7 h-7 rounded-full bg-slate-900 hover:bg-rose-600 text-white flex items-center justify-center transition shadow-2xs" 
                title="YouTube"
              >
                <SocialBrandIcon network="youtube" branded={false} className="w-3.5 h-3.5" />
              </a>

              {/* Facebook */}
              <a 
                href="#facebook" 
                className="w-7 h-7 rounded-full bg-slate-900 hover:bg-blue-600 text-white flex items-center justify-center transition shadow-2xs" 
                title="Facebook"
              >
                <SocialBrandIcon network="facebook" branded={false} className="w-3.5 h-3.5" />
              </a>

              {/* Instagram */}
              <a 
                href="#instagram" 
                className="w-7 h-7 rounded-full bg-slate-900 hover:bg-pink-600 text-white flex items-center justify-center transition shadow-2xs" 
                title="Instagram"
              >
                <SocialBrandIcon network="instagram" branded={false} className="w-3.5 h-3.5" />
              </a>

              {/* LinkedIn */}
              <a 
                href="#linkedin" 
                className="w-7 h-7 rounded-full bg-slate-900 hover:bg-sky-700 text-white flex items-center justify-center transition shadow-2xs" 
                title="LinkedIn"
              >
                <SocialBrandIcon network="linkedin" branded={false} className="w-3.5 h-3.5" />
              </a>

              {/* X (Twitter) */}
              <a 
                href="#x" 
                className="w-7 h-7 rounded-full bg-slate-900 hover:bg-slate-700 text-white flex items-center justify-center transition shadow-2xs" 
                title="X (Twitter)"
              >
                <SocialBrandIcon network="x" branded={false} className="w-3 h-3" />
              </a>

              {/* Pinterest */}
              <a 
                href="#pinterest" 
                className="w-7 h-7 rounded-full bg-slate-900 hover:bg-rose-700 text-white flex items-center justify-center transition shadow-2xs" 
                title="Pinterest"
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
                  <path d="M12 0a12 12 0 0 0-4.37 23.18c-.07-.95-.14-2.42.03-3.46.15-.94.99-4.21.99-4.21s-.25-.51-.25-1.26c0-1.18.69-2.06 1.54-2.06.73 0 1.08.55 1.08 1.2 0 .73-.47 1.83-.71 2.85-.2.85.43 1.54 1.27 1.54 1.52 0 2.69-1.6 2.69-3.92 0-2.05-1.47-3.48-3.58-3.48-2.44 0-3.87 1.83-3.87 3.72 0 .74.28 1.53.64 1.96.07.08.08.16.06.24-.07.28-.22.88-.25.99-.04.17-.14.21-.32.13-1.2-.56-1.95-2.31-1.95-3.72 0-3.03 2.2-5.81 6.35-5.81 3.33 0 5.92 2.38 5.92 5.56 0 3.32-2.09 5.99-5 5.99-.98 0-1.9-.51-2.21-1.11l-.6 2.3c-.22.84-.81 1.9-1.21 2.54A12 12 0 1 0 12 0z"/>
                </svg>
              </a>
            </div>

            {/* Mobile App Download Buttons matching Reference */}
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link 
                to="/mobile-app"
                className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition text-[11px] shadow-xs"
              >
                <Apple className="w-4 h-4 fill-current shrink-0" />
                <div className="text-left leading-tight">
                  <div className="text-[8px] uppercase tracking-wider text-slate-300">Download on the</div>
                  <div className="text-[10px] font-bold">App Store</div>
                </div>
              </Link>
              <Link 
                to="/mobile-app"
                className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition text-[11px] shadow-xs"
              >
                <span className="text-emerald-400 font-bold text-xs shrink-0">▶</span>
                <div className="text-left leading-tight">
                  <div className="text-[8px] uppercase tracking-wider text-slate-300">GET IT ON</div>
                  <div className="text-[10px] font-bold">Google Play</div>
                </div>
              </Link>
            </div>

          </div>

          {/* ------------------------------------------------------------------- */}
          {/* Column 2: PTE Academic / UKVI + PTE Acceptance Countries            */}
          {/* ------------------------------------------------------------------- */}
          <div className="lg:col-span-3 space-y-6">
            
            {/* Top Sub-section: PTE Academic / UKVI */}
            <div className="space-y-2.5">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">PTE Academic / UKVI</h4>
              <ul className="space-y-1.5 text-xs text-slate-500">
                <li><Link to="/about-pte" className="hover:text-cyan-600 transition">PTE Academic Exam</Link></li>
                <li><Link to="/pte-academic-ukvi-exam" className="hover:text-cyan-600 transition">PTE Academic UKVI Exam</Link></li>
                <li><Link to="/pte-academic-ukvi-exam-pattern" className="hover:text-cyan-600 transition">PTE Academic / UKVI Exam Pattern</Link></li>
                <li><Link to="/pte-score-calculator" className="hover:text-cyan-600 transition">PTE Academic / UKVI Score Calculator</Link></li>
                <li><Link to="/pte-academic-ukvi-mock-test" className="hover:text-cyan-600 transition">PTE Academic / UKVI Mock Test</Link></li>
                <li><Link to="/pte-speaking-practice" className="hover:text-cyan-600 transition">Speaking Practice</Link></li>
                <li><Link to="/pte-writing-practice" className="hover:text-cyan-600 transition">Writing Practice</Link></li>
                <li><Link to="/pte-reading-practice" className="hover:text-cyan-600 transition">Reading Practice</Link></li>
                <li><Link to="/pte-listening-practice" className="hover:text-cyan-600 transition">Listening Practice</Link></li>
              </ul>
            </div>

            {/* Bottom Sub-section: PTE Acceptance Countries */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">PTE Acceptance countries</h4>
              <ul className="space-y-1.5 text-xs text-slate-500">
                <li><Link to="/pte-for-canada" className="hover:text-cyan-600 transition">PTE for Canada</Link></li>
                <li><Link to="/pte-for-uk" className="hover:text-cyan-600 transition">PTE for UK</Link></li>
                <li><Link to="/pte-for-usa" className="hover:text-cyan-600 transition">PTE for USA</Link></li>
                <li><Link to="/pte-for-new-zealand" className="hover:text-cyan-600 transition">PTE for New Zealand</Link></li>
                <li><Link to="/pte-for-australia" className="hover:text-cyan-600 transition">PTE for Australia</Link></li>
                <li><Link to="/pte-for-ireland" className="hover:text-cyan-600 transition">PTE for Ireland</Link></li>
                <li><Link to="/pte-for-germany" className="hover:text-cyan-600 transition">PTE for Germany</Link></li>
                <li><Link to="/pte-for-singapore" className="hover:text-cyan-600 transition">PTE for Singapore</Link></li>
              </ul>
            </div>

          </div>

          {/* ------------------------------------------------------------------- */}
          {/* Column 3: PTE Core + Resources                                      */}
          {/* ------------------------------------------------------------------- */}
          <div className="lg:col-span-3 space-y-6">
            
            {/* Top Sub-section: PTE Core */}
            <div className="space-y-2.5">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">PTE Core</h4>
              <ul className="space-y-1.5 text-xs text-slate-500">
                <li><Link to="/pte-core" className="hover:text-cyan-600 transition">PTE Core Exam</Link></li>
                <li><Link to="/pte-core-exam-pattern" className="hover:text-cyan-600 transition">PTE Core Exam Pattern</Link></li>
                <li><Link to="/pte-core-score-calculator" className="hover:text-cyan-600 transition">PTE Core Score Calculator</Link></li>
                <li><Link to="/pte-core-mock-test" className="hover:text-cyan-600 transition">PTE Core Mock Test</Link></li>
                <li><Link to="/pte-core-speaking-practice" className="hover:text-cyan-600 transition">Speaking Practice</Link></li>
                <li><Link to="/pte-core-writing-practice" className="hover:text-cyan-600 transition">Writing Practice</Link></li>
                <li><Link to="/pte-core-reading-practice" className="hover:text-cyan-600 transition">Reading Practice</Link></li>
                <li><Link to="/pte-core-listening-practice" className="hover:text-cyan-600 transition">Listening Practice</Link></li>
              </ul>
            </div>

            {/* Bottom Sub-section: Resources */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">Resources</h4>
              <ul className="space-y-1.5 text-xs text-slate-500">
                <li><Link to="/pte-online-course" className="hover:text-cyan-600 transition">PTE Online Course</Link></li>
                <li><Link to="/mobile-app" className="hover:text-cyan-600 transition">PTE Practice Mobile App</Link></li>
                <li><Link to="/pte-material" className="hover:text-cyan-600 transition">PTE Material</Link></li>
                <li><Link to="/book-exam" className="hover:text-cyan-600 transition">How to Book PTE Exam</Link></li>
                <li><Link to="/who-accepts-pte" className="hover:text-cyan-600 transition">Who Accepts PTE</Link></li>
                <li><Link to="/on-test-day" className="hover:text-cyan-600 transition">On Test Day</Link></li>
                <li><Link to="/about-pte#comparison" className="hover:text-cyan-600 transition">PTE Academic vs PTE Core</Link></li>
                <li><Link to="/about-pte" className="hover:text-cyan-600 transition">PTE Video Tips</Link></li>
                <li><Link to="/about-pte" className="hover:text-cyan-600 transition">PTE Core Video Tips</Link></li>
              </ul>
            </div>

          </div>

          {/* ------------------------------------------------------------------- */}
          {/* Column 4: NinetyPTE + Pricing + Other + For Institute               */}
          {/* ------------------------------------------------------------------- */}
          <div className="lg:col-span-2 space-y-5">
            
            {/* NinetyPTE Sub-section */}
            <div className="space-y-2">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">NinetyPTE</h4>
              <ul className="space-y-1 text-xs text-slate-500">
                <li><Link to="/about-us" className="hover:text-cyan-600 transition">About us</Link></li>
                <li><Link to="/events" className="hover:text-cyan-600 transition">Events</Link></li>
                <li><Link to="/contact" className="hover:text-cyan-600 transition">Contact Us</Link></li>
              </ul>
            </div>

            {/* Pricing Sub-section */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">Pricing</h4>
              <ul className="space-y-1 text-xs text-slate-500">
                <li><Link to="/pricing?tab=subscription" className="hover:text-cyan-600 transition">Subscription Pricing</Link></li>
                <li><Link to="/pricing?tab=mock-test" className="hover:text-cyan-600 transition">Mock Test Pricing</Link></li>
              </ul>
            </div>

            {/* Other Sub-section */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">Other</h4>
              <ul className="space-y-1 text-xs text-slate-500">
                <li><Link to="/book-exam" className="hover:text-cyan-600 transition">PTE Voucher</Link></li>
                <li><Link to="/pte-jobs" className="hover:text-cyan-600 transition">PTE Jobs</Link></li>
                <li><Link to="/blog" className="hover:text-cyan-600 transition">Blog</Link></li>
                <li><Link to="/mobile-app" className="hover:text-cyan-600 transition">Android App</Link></li>
                <li><Link to="/mobile-app" className="hover:text-cyan-600 transition">iOS App</Link></li>
              </ul>
            </div>

            {/* For Institute Sub-section */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h4 className="font-extrabold text-slate-900 text-xs tracking-tight">For Institute</h4>
              <ul className="space-y-1 text-xs text-slate-500">
                <li><Link to="/business" className="hover:text-cyan-600 transition">PTE Institute Software</Link></li>
                <li><Link to="/business" className="hover:text-cyan-600 transition">IELTS Institute Software</Link></li>
                <li><Link to="/business" className="hover:text-cyan-600 transition">LANGUAGECERT Institute Software</Link></li>
                <li><Link to="/train-the-trainer" className="hover:text-cyan-600 transition">Train The Trainer</Link></li>
              </ul>
            </div>

          </div>

        </div>

        {/* ===================================================================== */}
        {/* Bottom Bar: Copyright, Legal Links & Independent Disclaimer          */}
        {/* ===================================================================== */}
        <div className="border-t border-slate-200/80 pt-8 space-y-3.5 text-[11px] text-slate-400">
          
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="font-medium text-slate-500">
              All rights reserved © NinetyPTE Education, 2026
            </p>
            
            <div className="flex flex-wrap gap-4 font-semibold text-slate-500">
              <Link to="/disclaimer" className="hover:text-cyan-600 transition">Disclaimer</Link>
              <Link to="/terms-conditions" className="hover:text-cyan-600 transition">Terms & Conditions</Link>
              <Link to="/privacy-policy" className="hover:text-cyan-600 transition">Privacy Policy</Link>
              <Link to="/refund-policy" className="hover:text-cyan-600 transition">Refund / Cancellation Policy</Link>
            </div>
          </div>

          <p className="text-center sm:text-left text-[10px] text-slate-400 leading-relaxed font-normal">
            NinetyPTE is an independent test preparation platform and is not affiliated with, endorsed by, or connected to Pearson Education Ltd or Pearson VUE.
          </p>
        </div>

      </div>
    </footer>
  );
}
