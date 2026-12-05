import type { Metadata } from "next";
import { FamilyPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { metaFor, pageFor } from "@/lib/seo/routes";

// REQ-028: /compare/<a>-vs-<b> compares two decoration methods or two placements; place and use-case variants follow it.
interface Props { params: Promise<{ slug: string[] }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> { await siteData(); return metaFor("compare", (await params).slug); }
export default async function Page({ params }: Props) { await siteData(); return <FamilyPage page={pageFor("compare", (await params).slug).page} />; }
