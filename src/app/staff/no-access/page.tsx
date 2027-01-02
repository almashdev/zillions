export const metadata = { title: "No access" };

const WHY: Record<string, string> = { ended: "Your access to Zillions ended. Ask an administrator if that is not right.", suspended: "Your access to Zillions is paused. Ask an administrator to restore it.", no_second_factor: "Sign in at the Almash hub with your second step, then try again.",
  unknown_role: "Your Almash account has no role at Zillions yet. Ask an administrator to add one.", role: "Your Almash account has no role at Zillions yet. Ask an administrator to add one." };

export default async function NoAccess({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const why = (await searchParams).why ?? "";
  return (
    <main className="max-w-lg mx-auto px-4 py-24 text-center">
      <h1 className="font-display text-5xl tracking-widest mb-4">Sign-in did not finish</h1>
      <p className="font-body mb-6">{WHY[why] ?? "The sign-in could not be completed. Start again from the button below."}</p>
      <a data-bm="primary" href="/sso/start" className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Sign in again</a>
    </main>
  );
}
