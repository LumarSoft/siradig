"use client";

import { requestLogin } from "@/app/actions";
import { SubmitButton } from "./submit-button";
import { useFormAction } from "./use-form-action";

export function LoginForm({ invite }: { invite?: string }) {
  const { state, pending, formProps } = useFormAction(requestLogin, {});
  if (state.sent)
    return (
      <div className="card stack" role="status">
        <h2>Revisá tu mail.</h2>
        <p className="muted">
          Si <b>{state.sent}</b> tiene acceso, le llega un enlace. Sirve una sola vez y vence en 15 minutos. Si no lo ves, fijate en correo no deseado.
        </p>
        {state.devLink && (
          <div className="notice notice-warn stack">
            <p>Modo desarrollo: el enlace aparece acá.</p>
            <a className="btn btn-dark" href={state.devLink}>Abrir el enlace</a>
          </div>
        )}
      </div>
    );
  return (
    <form {...formProps} className="stack">
      {invite && <input type="hidden" name="invite" value={invite} />}
      <label className="field" htmlFor="email">
        <span className="label">Tu mail</span>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required placeholder="tu@mail.com" />
      </label>
      {state.error && <p className="notice notice-warn" role="alert">{state.error}</p>}
      <SubmitButton pending={pending} className="btn btn-dark btn-block">Mandame el enlace</SubmitButton>
    </form>
  );
}
