"use client";

import { startTransition, useActionState, type FormEvent } from "react";

/**
 * useActionState for forms that must keep what was typed when there is an error.
 * React empties a form after running its `action`, so the submit is handled here.
 * `action` stays as the fallback while JavaScript is loading.
 */
export function useFormAction<State>(fn: (state: Awaited<State>, form: FormData) => Promise<State>, initial: Awaited<State>) {
  const [state, dispatch, pending] = useActionState(fn, initial);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  };
  return { state, pending, formProps: { action: dispatch, onSubmit } };
}
