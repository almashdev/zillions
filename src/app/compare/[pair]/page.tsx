import type { Metadata } from "next";
import { FamilyPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { metaFor, pageFor } from "@/lib/seo/routes";

// REQ-028: /compare/<a>-vs-<b> compares two decoration methods or two decoration locations.
interface Props { params: Promise<{ pair: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> { await siteData(); return metaFor("compare", [(await params).pair]); }
export default async function Page({ params }: Props) { await siteData(); return <FamilyPage page={pageFor("compare", [(await params).pair])} />; }
