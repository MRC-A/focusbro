"use client";

import { useState, useTransition } from "react";
import { createInvite } from "./actions";

export function InviteButton() {
  const [pending, start] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function invite() {
    start(async () => {
      const { code, error } = await createInvite();
      if (!code) return setMessage(error ?? "Erreur.");
      const url = `${window.location.origin}/amis/rejoindre/${code}`;
      setLink(url);
      const text = "Rejoins-moi sur FocusBro pour qu'on se motive à garder le rythme :";
      try {
        if (navigator.share) {
          await navigator.share({ title: "FocusBro", text, url });
          setMessage("Invitation partagée.");
          return;
        }
      } catch {
        // Partage annulé : on garde le lien affiché.
      }
      try {
        await navigator.clipboard.writeText(url);
        setMessage("Lien copié. Envoie-le à tes amis.");
      } catch {
        setMessage("Copie le lien ci-dessous.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={invite}
        disabled={pending}
        className="h-12 rounded-xl bg-accent font-semibold text-bg disabled:opacity-60"
      >
        {pending ? "Création du lien…" : "Inviter des amis"}
      </button>
      {link && (
        <input
          readOnly
          value={link}
          aria-label="Lien d'invitation"
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 w-full rounded-xl border border-line bg-bg px-3 text-sm text-muted"
        />
      )}
      <p role="status" className="text-sm text-muted">
        {message}
      </p>
    </div>
  );
}
