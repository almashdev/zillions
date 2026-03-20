import { Header } from "./Header";
import { Footer } from "./Footer";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { getTenantFromHeaders } from "@/lib/tenant";

export async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const tenant = await getTenantFromHeaders();

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1">{children}</main>
      <Footer tenant={tenant} />
      <ChatWidget />
    </div>
  );
}
