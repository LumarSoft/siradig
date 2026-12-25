"use client";

import { saveProfile } from "@/app/actions";
import { MoneyInput } from "./money-input";
import { SubmitButton } from "./submit-button";
import { useFormAction } from "./use-form-action";

export type ProfileValues = {
  monthlyGross: string;
  spouse: boolean | null;
  children: number;
  cuil: string;
  paysRent: boolean | null;
  ownsProperty: boolean | null;
  paysHealth: boolean | null;
  paysEducation: boolean | null;
  paysDomestic: boolean | null;
};

function YesNo({ name, label, help, value }: { name: string; label: string; help?: string; value: boolean | null }) {
  return (
    <fieldset className="field">
      <legend className="label">{label}</legend>
      {help && <p className="help">{help}</p>}
      <div className="choice">
        <label><input type="radio" name={name} value="si" defaultChecked={value === true} required /><span>Sí</span></label>
        <label><input type="radio" name={name} value="no" defaultChecked={value === false} /><span>No</span></label>
      </div>
    </fieldset>
  );
}

export function ProfileForm({ values, isNew }: { values: ProfileValues; isNew: boolean }) {
  const { state, pending, formProps } = useFormAction(saveProfile, {});
  return (
    <form {...formProps} className="stack stack-lg">
      <section className="card stack stack-lg">
        <h2>Tu sueldo y tu familia</h2>
        <div className="field">
          <label className="label" htmlFor="monthlyGross">Tu sueldo bruto por mes</label>
          <p className="help" id="gross-help">El de arriba del recibo, antes de los descuentos. Si cambió en el año, poné un promedio.</p>
          <MoneyInput id="monthlyGross" name="monthlyGross" defaultValue={values.monthlyGross} aria-describedby="gross-help" />
        </div>
        <YesNo name="spouse" label="¿Tenés cónyuge a cargo?" help="Cuenta si sus ingresos del año no superan $6.019.671." value={values.spouse} />
        <div className="field">
          <label className="label" htmlFor="children">Hijos menores de 18 a tu cargo</label>
          <input className="input" id="children" name="children" type="number" inputMode="numeric" min={0} max={20} defaultValue={values.children} />
        </div>
      </section>

      <section className="card stack stack-lg">
        <h2>Tus gastos de 2026</h2>
        <YesNo name="paysRent" label="¿Alquilás la casa donde vivís?" value={values.paysRent} />
        <YesNo name="ownsProperty" label="¿Sos dueño, aunque sea en parte, de algún inmueble?" help="ARCA solo permite restar el 40% del alquiler a quien no es dueño de ninguno." value={values.ownsProperty} />
        <YesNo name="paysHealth" label="¿Pagás prepaga de tu bolsillo?" help="Además de lo que ya te descuentan del sueldo." value={values.paysHealth} />
        <YesNo name="paysEducation" label="¿Pagás estudios de hijos de hasta 24 años?" value={values.paysEducation} />
        <YesNo name="paysDomestic" label="¿Tenés a alguien registrado trabajando en tu casa?" value={values.paysDomestic} />
      </section>

      <section className="card stack">
        <div className="field">
          <label className="label" htmlFor="cuil">Tu CUIL <span className="muted">(opcional)</span></label>
          <p className="help" id="cuil-help">Lo usamos solo para avisarte si una factura está a nombre de otra persona.</p>
          <input className="input mono" id="cuil" name="cuil" inputMode="numeric" autoComplete="off" defaultValue={values.cuil} aria-describedby="cuil-help" />
        </div>
      </section>

      {state.error && <p className="notice notice-warn" role="alert">{state.error}</p>}
      <SubmitButton pending={pending} className="btn btn-dark btn-block">{isNew ? "Seguir" : "Guardar"}</SubmitButton>
    </form>
  );
}
