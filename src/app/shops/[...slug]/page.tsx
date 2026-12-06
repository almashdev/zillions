import type { Metadata } from "next";
import { ShopsPage, shopsMetadata } from "@/features/shops/ShopsPage";
import { siteData } from "@/server/settings";

// REQ-082: /shops/<method>/<angle>[/in/<place>] is built when asked; an unknown address answers 404.
interface Props { params: Promise<{ slug: string[] }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> { await siteData(); return shopsMetadata((await params).slug); }
export default async function Page({ params }: Props) { await siteData(); return <ShopsPage parts={(await params).slug} />; }
