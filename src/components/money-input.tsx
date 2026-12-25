"use client";

import { useState } from "react";

/** Text input that groups thousands while typing. */
export function MoneyInput({ defaultValue, ...props }: { id: string; name: string; defaultValue: string; "aria-describedby"?: string }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <span className="money">
      <span aria-hidden="true">$</span>
      <input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          const [whole, ...rest] = e.target.value.replace(/[^\d,]/g, "").split(",");
          const grouped = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
          setValue(rest.length ? `${grouped},${rest.join("").slice(0, 2)}` : grouped);
        }}
      />
    </span>
  );
}
