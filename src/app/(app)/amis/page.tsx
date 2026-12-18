import { redirect } from "next/navigation";

// Ancienne page Amis : remplacée par le classement global.
export default function OldFriendsPage() {
  redirect("/classement");
}
