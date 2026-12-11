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

La aplicación web utiliza Next.js 16, React y Tailwind CSS. La interfaz incluye inicio, registro, inicio de sesión, solicitudes, lista de viajes y panel del conductor.

**Comprobación automática:** instalación de dependencias, TypeScript y compilación de producción pasan en GitHub Actions. Esto valida el código, pero no confirma que Supabase esté configurado ni que la aplicación esté desplegada.

**Funciones aún no operativas en producción:** cobro al pasajero, liquidación del conductor, webhooks de Stripe, verificación documental real, GPS en tiempo real y despacho automático por proximidad. Hasta completar la geolocalización, los conductores compatibles pueden aceptar solicitudes manualmente; el sistema no debe asignar automáticamente un vehículo solo por orden de llegada. La comisión del 5 % está definida en el libro contable, pero no se ha cobrado dinero real.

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

Las migraciones actualmente presentes en el repositorio, en orden de nombre:

1. `202612100001_initial_schema.sql` — perfiles, vehículos, trigger de registro y políticas RLS.
2. `202612100002_trips_and_payments.sql` — solicitudes, estados y libro contable de pagos con comisión fija del 5 %.
3. `202612100003_driver_controls.sql` — controles iniciales de disponibilidad y registro de vehículos.
4. `202612110001_driver_workflows.sql` — RPC para disponibilidad y ciclo de estados del viaje.
5. `202612110002_driver_dispatch.sql` — lectura de solicitudes compatibles y aceptación inicial.
6. `202612110003_trip_dispatch.sql` — asignación automática básica y vehículo asignado.
7. `202612110004_driver_trip_lifecycle.sql` — estado online, disponibilidad y ciclo de viaje con liberación del vehículo.
8. `202612110005_live_location_matching.sql` — almacenamiento privado de GPS y búsqueda de proximidad para backend confiable.
9. `202612110006_secure_trip_vehicle_assignment.sql` — aceptación manual segura que asigna conductor y vehículo de forma atómica.
10. `202612110007_stripe_connect_accounts.sql` — columna para vincular la cuenta Stripe Connect del conductor.
11. `202612110008_require_location_for_auto_dispatch.sql` — bloquea la asignación automática por cola hasta que la solicitud incluya coordenadas y el emparejamiento por proximidad esté validado.

**Важно перед применением:** некоторые миграции с первоначальными номерами были переименованы при устранении совпадающих версий. Если какая-либо из прежних миграций уже применялась в Supabase, нельзя просто запускать переименованные файлы повторно: сначала нужно сверить таблицу истории миграций Supabase и фактическую схему. Применение миграций к реальному проекту здесь не подтверждено.

Для Stripe Connect серверный endpoint требует переменные `STRIPE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` и `NEXT_PUBLIC_APP_URL`. Секреты нельзя помещать в Git или клиентский код. Текущий endpoint только начинает подключение выплат водителя; он ещё не принимает оплату за поездку и не переводит деньги.

Не включай сервис в production до проверки истории миграций, RLS, переменных окружения, Stripe webhook и полного теста оплаты/возврата.
