import { MapPin } from 'lucide-react';
import { GLOBAL_OFFICES } from '../../data/landingData';

export default function GlobalPresenceSection() {
  return (
    <section className="py-20 bg-slate-50 border-t border-slate-200/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-12">
        
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold tracking-wider uppercase text-cyan-600">
            Our Global Presence
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Supporting PTE Candidates Worldwide
          </h2>
          <p className="text-slate-600 text-xs sm:text-sm">
            Sample office addresses by region.
          </p>
        </div>

        {/* Office Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {GLOBAL_OFFICES.map((office) => (
            <div 
              key={office.country}
              className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs hover:shadow-md transition"
            >
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">{office.flag}</span>
                <h3 className="font-extrabold text-slate-900 text-base">{office.country}</h3>
              </div>

              <div className="text-xs font-bold text-slate-800 mb-2">{office.name}</div>

              <div className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-cyan-600 mt-0.5" />
                <span>{office.address}</span>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
