import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasUsers } from "@/lib/users";
import { SetupForm } from "./setup-form";

export default function SetupPage() {
  return (
    <>
      <Suspense>
        <RedirectWhenSetUp />
      </Suspense>
      <SetupForm />
    </>
  );
}

/** Setup is only for the very first user. */
async function RedirectWhenSetUp() {
  // Reads the session cookie first, which also keeps this out of the build.
  if (await getCurrentUser()) redirect("/");
  if (await hasUsers()) redirect("/login");
  return null;
}
