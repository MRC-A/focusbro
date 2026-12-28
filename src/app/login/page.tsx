import { Barbell } from "@/components/Barbell";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-5">
      <div>
        <Barbell sessions={["muscu", "cardio", "muscu"]} goal={4} label="FocusBro" />
        <h1 className="font-display mt-6 text-[42px] font-extrabold leading-none tracking-[-0.025em]">FocusBro</h1>
        <p className="mt-3 text-[17px] text-muted">Charge ta semaine, une séance à la fois. Muscu et cardio au même endroit.</p>
      </div>
      {error && (
        <p role="alert" className="text-[15px] text-warn">
          Le lien a expiré ou a déjà servi. Demandes-en un nouveau.
        </p>
      )}
      <LoginForm />
    </main>
  );
}
