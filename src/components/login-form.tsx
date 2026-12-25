"use client";

import { requestLogin } from "@/app/actions";
import { SubmitButton } from "./submit-button";
import { useFormAction } from "./use-form-action";

export function LoginForm() {
  const { state, pending, formProps } = useFormAction(requestLogin, {});
  if (state.sent)
    return (
      <div className="card stack" role="status">
        <h2>Revisá tu mail.</h2>
        <p className="muted">
          Le mandamos un enlace a <b>{state.sent}</b>. Sirve una sola vez y vence en 15 minutos. Si no lo ves, fijate en correo no deseado.
        </p>
        {state.devLink && (
          <div className="notice notice-warn stack">
            <p>Modo desarrollo: todavía no hay un servicio de mail conectado, así que el enlace aparece acá.</p>
            <a className="btn btn-dark" href={state.devLink}>Abrir el enlace</a>
          </div>
        )}
      </div>
    );
  return (
    <form {...formProps} className="stack">
      <label className="field" htmlFor="email">
        <span className="label">Tu mail</span>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required placeholder="tu@mail.com" />
      </label>
      {state.error && <p className="notice notice-warn" role="alert">{state.error}</p>}
      <SubmitButton pending={pending} className="btn btn-dark btn-block">Mandame el enlace</SubmitButton>
    </form>
  );
}
