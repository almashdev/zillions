import type { Metadata } from "next";
import { FamilyPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { metaFor, pageFor } from "@/lib/seo/routes";

// REQ-028: /decoration/<...> pages are generated from src/lib/seo; an unknown combination answers 404.
interface Props { params: Promise<{ slug: string[] }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> { await siteData(); return metaFor("decoration", (await params).slug); }
export default async function Page({ params }: Props) { await siteData(); return <FamilyPage page={pageFor("decoration", (await params).slug).page} />; }
