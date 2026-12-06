import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasUsers } from "@/lib/users";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <>
      <Suspense>
        <RedirectAway />
      </Suspense>
      <LoginForm />
    </>
  );
}

/** Sends logged-in users to the app, and everyone to setup while there are no users. */
async function RedirectAway() {
  // Reads the session cookie first, which also keeps this out of the build.
  if (await getCurrentUser()) redirect("/");
  if (!(await hasUsers())) redirect("/setup");
  return null;
}
