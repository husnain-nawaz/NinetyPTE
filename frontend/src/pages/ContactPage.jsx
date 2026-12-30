import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PUBLIC_SUPPORT_EMAIL, SAMPLE_WHATSAPP_NUMBER } from '../data/publicContactData';
import { ChevronRight, Headphones, MessageSquare, Percent } from 'lucide-react';
import ContactSupportForm from './ContactSupportForm';

export default function ContactPage() {
  const [formOpen, setFormOpen] = useState(false);
  const supportButton = useRef(null);

  function closeForm() {
    setFormOpen(false);
    supportButton.current?.focus();
  }

  return (
    <div className="min-h-screen bg-white text-slate-800 font-sans relative selection:bg-cyan-500 selection:text-white">
      
      {/* ========================================================================= */}
      {/* 1. HERO HEADER                                                            */}
      {/* ========================================================================= */}
      <section className="pt-12 pb-10 bg-gradient-to-b from-cyan-50/40 via-white to-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-3">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight">
            Contact us
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-normal">
            Get in touch and let us know how we can help.
          </p>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 2. THREE CONTACT CHANNELS (3-Card Grid matching PDF Screenshot)           */}
      {/* ========================================================================= */}
      <section className="pb-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            
            {/* Card 1: WhatsApp and email support */}
            <div className="bg-white rounded-3xl p-7 border-2 border-slate-100 hover:border-cyan-200 shadow-sm hover:shadow-xl transition-all duration-200 flex flex-col justify-between space-y-6 group">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600 shadow-xs group-hover:scale-105 transition-transform">
                  <Headphones className="w-6 h-6 stroke-[2.2]" />
                </div>
                
                <h3 className="text-lg font-black text-slate-900 tracking-tight">
                  WhatsApp
                </h3>
                
                <p className="text-xs text-slate-500 leading-relaxed font-normal">
                  Sample number <span className="font-semibold">{SAMPLE_WHATSAPP_NUMBER}</span>
                </p>
              </div>

              <div>
                <a
                  href={`mailto:${PUBLIC_SUPPORT_EMAIL}`}
                  className="inline-flex items-center gap-1 px-5 py-2.5 rounded-full bg-[#00c2cb] hover:bg-[#00a8b5] text-white font-extrabold text-xs shadow-xs transition active:scale-95"
                >
                  <span>Email Support</span>
                  <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </a>
              </div>
            </div>

            {/* Card 2: Leave a Message */}
            <div className="bg-white rounded-3xl p-7 border-2 border-slate-100 hover:border-cyan-200 shadow-sm hover:shadow-xl transition-all duration-200 flex flex-col justify-between space-y-6 group">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600 shadow-xs group-hover:scale-105 transition-transform">
                  <MessageSquare className="w-6 h-6 stroke-[2.2]" />
                </div>
                
                <h3 className="text-lg font-black text-slate-900 tracking-tight">
                  Leave a Message
                </h3>
                
                <p className="text-xs text-slate-500 leading-relaxed font-normal">
                  Feel free to send us your queries or leave a message, and we'll get back to you.
                </p>
              </div>

              <div>
                <button
                  ref={supportButton}
                  type="button"
                  onClick={() => setFormOpen((previous) => !previous)}
                  aria-controls="contact-support-form"
                  aria-expanded={formOpen}
                  className="inline-flex items-center gap-1 px-5 py-2.5 rounded-full bg-[#00c2cb] hover:bg-[#00a8b5] text-white font-extrabold text-xs shadow-xs transition active:scale-95 cursor-pointer"
                >
                  <span>Get Support</span>
                  <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </div>
            </div>

            {/* Card 3: Institute Software Sales */}
            <div className="bg-white rounded-3xl p-7 border-2 border-slate-100 hover:border-cyan-200 shadow-sm hover:shadow-xl transition-all duration-200 flex flex-col justify-between space-y-6 group">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600 shadow-xs group-hover:scale-105 transition-transform">
                  <Percent className="w-6 h-6 stroke-[2.2]" />
                </div>
                
                <h3 className="text-lg font-black text-slate-900 tracking-tight">
                  Institute Software Sales
                </h3>
                
                <p className="text-xs text-slate-500 leading-relaxed font-normal">
                  We'd love to talk about how we can work together.
                </p>
              </div>

              <div>
                <Link
                  to="/business"
                  className="inline-flex items-center gap-1 px-5 py-2.5 rounded-full bg-[#00c2cb] hover:bg-[#00a8b5] text-white font-extrabold text-xs shadow-xs transition active:scale-95"
                >
                  <span>Contact Sales</span>
                  <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </Link>
              </div>
            </div>

          </div>

          <ContactSupportForm open={formOpen} onClose={closeForm} />

        </div>
      </section>

      {/* ========================================================================= */}
      {/* 3. JOIN OUR COMMUNITY SECTION (Matching PDF Screenshot Bottom)            */}
      {/* ========================================================================= */}
      <section className="py-16 bg-slate-50/60 border-t border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-12">
          
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Join Our Community
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 max-w-5xl mx-auto">
            
            {/* Left Column: Telegram */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-1 h-5 bg-cyan-500 rounded-full"></span>
                <h3 className="text-lg font-black text-slate-900 tracking-tight">
                  Telegram
                </h3>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
                Become part of a thriving community of thousands of PTE aspirants and expert trainers ready to support you with all your exam-related questions. Get insights, and access tips for success in your PTE journey.
              </p>

              <ul className="space-y-2 pt-1 text-xs font-bold text-cyan-600">
                <li>
                  <a href="#telegram-academic" className="hover:underline flex items-center gap-1">
                    <span>•</span>
                    <span>PTE Academic / UKVI</span>
                  </a>
                </li>
                <li>
                  <a href="#telegram-core" className="hover:underline flex items-center gap-1">
                    <span>•</span>
                    <span>PTE Core</span>
                  </a>
                </li>
              </ul>
            </div>

            {/* Right Column: WhatsApp Channel */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-1 h-5 bg-cyan-500 rounded-full"></span>
                <h3 className="text-lg font-black text-slate-900 tracking-tight">
                  WhatsApp Channel
                </h3>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal">
                WhatsApp channel details will be posted here when available.
              </p>
            </div>

          </div>

        </div>
      </section>

    </div>
  );
}
