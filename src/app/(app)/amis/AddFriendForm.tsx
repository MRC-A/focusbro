"use client";

import { useActionState } from "react";
import { inputClass } from "@/components/Field";
import { requestFriend, type FriendState } from "./actions";

export function AddFriendForm() {
  const [state, action, pending] = useActionState<FriendState, FormData>(requestFriend, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-2">
      <label htmlFor="username" className="text-sm text-muted">
        Ajouter par pseudo
      </label>
      <div className="flex gap-2">
        <input
          id="username"
          name="username"
          autoCapitalize="none"
          autoCorrect="off"
          placeholder="pseudo"
          required
          className={inputClass}
        />
        <button type="submit" disabled={pending} className="h-12 shrink-0 rounded-xl border border-line px-4 font-semibold disabled:opacity-60">
          Ajouter
        </button>
      </div>
      <p role="status" className={`text-sm ${state.status === "error" ? "text-warn" : "text-accent"}`}>
        {state.message}
      </p>
    </form>
  );
}
