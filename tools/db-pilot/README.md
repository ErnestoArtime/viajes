# Ensayo de reservas con datos ficticios

Dos comprobaciones distintas:

- La acción **Checkout date guard** arranca PostgreSQL 17 vacío, aplica la migración de fecha de salida a una tabla mínima y verifica también su reversión. No requiere datos ni credenciales de la agencia.
- **verify.cjs** recorre los contratos que consume el portal sobre una copia **solo de estructura** del backend piloto: alta, catálogo, bloquear y reabrir fechas (incluye separación por agencia), solicitudes concurrentes e idempotencia, cotización, vencimiento, aceptación, disputa de la última unidad, visibilidad de otra agencia y datos del voucher. Registro de una cuenta en GoTrue, firma JWT, envío de mensajes, cobros y periféricos no están simulados por esta prueba. El script no contiene ninguna identidad real.

## Ejecutar el ensayo de integración

1. En una máquina de pruebas crea un clúster PostgreSQL 17 efímero accesible **solo por loopback**, usuario local de prueba `postgres`, con una base **nueva** llamada `viajes_pilot_synthetic`.
2. Instala los prerrequisitos Supabase (roles de API y Auth), aplica el **baseline de esquema aprobado de la agencia** más el trigger Auth de alta de perfiles y las migraciones revisadas posteriores. El baseline y los datos de usuarios no se publican en este repo. Las tres migraciones históricas de julio por sí solas no sustituyen el baseline operativo. Nunca reapliques un baseline completo sobre una instalación activa.
3. En esa base vacía, marca el esquema: `COMMENT ON SCHEMA public IS 'VIAJES_DISPOSABLE_TEST_ONLY';`. No marques ni utilices bases de desarrollo con usuarios reales o de producción. El verificador se niega a escribir sin esta marca.
4. `npm ci --prefix tools/db-pilot --ignore-scripts`. Ejecuta `VIAJES_TEST_PGPORT=55473 node tools/db-pilot/verify.cjs`. El script usa UUID y contactos ficticios únicos. Para evaluar un respaldo, usa `pg_dump -Fc` **del clúster de ensayo** y restaura en una segunda base vacía, con los mismos roles; comprueba reservas, estados, referencias y cotizaciones. Destruye el clúster desechable al terminar.
5. La migración de producción es únicamente `20261210060000_guard_stay_completion.sql`. No migra filas, no cambia pagos ni caducidades. Si no obtiene el bloqueo corto, aborta y se reintenta después; el mismo directorio contiene su reversión específica. El despliegue del frontend no aplica DDL a producción.

El cupo se retiene hasta la salida. La agencia puede confirmar manualmente una solicitud aceptada; no se promete reserva instantánea ni que una cotización en el portal provoque el envío de un correo.
