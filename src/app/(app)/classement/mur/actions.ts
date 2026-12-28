"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { wallSeenCookie } from "@/lib/community/wall-seen";
import { getUserId } from "@/lib/supabase/server";

/** Le mur affiché à `at` a été vu : la pastille repart de zéro. */
export async function markWallSeen(at: string) {
  const seen = z.iso.datetime().parse(at);
  const userId = await getUserId();
  if (!userId) return;
  (await cookies()).set(wallSeenCookie(userId), seen, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 365 * 86_400,
    path: "/",
  });
}
