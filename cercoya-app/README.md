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

La aplicación web utiliza Next.js, React y Tailwind CSS. La pantalla principal y el formulario de registro están implementados. Existe una migración inicial de Supabase en `supabase/migrations/`; debe aplicarse al proyecto Supabase antes de considerar activa la base de datos. El flujo de pagos, la verificación documental operativa y la asignación real de viajes todavía requieren implementación e integración.

## Requisitos

- Node.js compatible con la versión de Next.js instalada.
- npm.
- Proyecto Supabase para habilitar el registro.

## Configuración

Crea ` .env.local` en esta carpeta y define:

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

La migración inicial está en `supabase/migrations/202612100001_initial_schema.sql`. Revísala y aplícala en el proyecto Supabase correspondiente antes de utilizar el registro en producción.
