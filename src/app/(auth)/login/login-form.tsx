"use client";

import { Button, Card, CardContent, CardTitle, Field, FieldError, Input } from "anvilui";
import { login } from "@/app/actions/auth";
import { useFormAction } from "@/lib/use-form-action";

export function LoginForm() {
  const { formProps, pending, message } = useFormAction(login);
  return (
    <Card className="auth-card">
      <CardTitle as="h1" type="h5">
        Log in to Doable
      </CardTitle>
      <CardContent>
        <form {...formProps} className="form">
          <Field>
            <Input
              label="Username or email"
              name="identifier"
              autoComplete="username"
              autoCapitalize="none"
              required
              autoFocus
            />
            <FieldError />
          </Field>
          <Field>
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
            <FieldError />
          </Field>
          {message && (
            <Card color="error" role="alert">
              <CardContent>{message}</CardContent>
            </Card>
          )}
          <Button type="submit" loading={pending}>
            Log in
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
