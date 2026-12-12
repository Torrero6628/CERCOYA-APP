import Link from "next/link";
import { connection } from "next/server";

export default async function PrivacyPage() {
  await connection();
  const entity = process.env.TAXIYA_LEGAL_ENTITY_NAME?.trim();
  const nif = process.env.TAXIYA_LEGAL_NIF?.trim();
  const address = process.env.TAXIYA_LEGAL_ADDRESS?.trim();
  const email = process.env.TAXIYA_LEGAL_EMAIL?.trim();
  const version = process.env.TAXIYA_PRIVACY_POLICY_VERSION?.trim();
  const approved = process.env.TAXIYA_LEGAL_REVIEW_APPROVED?.trim().toLowerCase() === "true";
  const published = Boolean(entity && nif && address && email && version && approved);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12">
      <Link href="/" className="text-sm font-semibold text-taxiya-red">← TAXIYA</Link>
      <h1 className="mt-6 text-3xl font-bold">Política de privacidad</h1>
      {published ? (
        <div className="mt-6 space-y-5 text-sm leading-7 text-slate-700">
          <p><strong>Versión:</strong> {version}</p>
          <p><strong>Responsable del tratamiento:</strong> {entity}, NIF {nif}, {address}. Contacto: {email}.</p>
          <p>Esta política informa sobre el tratamiento de datos personales en TAXIYA para gestionar cuentas de pasajeros y conductores, verificar vehículos y permisos, solicitar y prestar servicios Taxi/VTC, calcular rutas y tarifas, procesar pagos y atender incidencias.</p>
          <h2 className="text-xl font-semibold text-slate-900">Datos tratados</h2>
          <p>Podemos tratar datos de identificación y contacto, datos de cuenta, documentos de conductor y vehículo, datos de reserva y trayecto, ubicación GPS durante las funciones de disponibilidad o un viaje activo, y referencias de pago. Los datos completos de tarjeta se gestionan mediante el proveedor de pagos y no deben almacenarse en TAXIYA.</p>
          <h2 className="text-xl font-semibold text-slate-900">Finalidades y bases jurídicas</h2>
          <p>La gestión de la cuenta y del viaje se basa en la ejecución del contrato o medidas precontractuales. La verificación documental, contabilidad, prevención del fraude y cumplimiento de obligaciones se realizan cuando exista una obligación legal o un interés legítimo aplicable. Los tratamientos opcionales requieren la base jurídica correspondiente y, cuando proceda, consentimiento separado.</p>
          <h2 className="text-xl font-semibold text-slate-900">Ubicación</h2>
          <p>La ubicación se utiliza para validar el punto de recogida, mostrar taxis disponibles y facilitar el despacho y seguimiento de un viaje activo. El permiso del dispositivo puede retirarse desde sus ajustes. Las ubicaciones de vehículos se aproximan en el mapa público; las posiciones VTC no se muestran antes de contratar el servicio.</p>
          <h2 className="text-xl font-semibold text-slate-900">Destinatarios y proveedores</h2>
          <p>Los datos estrictamente necesarios pueden ser tratados por proveedores tecnológicos de alojamiento y base de datos, pagos y verificación de rutas/geocodificación, bajo los contratos y garantías aplicables. La identidad, ubicación de tratamiento y garantías de cada proveedor deben consultarse en la información contractual vigente de TAXIYA.</p>
          <h2 className="text-xl font-semibold text-slate-900">Conservación y derechos</h2>
          <p>Los datos se conservarán durante el tiempo necesario para prestar el servicio y cumplir obligaciones legales, fiscales, de transporte y defensa de reclamaciones. Puedes solicitar acceso, rectificación, supresión, limitación, portabilidad u oposición escribiendo a {email}. También puedes reclamar ante la Agencia Española de Protección de Datos.</p>
          <p>La publicación de esta versión debe coincidir con la revisión jurídica, los plazos de conservación, los acuerdos con encargados y las ubicaciones reales de los datos configuradas por TAXIYA.</p>
        </div>
      ) : (
        <section className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-slate-800">
          <strong>Documento pendiente de completar y aprobar.</strong>
          <p className="mt-2">TAXIYA todavía no ha publicado una política de privacidad aprobada. Antes del lanzamiento deben completarse los datos del responsable, bases jurídicas, destinatarios, transferencias, plazos de conservación y canal de ejercicio de derechos, y obtenerse revisión jurídica en España.</p>
          <p className="mt-2">No debe activarse el servicio público hasta que este aviso esté completo y aprobado.</p>
        </section>
      )}
    </main>
  );
}
