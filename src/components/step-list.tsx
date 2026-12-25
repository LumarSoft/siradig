"use client";

import Link from "next/link";
import { startTransition, useOptimistic, useRef, useState } from "react";
import { setLoaded } from "@/app/actions";
import type { Loaded, Step } from "@/lib/guide";
import { exactMoney } from "@/lib/format";
import { Blocks } from "./fields";

const isPending = (step: Step) => !step.blocked && step.loaded !== "yes";
const LABEL: Record<Loaded, string> = { no: "Falta", yes: "Cargado", changed: "Cambió" };
const STYLE: Record<Loaded, string> = { no: "excluded", yes: "ready", changed: "review" };

/** One step open at a time. Ticking it off saves the progress and opens the next one. */
export function StepList({ steps: saved, finish }: { steps: Step[]; finish: string }) {
  const [steps, setStep] = useOptimistic(saved, (current, change: { key: string; loaded: Loaded }) =>
    current.map((s) => (s.key === change.key ? { ...s, loaded: change.loaded } : s)),
  );
  const [open, setOpen] = useState(() => saved.find(isPending)?.key ?? null);
  const headers = useRef(new Map<string, HTMLButtonElement>());

  function mark(step: Step, loaded: boolean) {
    startTransition(async () => {
      setStep({ key: step.key, loaded: loaded ? "yes" : "no" });
      await setLoaded(step.documentIds, loaded);
    });
    if (!loaded) return;
    const at = steps.indexOf(step);
    const next = [...steps.slice(at + 1), ...steps.slice(0, at)].find(isPending);
    setOpen(next?.key ?? null);
    // Keeps the keyboard and the screen where the work goes on.
    requestAnimationFrame(() => headers.current.get((next ?? step).key)?.focus());
  }

  return (
    <ol className="steplist">
      {steps.map((step) => {
        const isOpen = open === step.key;
        return (
          <li key={step.key}>
            <button
              className="step-head"
              type="button"
              aria-expanded={isOpen}
              ref={(el) => { if (el) headers.current.set(step.key, el); else headers.current.delete(step.key); }}
              onClick={() => setOpen(isOpen ? null : step.key)}
            >
              <b>{step.title}</b>
              <span className="doc-amount">{exactMoney(step.amount)}</span>
              <span className={`status status-${step.blocked ? "review" : STYLE[step.loaded]}`}>{step.blocked ? "Espera" : LABEL[step.loaded]}</span>
            </button>
            {isOpen && (
              <div className="step-body">
                {step.blocked ? (
                  <p className="notice notice-warn">{step.blocked} <Link href="/facturas">Subirlo</Link></p>
                ) : (
                  <>
                    {step.fix && step.loaded === "changed" && <p className="notice notice-warn">{step.fix}</p>}
                    <Blocks blocks={step.blocks} />
                    {step.loaded === "yes" ? (
                      <button className="link" type="button" onClick={() => mark(step, false)}>No lo cargué todavía</button>
                    ) : (
                      <div className="step-done">
                        <p>{finish}</p>
                        <button className="btn btn-dark" type="button" onClick={() => mark(step, true)}>Ya lo cargué</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
