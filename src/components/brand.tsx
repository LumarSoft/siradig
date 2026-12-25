import { PRODUCT_NAME } from "@/lib/consent";

export function Brand() {
  return (
    <span className="brand"><span className="brand-mark" aria-hidden="true" />{PRODUCT_NAME}</span>
  );
}
