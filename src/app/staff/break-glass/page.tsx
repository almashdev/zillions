import { notFound } from "next/navigation";
import { env } from "@/server/env";

export const metadata = { title: "Emergency sign-in" };
export const dynamic = "force-dynamic";
const WHY: Record<string, string> = {
  hub: "The Almash sign-in is working. Sign in there instead.",
  locked: "Too many tries. Wait 15 minutes and try again.",
  refused: "That password or code is not right. Nothing was signed in."
};

// The emergency sign-in for an administrator while the Almash sign-in cannot be reached. The page exists only while
// BREAK_GLASS=1 is set on the server.
export default async function BreakGlass({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  if (!env.breakGlass) notFound();
  const why = WHY[(await searchParams).why ?? ""];
  const input = "w-full h-11 px-3 border border-brand-grey-dark font-body text-base text-brand-black bg-white";
  return (
    <main className="min-h-screen bg-brand-grey flex items-center justify-center p-4">
      <form action="/sso/break-glass" method="post" className="bg-white border border-brand-grey-dark p-6 w-full max-w-sm flex flex-col gap-4">
        <h1 className="font-display text-3xl tracking-widest">Emergency sign-in</h1>
        <p className="font-body text-sm">For an administrator, only while the Almash sign-in cannot be reached. Every try is recorded and the team is emailed when someone signs in. The session lasts one hour.</p>
        {why && <p role="alert" className="font-body text-sm text-brand-red">{why}</p>}
        <label className="block"><span className="block label-red mb-1">Password</span><input className={input} type="password" name="password" autoComplete="current-password" required /></label>
        <label className="block"><span className="block label-red mb-1">Code from your authenticator app</span><input className={input} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" required /></label>
        <button data-bm="primary" className="h-12 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Sign in</button>
      </form>
    </main>
  );
}
