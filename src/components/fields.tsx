"use client";

import { useState } from "react";
import type { Block, Field } from "@/lib/guide";

function CopyButton({ field }: { field: Field }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(field.value);
      setState("copied");
    } catch {
      setState("failed"); // the value is still there to select by hand
    }
  }
  return (
    <button className="copy" type="button" data-state={state} onClick={copy} aria-label={`Copiar ${field.label}: ${field.value}`}>
      <span aria-live="polite">{{ idle: "Copiar", copied: "Copiado", failed: "Copialo a mano" }[state]}</span>
    </button>
  );
}

/** Data for one part of a SiRADIG screen, in the order it asks for it. */
export function Fields({ fields }: { fields: Field[] }) {
  return (
    <ul className="fields">
      {fields.map((field) => (
        <li key={field.label} className={`fields-${field.kind}`}>
          <div>
            <small>{field.label}</small>
            <span className={field.kind === "own" ? undefined : "value"}>
              {field.kind === "pick" && <i>Elegí </i>}
              {field.kind === "copy" ? <b className="mono">{field.value}</b> : field.value}
              {field.note && <em>{field.note}</em>}
            </span>
          </div>
          {field.kind === "copy" && <CopyButton field={field} />}
          {field.kind === "own" && <span className="yours">Lo ponés vos</span>}
        </li>
      ))}
    </ul>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, i) => (
    <section className="block" key={`${block.title}-${i}`}>
      <h4>{block.title}</h4>
      <Fields fields={block.fields} />
    </section>
  ));
}
