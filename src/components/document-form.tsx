"use client";

import { useState } from "react";
import { reviewDocument } from "@/app/actions";
import { CATEGORIES, CATEGORY_INFO, isKindOf, KIND_INFO, kindsOf, MONTHS, type Category, type Kind } from "@/lib/categories";
import { RECEIPT_TYPES } from "@/lib/receipt";
import { MoneyInput } from "./money-input";
import { SubmitButton } from "./submit-button";
import { useFormAction } from "./use-form-action";

export type DocumentValues = {
  id: string;
  category: Category;
  kind: Kind | null;
  issuerCuit: string;
  receiptType: number | null;
  pointOfSale: number | null;
  receiptNumber: number | null;
  issueDate: string;
  periodMonth: number | null;
  amount: string;
};

export function DocumentForm({ values, source }: { values: DocumentValues; source: "qr" | "qr-edited" | "manual" }) {
  const { state, pending, formProps } = useFormAction(reviewDocument, {});
  const [category, setCategory] = useState(values.category);
  const [kind, setKind] = useState(values.kind);
  const kinds = kindsOf(category);
  const isDomestic = category === "domestic";
  const amountHelp = category === "health" ? "Solo lo que pagaste de tu bolsillo, sin lo que cubren tus aportes." : isKindOf(category, kind) && KIND_INFO[kind].amountHelp;
  const known = values.receiptType === null || values.receiptType in RECEIPT_TYPES;
  return (
    <form {...formProps} className="card stack stack-lg">
      <input type="hidden" name="id" value={values.id} />
      {source === "qr" && <p className="origin"><span className="hl">Leído del QR</span> Son los datos que trae la factura.</p>}
      {source === "qr-edited" && <p className="origin"><span className="hl">Leído del QR</span> y corregido por vos.</p>}

      <div className="field">
        <label className="label" htmlFor="category">Rubro</label>
        <select className="input" id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_INFO[c].name}</option>)}
        </select>
      </div>
      {kinds.length > 0 && (
        <fieldset className="field">
          <legend className="label">¿Qué es?</legend>
          <div className="choice">
            {kinds.map((k) => (
              <label key={k}><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} /><span>{KIND_INFO[k].name}</span></label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="field">
        <label className="label" htmlFor="issuerCuit">{CATEGORY_INFO[category].issuerLabel}</label>
        <input className="input mono" id="issuerCuit" name="issuerCuit" inputMode="numeric" autoComplete="off" defaultValue={values.issuerCuit} />
      </div>
      <div className="field-row">
        <div className="field">
          <label className="label" htmlFor="issueDate">{isDomestic ? "Fecha de pago" : "Fecha de la factura"}</label>
          <input className="input mono" id="issueDate" name="issueDate" type="date" min="2025-12-01" max="2027-01-31" defaultValue={values.issueDate} />
        </div>
        <div className="field">
          <label className="label" htmlFor="periodMonth">Mes de 2026 al que corresponde</label>
          <select className="input" id="periodMonth" name="periodMonth" defaultValue={values.periodMonth ?? ""}>
            <option value="">El de la fecha</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="amount">Monto, en pesos</label>
        {amountHelp && <p className="help">{amountHelp}</p>}
        <MoneyInput id="amount" name="amount" defaultValue={values.amount} />
      </div>

      {!isDomestic && (
        <div className="field-row field-row-3">
          <div className="field">
            <label className="label" htmlFor="receiptType">Tipo</label>
            <select className="input" id="receiptType" name="receiptType" defaultValue={values.receiptType ?? ""}>
              <option value="">Sin dato</option>
              {!known && <option value={values.receiptType!}>Código {values.receiptType}</option>}
              {Object.entries(RECEIPT_TYPES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="pointOfSale">Punto de venta</label>
            <input className="input mono" id="pointOfSale" name="pointOfSale" inputMode="numeric" maxLength={5} defaultValue={values.pointOfSale ?? ""} />
          </div>
          <div className="field">
            <label className="label" htmlFor="receiptNumber">Número</label>
            <input className="input mono" id="receiptNumber" name="receiptNumber" inputMode="numeric" maxLength={8} defaultValue={values.receiptNumber ?? ""} />
          </div>
        </div>
      )}

      {state.error && <p className="notice notice-warn" role="alert">{state.error}</p>}
      <SubmitButton pending={pending} className="btn btn-dark btn-block">Los datos están bien</SubmitButton>
    </form>
  );
}
