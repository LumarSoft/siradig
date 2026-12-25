import type { Metadata } from "next";
import { ProfileForm } from "@/components/profile-form";
import { amountText } from "@/lib/format";
import { getProfile, requireConsent } from "@/server/session";

export const metadata: Metadata = { title: "Preguntas" };

export default async function QuestionsPage() {
  const user = await requireConsent();
  const p = await getProfile(user.id);
  return (
    <div className="column">
      <h1>Unas preguntas. <span className="soft">Dos minutos.</span></h1>
      <p className="lead">Con esto armamos la lista de lo que tenés que juntar. Lo podés cambiar después.</p>
      <ProfileForm
        isNew={!p}
        values={{
          monthlyGross: amountText(p?.monthlyGross ?? null),
          spouse: p?.spouse ?? null,
          children: p?.children ?? 0,
          cuil: p?.cuil ?? "",
          paysRent: p?.paysRent ?? null,
          ownsProperty: p?.ownsProperty ?? null,
          paysHealth: p?.paysHealth ?? null,
          paysEducation: p?.paysEducation ?? null,
          paysDomestic: p?.paysDomestic ?? null,
        }}
      />
    </div>
  );
}
