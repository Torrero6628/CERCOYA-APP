import Link from "next/link";
import { connection } from "next/server";

export default async function TermsPage() {
  await connection();
  const entity = process.env.TAXIYA_LEGAL_ENTITY_NAME?.trim();
  const nif = process.env.TAXIYA_LEGAL_NIF?.trim();
  const address = process.env.TAXIYA_LEGAL_ADDRESS?.trim();
  const email = process.env.TAXIYA_LEGAL_EMAIL?.trim();
  const version = process.env.TAXIYA_TERMS_VERSION?.trim();
  const approved = process.env.TAXIYA_LEGAL_REVIEW_APPROVED?.trim().toLowerCase() === "true";
  const published = Boolean(entity && nif && address && email && version && approved);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12">
      <Link href="/" className="text-sm font-semibold text-taxiya-red">← TAXIYA</Link>
      <h1 className="mt-6 text-3xl font-bold">Condiciones de uso</h1>
      {published ? (
        <div className="mt-6 space-y-5 text-sm leading-7 text-slate-700">
          <p><strong>Versión:</strong> {version}</p>
          <p><strong>Operador de la plataforma:</strong> {entity}, NIF {nif}, {address}. Contacto: {email}.</p>
          <p>Estas condiciones regulan el acceso a TAXIYA para pasajeros y conductores. La identidad del transportista que presta cada trayecto, el papel jurídico de la plataforma y las condiciones específicas del servicio deben mostrarse antes de confirmar cada reserva.</p>
          <h2 className="text-xl font-semibold text-slate-900">Taxi y VTC son servicios distintos</h2>
          <p>El servicio Taxi está sujeto a las licencias, tarifas, taxímetro y demás requisitos que resulten aplicables en el municipio y territorio de operación. El servicio VTC requiere autorización vigente y contratación previa; la reserva debe confirmarse antes de iniciar el servicio. Las condiciones territoriales pueden variar.</p>
          <h2 className="text-xl font-semibold text-slate-900">Reservas y precio</h2>
          <p>El pasajero debe comprobar los puntos de recogida y destino, el tipo de servicio y el precio o método de cálculo que se muestre antes de confirmar. En VTC, el precio calculado se presenta para su aceptación y tiene una validez limitada. Los servicios no deben ofrecerse en territorios o condiciones para los que el conductor o vehículo no estén autorizados.</p>
          <h2 className="text-xl font-semibold text-slate-900">Conductores y vehículos</h2>
          <p>El conductor debe facilitar información exacta y mantener vigentes su permiso de conducir, licencia o autorización de transporte, documentación del vehículo, seguro e ITV, además de los requisitos locales aplicables. La activación depende de la revisión documental y de la aprobación territorial de TAXIYA; el conductor no puede prestar servicios mientras la verificación esté pendiente o suspendida.</p>
          <h2 className="text-xl font-semibold text-slate-900">Pagos y comisión</h2>
          <p>Los pagos electrónicos se procesan mediante el proveedor de pagos configurado. El modelo de plataforma previsto aplica una comisión del 10% sobre el importe del viaje completado y asigna el 90% restante al conductor, sujeto a las condiciones fiscales, de facturación y liquidación que se hayan aprobado legalmente. Los importes, impuestos, recibos y posibles cargos deben mostrarse con claridad antes de contratar.</p>
          <h2 className="text-xl font-semibold text-slate-900">Cancelaciones</h2>\n          <p>La implementación actual prevé una tarifa de cancelación de 5 EUR cuando el pasajero cancela después de que el conductor haya aceptado el servicio o esté en camino. Esta tarifa no debe aplicarse hasta que haya sido aprobada, se muestre claramente antes de reservar y se incluya en las condiciones contractuales aplicables.</p>\n          <h2 className="text-xl font-semibold text-slate-900">Incidencias y reclamaciones</h2>
          <p>El pasajero y el conductor pueden comunicar incidencias y reclamaciones a {email}. Las políticas de cancelación, devolución, seguros, responsabilidad, facturación y atención al consumidor deben consultarse en la versión contractual completa aplicable al servicio y territorio.</p>
          <p>Esta versión solo debe publicarse cuando el modelo contractual, la identidad del transportista, las tarifas, los impuestos, las cancelaciones y las obligaciones autonómicas/municipales hayan sido revisados por asesoría jurídica española.</p>
        </div>
      ) : (
        <section className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-slate-800">
          <strong>Documento pendiente de completar y aprobar.</strong>
          <p className="mt-2">Faltan datos legales del operador y validación del modelo contractual de TAXIYA. Deben revisarse por separado Taxi y VTC, el transportista contractual, las tarifas, impuestos, cancelaciones, devoluciones, seguros y requisitos de cada territorio.</p>
          <p className="mt-2">No debe activarse el servicio público hasta que estas condiciones estén completas y aprobadas.</p>
        </section>
      )}
    </main>
  );
}
