import { ServicePage } from "@/features/services/ServicePage";
import { SERVICES } from "@/features/services/content";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/services/screen-printing");
export default async function Page() { await siteData(); return <ServicePage c={SERVICES["screen-printing"]!} />; }
