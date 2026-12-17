import { LoginForm } from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-5">
      <div>
        <h1 className="font-display text-4xl font-bold tracking-tight">Discipline</h1>
        <p className="mt-2 text-muted">La régularité avant tout. Muscu, cardio, et tes amis pour te tenir.</p>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-cardio/40 p-3 text-sm text-cardio">
          Le lien a expiré ou a déjà servi. Demandes-en un nouveau.
        </p>
      )}
      <LoginForm />
    </main>
  );
}
