"use client";

import Image from "next/image";
import { useFormState, useFormStatus } from "react-dom";
import { adminLogin } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
    >
      {pending ? "..." : "Enter"}
    </button>
  );
}

export default function AdminLoginForm() {
  const [state, formAction] = useFormState(adminLogin, null);

  return (
    <div className="min-h-screen bg-brand-black flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white p-8">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/zillions logo white.png" alt="Zillions" width={120} height={32} className="h-8 w-auto invert" />
          <span className="font-subheading text-sm text-brand-black/40 uppercase tracking-widest">Admin</span>
        </div>
        <form action={formAction} className="flex flex-col gap-4">
          <div>
            <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
              Password
            </label>
            <input
              required
              type="password"
              name="password"
              autoComplete="current-password"
              autoFocus
              className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
            />
          </div>
          {state?.error && (
            <p className="font-body text-sm text-red-600">{state.error}</p>
          )}
          <SubmitButton />
        </form>
      </div>
    </div>
  );
}
