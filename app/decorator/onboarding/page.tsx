"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Check, ArrowRight } from "lucide-react";
import toast from "react-hot-toast";

const STEPS = [
  { id: 1, label: "Account Created", done: true },
  { id: 2, label: "Connect Stripe", done: false },
  { id: 3, label: "Customize Branding", done: false },
  { id: 4, label: "Go Live", done: false },
];

export default function DecoratorOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);

  return (
    <div className="min-h-screen bg-brand-grey flex flex-col items-center justify-center px-4 py-16">
      <div className="w-full max-w-xl">
        <div className="text-center mb-10">
          <Link href="/">
            <Image src="/zillions-logo-white.png" alt="Zillions" width={140} height={40} className="h-10 w-auto mx-auto invert" />
          </Link>
          <h1 className="font-display text-4xl tracking-widest mt-4">Let&apos;s Get You Set Up</h1>
          <p className="font-body text-brand-black/50 mt-2 text-sm">
            3 steps to your live storefront.
          </p>
        </div>

        {/* Progress steps */}
        <div className="flex items-center justify-between mb-10">
          {STEPS.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-subheading text-sm font-semibold ${
                s.id < step
                  ? "bg-green-600 text-white"
                  : s.id === step
                  ? "bg-brand-red text-white"
                  : "bg-brand-grey-dark text-brand-black/30"
              }`}>
                {s.id < step ? <Check className="w-4 h-4" /> : s.id}
              </div>
              <span className={`font-subheading text-xs uppercase tracking-wide hidden sm:block ${
                s.id === step ? "font-semibold text-brand-black" : "text-brand-black/40"
              }`}>
                {s.label}
              </span>
              {i < STEPS.length - 1 && (
                <div className="w-8 h-px bg-brand-grey-dark mx-2 hidden sm:block" />
              )}
            </div>
          ))}
        </div>

        {/* Step content */}
        <div className="bg-white border border-brand-grey-dark p-8">
          {step === 1 && (
            <div>
              <h2 className="font-display text-3xl tracking-widest mb-4">
                Your Storefront Is Ready
              </h2>
              <p className="font-body text-sm text-brand-black/60 mb-6 leading-relaxed">
                Your free storefront is live at <span className="font-semibold text-brand-black">yourname.zillions.ca</span>.
                Customers can browse the full catalog and place orders right now.
                Next step: connect your Stripe account so we can pay you.
              </p>
              <button
                onClick={() => setStep(2)}
                className="flex items-center gap-2 px-6 py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
              >
                Connect Stripe <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="font-display text-3xl tracking-widest mb-4">
                Connect Your Bank
              </h2>
              <p className="font-body text-sm text-brand-black/60 mb-2 leading-relaxed">
                We use Stripe Connect to send you your share of every order. It takes about 5 minutes.
              </p>
              <ul className="font-body text-sm text-brand-black/60 mb-6 space-y-1.5 pl-4 list-disc">
                <li>Verify your business details</li>
                <li>Add a bank account for payouts</li>
                <li>Get paid automatically for every fulfilled order</li>
              </ul>
              <div className="flex gap-3">
                <a
                  href="/api/decorator/stripe/connect"
                  className="flex items-center gap-2 px-6 py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
                >
                  Connect with Stripe <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setStep(3)}
                  className="px-6 py-3 border border-brand-grey-dark font-subheading text-sm font-semibold uppercase tracking-wide text-brand-black/50 hover:border-brand-black transition-colors"
                >
                  Skip for now
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="font-display text-3xl tracking-widest mb-4">
                Make It Yours
              </h2>
              <p className="font-body text-sm text-brand-black/60 mb-6 leading-relaxed">
                Head to your dashboard to upload your logo, set your brand colors, and configure pricing.
              </p>
              <button
                onClick={() => router.push("/decorator/dashboard")}
                className="flex items-center gap-2 px-6 py-3 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red transition-colors"
              >
                Go to Dashboard <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
