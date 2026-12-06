"use client";

import {
  Button,
  Card,
  CardContent,
  CardTitle,
  Field,
  FieldDescription,
  FieldError,
  Input,
  Typography,
} from "anvilui";
import { setup } from "@/app/actions/auth";
import { PASSWORD_MIN_LENGTH } from "@/lib/types";
import { useFormAction } from "@/lib/use-form-action";

export function SetupForm() {
  const { formProps, pending, message, error, invalid } = useFormAction(setup);
  return (
    <Card className="auth-card">
      <CardTitle as="h1" type="h5">
        Welcome to Doable
      </CardTitle>
      <CardContent>
        <form {...formProps} className="form">
          <Typography className="muted">
            Create the first account. It&apos;s an admin, so it can add everyone else.
          </Typography>
          <Field invalid={invalid("username")}>
            <Input
              label="Username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              required
              autoFocus
            />
            <FieldDescription>You can log in with it or with your email.</FieldDescription>
            <FieldError match={invalid("username")}>{error("username")}</FieldError>
          </Field>
          <Field invalid={invalid("email")}>
            <Input label="Email" name="email" type="email" autoComplete="email" required />
            <FieldError match={invalid("email")}>{error("email")}</FieldError>
          </Field>
          <Field invalid={invalid("password")}>
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              required
            />
            <FieldDescription>At least {PASSWORD_MIN_LENGTH} characters.</FieldDescription>
            <FieldError match={invalid("password")}>{error("password")}</FieldError>
          </Field>
          <Field invalid={invalid("confirmPassword")}>
            <Input
              label="Confirm password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
            />
            <FieldError match={invalid("confirmPassword")}>{error("confirmPassword")}</FieldError>
          </Field>
          {message && (
            <Card color="error" role="alert">
              <CardContent>{message}</CardContent>
            </Card>
          )}
          <Button type="submit" loading={pending}>
            Create account
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
