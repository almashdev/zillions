"use client";

import { useActionState } from "react";
import { adminLogin } from "./actions";

export default function AdminLoginForm() {
  const [state, formAction, pending] = useActionState(adminLogin, null);

  return (
    <div className="min-h-screen bg-brand-black flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white p-8">
        <div className="mb-6">
          <span className="font-display text-2xl tracking-widest text-brand-red">ZILLIONS</span>
          <span className="ml-2 font-subheading text-sm text-brand-black/40 uppercase tracking-widest">Admin</span>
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
          <button
            type="submit"
            disabled={pending}
            className="w-full py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50"
          >
            {pending ? "..." : "Enter"}
          </button>
        </form>
      </div>
    </div>
  );
}
