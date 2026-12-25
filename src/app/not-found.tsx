import Link from "next/link";

export default function NotFound() {
  return (
    <main className="narrow">
      <h1>Acá no hay nada.</h1>
      <p className="lead">La página no existe o la factura ya se borró.</p>
      <Link className="btn btn-dark btn-block" href="/facturas">Ir a mis facturas</Link>
    </main>
  );
}
