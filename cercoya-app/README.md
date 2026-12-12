# TAXIYA-APP — Taxi y VTC en España

TAXIYA-APP es una plataforma web para conectar pasajeros con conductores de taxi y VTC.

## Alcance inicial

El lanzamiento inicial cubre 16 provincias de cuatro comunidades autónomas:

- Comunidad de Madrid: Madrid.
- Cataluña: Barcelona, Girona, Lleida y Tarragona.
- Comunidad Valenciana: Alicante, Castellón y Valencia.
- Andalucía: Almería, Cádiz, Córdoba, Granada, Huelva, Jaén, Málaga y Sevilla.

Los servicios Taxi y VTC se gestionan por separado y el registro de conductores solicita los datos de licencia o autorización correspondientes. La verificación documental debe completarse antes de activar conductores en producción.

## Modelo de plataforma

- Comisión de plataforma configurada: **10 %** por viaje completado.
- Reparto previsto: 90 % para el conductor.
- Los conductores pueden registrar vehículos y gestionar su disponibilidad.
- La asignación automática debe utilizar criterios de compatibilidad y ubicación; no se debe dar por validada sin pruebas reales de GPS y despacho.

## Tecnología

- Next.js 16 y React 19.
- Aplicación web adaptable a móviles.
- Supabase Auth y base de datos mediante API.
- Integración de Stripe en el backend para los flujos de pago y cobro que se habiliten.

## Configuración de despliegue

La aplicación Next.js está en la carpeta `cercoya-app/`. En Vercel configura:

- Root Directory: `cercoya-app`
- Framework Preset: Next.js
- Production Branch: `main`
- Install Command: `npm ci`
- Build Command: `npm run build`

Variables de entorno (según las funciones que se vayan a habilitar):

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_APP_URL=
TAXIYA_ADMIN_EMAILS=
```

Para habilitar la verificación GPS de recogida y cotizaciones VTC en producción, las tres variables siguientes son obligatorias. La clave de Google debe tener habilitadas Geocoding API y Routes API:

```env
TAXIYA_QUOTE_SIGNING_SECRET=
GOOGLE_MAPS_SERVER_API_KEY=
VTC_TARIFFS_JSON=
```

Añade las variables en Vercel para Production, Preview y Development según corresponda. `TAXIYA_ADMIN_EMAILS` es una lista separada por comas de correos verificados autorizados para revisar documentos, vehículos, taxímetros y reembolsos. `TAXIYA_QUOTE_SIGNING_SECRET` debe tener al menos 32 caracteres aleatorios. `VTC_TARIFFS_JSON` debe incluir tarifas aprobadas para cada provincia de lanzamiento; sin ellas, las cotizaciones VTC se rechazan de forma segura. Nunca publiques claves secretas en Git ni en el navegador. `SUPABASE_SERVICE_ROLE_KEY`, las claves de Stripe y los secretos de firma son exclusivamente del servidor.

## Mapas y disponibilidad

- El mapa muestra las 16 capitales provinciales y, tras confirmar el GPS y la provincia, taxis aprobados, activos y disponibles dentro de 15 km.
- La API verifica por geocodificación inversa que el GPS de recogida pertenece a la provincia elegida antes de aceptar un viaje. Activa Google Geocoding API y Routes API en la clave de servidor.
- Los marcadores Taxi se redondean antes de enviarse al pasajero para no revelar la posición exacta del conductor; se actualizan cada 20 segundos.
- Las posiciones VTC no se muestran en el mapa público antes de contratar el servicio; se revelan únicamente en el flujo del viaje asignado.
- El GPS del conductor se actualiza mientras su panel permanece abierto y el vehículo está conectado. No hay seguimiento en segundo plano con la aplicación cerrada. La posición debe ser reciente (máximo 120 segundos) y el despacho acepta vehículos dentro de 25 km.
- Al desconectar el vehículo se elimina su ubicación actual. Las ubicaciones obsoletas se purgan cada 15 minutos después de 24 horas y las coordenadas del conductor se limpian al finalizar o cancelar el viaje.
- El mapa utiliza Leaflet y un proveedor de mosaicos configurable. OpenStreetMap público es solo el fallback de desarrollo; para producción configura `NEXT_PUBLIC_MAP_TILE_URL` y `NEXT_PUBLIC_MAP_ATTRIBUTION` con un proveedor que permita uso comercial y el volumen previsto.

## Documentación de conductores

- El conductor puede enviar documentos desde `/driver/documents`.
- Los archivos se guardan en el bucket privado `taxiya-driver-documents` (máximo 10 MB; PDF, JPG, PNG o WebP).
- El panel administrativo de revisión está en `/admin/verification` y solo admite correos incluidos en `TAXIYA_ADMIN_EMAILS`.
- El registro de taxímetros está en `/admin/taximeters`; el secreto HMAC se genera una sola vez y debe configurarse en un gateway compatible.
- Los reembolsos completos están en `/admin/payments`; el backend solicita también la reversión de la transferencia Connect y la devolución proporcional de la comisión. Los reembolsos parciales externos se sincronizan mediante el webhook de Stripe.
- Configura el endpoint de Stripe para estos eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `setup_intent.succeeded` y `charge.refunded`.
- Antes de activar un vehículo se deben aprobar identidad, permiso de conducir, permiso Taxi (`taxi_license`) o autorización VTC (`vtc_authorization`), permiso de circulación, seguro e ITV; además, el administrador confirma los requisitos territoriales aplicables.
- Cada decisión guarda administrador, fecha, notas y lista de comprobación en la base de datos.
- La aprobación administrativa no sustituye la comprobación legal de todos los documentos y requisitos específicos de cada provincia. El registro de un taxímetro no implica que exista una conexión física o certificada con el fabricante: esa integración debe probarse con el instalador autorizado.

## Control de lanzamiento

`/api/health` informa de las funciones configuradas y de los bloqueos pendientes. No basta con que responda HTTP 200: `launchConfigurationComplete` debe ser true y `launchBlockers` debe estar vacío antes de habilitar el lanzamiento público. El estado legal solo puede marcarse como aprobado después de revisión jurídica real.

Variables legales obligatorias antes del lanzamiento:

```env
NEXT_PUBLIC_MAP_TILE_URL=
NEXT_PUBLIC_MAP_ATTRIBUTION=
TAXIYA_LEGAL_ENTITY_NAME=
TAXIYA_LEGAL_NIF=
TAXIYA_LEGAL_ADDRESS=
TAXIYA_LEGAL_EMAIL=
TAXIYA_PRIVACY_POLICY_VERSION=
TAXIYA_TERMS_VERSION=
TAXIYA_LEGAL_REVIEW_APPROVED=false
```

## Documentación de lanzamiento

- Requisitos legales y regulatorios pendientes: `docs/LEGAL_AND_REGULATORY_READINESS.md`.
- Matriz de pruebas y validación de producción: `docs/TECHNICAL_TEST_MATRIX.md`.
- La lista de comprobación legal no es un dictamen jurídico. Antes de abrir viajes reales se deben completar los datos de la empresa, publicar avisos válidos y revisar Taxi/VTC para cada municipio/provincia.

## Verificación

El flujo de integración continua ejecuta instalación de dependencias, ESLint, TypeScript y compilación de producción. La compilación correcta confirma que el código compila; no confirma por sí sola que las variables de entorno, los pagos, los webhooks, la geolocalización, la verificación documental o el despacho estén operativos en producción.

Antes de aceptar pagos reales o abrir el servicio al público, prueba en entorno de prueba el registro, inicio de sesión, solicitudes, aceptación y finalización de viajes, Stripe, webhooks, devoluciones, permisos de base de datos y flujos de conductor.
