import { redirect } from "next/navigation";

// Anciens liens d'invitation : plus besoin d'être amis, tout le monde est dans le classement.
export default function OldInvitePage() {
  redirect("/classement");
}
