"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { ActionResult } from "./types";

/**
 * Submits a form to a server action and keeps its errors. Spread `formProps`
 * on the <form> and show `message` above the buttons. For each field:
 *
 *   <Field invalid={invalid(name)}>
 *     <Input name={name} … />
 *     <FieldError match={invalid(name)}>{error(name)}</FieldError>
 *   </Field>
 *
 * which shows the server's error when there is one, and the browser's own
 * (required, too short, …) otherwise. A field's error clears once it's edited.
 *
 * Uses onSubmit rather than <form action>, because React resets a form after
 * an action, which would wipe what the user typed when there's an error.
 */
export function useFormAction(
  action: (formData: FormData) => Promise<ActionResult>,
  onSuccess?: (form: HTMLFormElement) => void,
) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const errors = result && !result.ok ? (result.errors ?? {}) : {};

  return {
    pending,
    message: result && !result.ok ? result.message : undefined,
    error: (name: string) => errors[name],
    /** For Field's `invalid` and FieldError's `match`: on for a server error, else left to the browser. */
    invalid: (name: string) => (errors[name] ? true : undefined),
    /** Clears the result, e.g. when the form is shown again. */
    reset: () => setResult(null),
    formProps: {
      onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const formData = new FormData(form);
        startTransition(async () => {
          // An action that redirects never returns here.
          const next = await action(formData);
          setResult(next);
          if (next.ok) onSuccess?.(form);
        });
      },
      onChange(event: FormEvent<HTMLFormElement>) {
        const name = (event.target as HTMLInputElement).name;
        if (result && !result.ok && (result.errors?.[name] || result.message)) {
          setResult({ ...result, message: undefined, errors: { ...result.errors, [name]: undefined } });
        }
      },
    },
  };
}
