import { redirect } from "next/navigation";
import { requireDeanPage } from "@/lib/auth/pageGuards";

export default async function DeanIndexPage() {
  await requireDeanPage();
  redirect("/dean/dashboard");
}
