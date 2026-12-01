import React from 'react';
import { Camera, MapPin, Truck, Award, ArrowRight } from 'lucide-react';

const STEPS = [
  { icon: Camera, color: 'bg-rose-500', title: 'Capture & Report', desc: 'Snap a photo of overflowing waste and submit a quick mobile report.' },
  { icon: MapPin, color: 'bg-[var(--primary)]', title: 'Pin on Campus Map', desc: 'Tag your exact campus bin location so MRF teams know where to go.' },
  { icon: Truck, color: 'bg-[var(--gold)]', title: 'MRF Dispatch Action', desc: 'Staff receive real-time alerts and dispatch collectors for clearance.' },
  { icon: Award, color: 'bg-amber-500', title: 'Claim Eco-Points', desc: 'Earn non-redeemable participation points and unlock certificates.' },
];

export const HowItWorksTimeline: React.FC = () => {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-b border-gray-200 bg-white sm:scroll-mt-0">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-24">
        {/* Section header */}
        <div className="mb-8 text-center sm:mb-14">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
            Simple 4-Step Process
          </p>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900 sm:text-3xl">
            How SORT Works
          </h2>
        </div>

        {/* Horizontal Timeline */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-4">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            const isLast = i === STEPS.length - 1;
            return (
              <div key={i} className="relative flex items-start gap-4 text-left sm:flex-col sm:items-center sm:gap-0 sm:text-center">
                {/* Step Number + Icon */}
                <div className="shrink-0">
                  <div className="mb-4 hidden h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-xs font-black text-gray-400 sm:flex">
                    {i + 1}
                  </div>

                  <div className={`relative flex h-12 w-12 items-center justify-center rounded-2xl ${step.color} text-white shadow-lg sm:mb-5 sm:h-14 sm:w-14`}>
                    <Icon size={22} strokeWidth={1.8} className="sm:h-6 sm:w-6" />
                    <span className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[9px] font-black text-gray-500 shadow-sm ring-1 ring-gray-200 sm:hidden">
                      {i + 1}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div className="min-w-0 flex-1 sm:flex-none">
                  <h3 className="mb-1 text-sm font-bold text-gray-900 sm:mb-2">{step.title}</h3>
                  <p className="text-[12px] leading-relaxed text-gray-500 sm:mx-auto sm:max-w-[200px]">{step.desc}</p>
                </div>

                {/* Vertical connector (mobile only) */}
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-6 left-6 top-12 w-px -translate-x-1/2 bg-gray-200 sm:hidden"
                  />
                )}

                {/* Arrow connector (hidden on mobile) */}
                {!isLast && (
                  <div className="absolute -right-4 top-8 hidden lg:block">
                    <ArrowRight size={16} className="text-gray-300" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
