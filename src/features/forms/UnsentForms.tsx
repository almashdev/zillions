"use client";
import { useEffect } from "react";
import { forgetUnsent, LeadsSetup } from "@almash/kit/leads/capture";
import { COOKIE_KEY } from "@/features/layout/CookieBanner";
import { useTenant } from "@/features/providers/TenantProvider";

const onlyNeeded = () => { try { return localStorage.getItem(COOKIE_KEY) === "essential"; } catch { return false; } };
/** Once, around every page: a form with a CaptureForm in it keeps the contact of a person who leaves before sending. Not in a print
 *  shop's store, and not for a visitor who chose "only what is needed": what they typed before that choice is deleted. */
export function UnsentForms() {
  const { is_platform: ours } = useTenant();
  useEffect(() => {
    const chose = () => { if (onlyNeeded()) forgetUnsent(); };
    window.addEventListener("almash:consent", chose);
    return () => window.removeEventListener("almash:consent", chose);
  }, []);
  return <LeadsSetup brand="Zillions" endpoint="/api/lead/typed" allowed={() => ours && !onlyNeeded()} />;
}
