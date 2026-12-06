import { ShopsHub, shopsHubMetadata } from "@/features/shops/ShopsPage";
import { siteData } from "@/server/settings";

export const generateMetadata = async () => { await siteData(); return shopsHubMetadata(); };
export default async function Page() { await siteData(); return <ShopsHub />; }
