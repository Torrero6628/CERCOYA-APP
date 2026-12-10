# TAXIYA.ES — Aplicación de taxi y VTC para España

TAXIYA.ES es un proyecto español de movilidad para conectar pasajeros con conductores de taxi y VTC en toda España.

## Producto

- Marca única: **TAXIYA.ES**.
- Servicios diferenciados: Taxi y VTC, con comprobación separada de permisos.
- Idiomas previstos: español, inglés, ruso y francés.
- Registro de pasajeros y conductores.
- Los conductores pueden registrar sus vehículos y declarar su disponibilidad.
- La plataforma está diseñada para proponer al pasajero la mejor opción disponible.

## Estado técnico

La aplicación web utiliza Next.js, React y Tailwind CSS. La pantalla principal, el registro, el inicio de sesión, la lista de viajes y el panel del conductor están implementados en el código. Las acciones del panel del conductor dependen de las funciones SQL de la tercera migración. La asignación automática de conductores, la verificación documental operativa y el cobro real todavía no están integrados. La tabla de pagos y el cálculo de la comisión del 5 % son únicamente la base de datos contable; no procesan dinero.

## Requisitos

- Node.js compatible con la versión de Next.js instalada.
- npm.
- Proyecto Supabase para habilitar el registro.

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
3. `supabase/migrations/202612100003_driver_workflows.sql` — funciones seguras para activar/desactivar disponibilidad y actualizar el estado de viajes asignados.
4. `supabase/migrations/202612100004_driver_dispatch.sql` — solicitudes visibles solo para conductores compatibles y aceptación atómica del viaje (un viaje activo por conductor).\n5. `supabase/migrations/202612100005_live_location_matching.sql` — actualización segura de la ubicación GPS del vehículo propio y búsqueda privada de hasta 20 vehículos compatibles cercanos con ubicación reciente (solo backend de confianza).

No habilites el servicio en producción hasta comprobar las migraciones, las políticas RLS y las variables de entorno en el proyecto Supabase real.
