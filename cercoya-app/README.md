# TAXIYA.ES — Aplicación de taxi y VTC para España

TAXIYA.ES es un proyecto español de movilidad para conectar pasajeros con conductores de taxi y VTC en toda España.

## Producto

- Marca única: **TAXIYA.ES**.
- Servicios diferenciados: Taxi y VTC, con comprobación separada de permisos.
- Idiomas previstos: español, inglés, ruso y francés.
- Registro de pasajeros y conductores.
- Los conductores pueden registrar sus vehículos y declarar su disponibilidad.
- La plataforma propone opciones compatibles según el servicio solicitado.

## Estado técnico

La aplicación web utiliza Next.js, React y Tailwind CSS. La pantalla principal, el registro, el inicio de sesión, la lista de viajes y el panel del conductor están implementados en el código.

La base de datos incluye solicitudes de viaje, controles seguros del conductor y asignación automática inicial por tipo de servicio y antigüedad de la solicitud. La búsqueda GPS de vehículos cercanos está preparada como consulta privada para el backend, pero todavía no está conectada al proceso de asignación automática por distancia. La verificación documental operativa y el cobro real todavía no están integrados. La tabla de pagos y el cálculo de la comisión del 5 % son únicamente la base de datos contable; no procesan dinero.

## Requisitos

- Node.js compatible con la versión de Next.js instalada.
- npm.
- Proyecto Supabase para habilitar el registro y las operaciones de la aplicación.

## Configuración

Crea `.env.local` en esta carpeta y define:

```env
NEXT_PUBLIC_SUPABASE_URL=tu_url_de_supabase
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu_clave_publica
```

No publiques claves secretas en el repositorio ni en el navegador.

## Desarrollo

```bash
npm install
npm run dev
```

Abre http://localhost:3000.

## Comprobaciones

```bash
npm run lint
npm run build
```

## Base de datos

Aplica las migraciones en orden, una sola vez cada una, desde el SQL Editor del proyecto Supabase:

1. `supabase/migrations/202612100001_initial_schema.sql` — perfiles, vehículos y creación de cuentas.
2. `supabase/migrations/202612100002_trips_and_payments.sql` — solicitudes de viaje y registro contable de pagos con comisión del 5 %.
3. `supabase/migrations/202612100003_driver_controls.sql` — control seguro de disponibilidad y requisito de permisos.
4. `supabase/migrations/202612100004_driver_workflows.sql` — funciones seguras para disponibilidad y estados de viaje.
5. `supabase/migrations/202612100005_driver_dispatch.sql` — política inicial de solicitudes visibles para conductores compatibles y aceptación atómica; el acceso amplio a filas abiertas se elimina en la migración 11.
6. `supabase/migrations/202612100006_trip_dispatch.sql` — asignación automática inicial y restricciones de viajes activos.
7. `supabase/migrations/202612100007_driver_trip_lifecycle.sql` — ciclo completo del viaje y liberación del vehículo al terminar.
8. `supabase/migrations/202612100008_live_location_matching.sql` — actualización protegida de ubicación GPS y búsqueda privada de vehículos cercanos.
9. `supabase/migrations/202612110001_dispatch_integrity.sql` — conserva el vehículo asignado al aceptar manualmente un viaje y sincroniza la aceptación con la asignación automática.
10. `supabase/migrations/202612110002_driver_open_requests.sql` — permite a conductores ver únicamente solicitudes compatibles mediante una función protegida.
11. `supabase/migrations/202612110003_restrict_open_trip_rows.sql` — elimina el acceso RLS a filas completas de solicitudes abiertas; los conductores reciben solo los campos limitados mediante la función protegida.

**Importante:** si alguna migración anterior ya se aplicó en un proyecto Supabase, no vuelvas a ejecutarla ni cambies su historial manualmente. Antes de desplegar, compara `supabase_migrations.schema_migrations` con los archivos del repositorio y aplica únicamente las migraciones pendientes en un entorno de prueba.

No habilites el servicio en producción hasta comprobar las migraciones, las políticas RLS, las variables de entorno y los flujos de pasajero y conductor en el proyecto Supabase real.
