import { EntryForm } from "@/components/EntryForm";

export default function Home() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-lg font-semibold text-neutral-900">
        Saisie du jour
      </h1>
      <EntryForm />
    </div>
  );
}
