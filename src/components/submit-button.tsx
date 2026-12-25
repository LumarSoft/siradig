"use client";

import { useFormStatus } from "react-dom";

type Props = { children: React.ReactNode; className?: string; pending?: boolean };

export function SubmitButton({ children, className = "btn btn-dark", pending: own = false }: Props) {
  const { pending: fromForm } = useFormStatus();
  const pending = own || fromForm;
  return (
    <button className={className} type="submit" disabled={pending} aria-busy={pending}>
      {children}
    </button>
  );
}
