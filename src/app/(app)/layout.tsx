import Link from "next/link";
import { logout } from "@/app/actions";
import { Brand } from "@/components/brand";
import { Nav } from "@/components/nav";
import { getProfile, hasConsent, requireUser } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Layouts do not re-run on every navigation: each page checks access again.
  const user = await requireUser();
  const ready = hasConsent(user) && (await getProfile(user.id)) !== null;
  return (
    <>
      <header className="nav">
        <div className="container nav-inner">
          <Link href="/facturas"><Brand /></Link>
          {ready ? <Nav /> : <form action={logout}><button className="link" type="submit">Salir</button></form>}
        </div>
      </header>
      <main className="container page">{children}</main>
    </>
  );
}
