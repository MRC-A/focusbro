"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";

/** Partage le lien de l'appli : il suffit de créer un compte pour apparaître dans le classement. */
export function ShareAppButton() {
  const [message, setMessage] = useState<string | null>(null);

  async function share() {
    const url = `${window.location.origin}/login`;
    const text = "Rejoins-moi sur FocusBro, on se tire la bourre au classement de régularité :";
    try {
      if (navigator.share) {
        await navigator.share({ title: "FocusBro", text, url });
        return;
      }
    } catch {
      // Partage annulé.
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Lien copié, envoie-le à tes potes.");
    } catch {
      setMessage(url);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={share} className={buttonClass.secondary}>
        Inviter des potes
      </button>
      {message && (
        <p role="status" className="text-center text-sm text-muted">
          {message}
        </p>
      )}
    </div>
  );
}
