import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { PROMO_COUNTRIES } from '../../../frontend/src/promotions/promoPresets';

export default function PromoCountryPicker({ countries, onChange, darkMode, inputClass, children }) {
  const [customCode, setCustomCode] = useState('');
  const customCountries = countries
    .filter((code) => !PROMO_COUNTRIES.some((country) => country.code === code))
    .map((code) => ({ code }));
  const canAdd = /^[A-Z]{2}$/.test(customCode.trim()) && countries.length < 40;

  const addCountry = () => {
    if (!canAdd) return;
    const code = customCode.trim();
    if (!countries.includes(code)) onChange([...countries, code]);
    setCustomCode('');
  };

  return (
    <div className={`space-y-2.5 rounded-xl border p-3.5 ${darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/70'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
          <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-cyan-500" />
          Select Target Countries
        </span>
        {children}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[...PROMO_COUNTRIES, ...customCountries].map(({ code, name }) => {
          const selected = countries.includes(code);
          return (
            <button
              key={code}
              type="button"
              aria-pressed={selected}
              disabled={!selected && countries.length >= 40}
              onClick={() => onChange(selected ? countries.filter((item) => item !== code) : [...countries, code])}
              className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold disabled:opacity-50 ${
                selected ? 'border-cyan-500 bg-cyan-500 text-white'
                  : darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {name ? `${code} · ${name}` : code}
            </button>
          );
        })}
      </div>
      <div className="flex max-w-xs gap-2">
        <input
          aria-label="Custom country code"
          type="text"
          maxLength={2}
          value={customCode}
          onChange={(event) => setCustomCode(event.target.value.toUpperCase())}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addCountry();
            }
          }}
          placeholder="Any 2-letter code (e.g. BR)"
          className={inputClass}
        />
        <button
          type="button"
          disabled={!canAdd}
          onClick={addCountry}
          className="shrink-0 cursor-pointer rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
        >
          Add
        </button>
      </div>
    </div>
  );
}
