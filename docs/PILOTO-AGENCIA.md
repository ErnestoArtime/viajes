# Alcance del piloto: una agencia receptiva con confirmación manual

El cliente es la agencia: publica su catálogo, recibe solicitudes y confirma cupos con su equipo. El viajero puede consultar, aceptar una propuesta y recuperar el voucher sin mezclarse con la administración. No es un PMS hotelero ni un channel manager.

## Aceptación funcional

Ensayo con datos ficticios: portal Angular en Chromium móvil y escritorio, PostgREST 14.18 y PostgreSQL 17.6 de ensayo. La aplicación, las llamadas REST, las restricciones y las escrituras de negocio fueron reales. La emisión de la sesión y las cuentas de Auth se prepararon para la prueba; no hubo correo real ni carga de imágenes a Storage.

| Rol / operación | Resultado observado | Límite para venderlo |
| --- | --- | --- |
| Nueva agencia | Una cuenta registrada sin agencia creó su marca, recibió el rol propietario y abrió el panel. | No acredita alta por correo, recuperación de contraseña ni dominio personalizado por autoservicio. |
| Propietario | Editó la marca y el contacto, recargó y vio la marca persistida; añadió una cuenta ya registrada y la retiró. El agente perdió el acceso al reabrir. | Añadir un agente no envía una invitación. Se necesita un proceso de alta y recuperación probado para cada cliente. |
| Agente | Publicó una ficha con precio, unidades y capacidad; bloqueó un intervalo, comprobó que desaparecía de la disponibilidad y lo reabrió. No pudo administrar la marca desde su panel. | Inventario de la agencia, no de hoteles externos en tiempo real. |
| Viajero y agencia | Búsqueda → ficha → solicitud → cotización → aceptación → confirmación por el agente → voucher recuperado tras recargar. | Aceptar una cotización no equivale a una confirmación. No se comprobó entrega por email ni WhatsApp. |
| Operaciones | El panel separó llegadas de hoy y próximas por fecha de La Habana, y cotizaciones pendientes vencidas o por vencer en 48 h. Cada fila abrió su registro exacto y el ensayo no mostró registros de otra agencia. Se comprobó a 320, 390, 768 y 1320 px. La exportación CSV conservó la referencia. | No hay aquí una exportación de toda la contabilidad. |
| Fotos del catálogo | La app guardó y recuperó la referencia en PostgreSQL; si alguien vinculó una foto desde otro panel, la comprobación previa evitó su borrado. | El binario y el endpoint de Storage se simularon para este recorrido. Antes de una puesta en marcha con clientes, probar Storage real con fotos de ensayo. |
| Tesorería manual | Sobre una cotización de 120,30 USD, dos apuntes de 30,10 y 90,20 dejaron saldo cero. Comisión prevista al 10 %: 12,03 USD. La BD confirmó los importes. | Registra lo ya cobrado por otro medio: ni procesa tarjetas, ni concilia bancos, ni emite facturas fiscales. |
| Plan comercial | La petición de cambio de plan quedó registrada sin cobro automático. | La plataforma revisa y activa el cambio. |

En pruebas separadas de base de datos: reintento simultáneo de la misma solicitud sin duplicado, cotización vencida rechazada, solo una confirmación de la última unidad, aislamiento entre dos agencias y restauración de la copia de ensayo. No se crearon reservas ni cobros de clientes reales.

## Antes de ampliar la venta

Para la primera agencia, acordar quién mantiene el catálogo, quién responde las solicitudes, cómo se avisa al viajero y cómo se comprueban los cobros. Probar el ciclo de acceso y recuperación con un buzón autorizado, la subida de imágenes y una restauración operativa. Para varias agencias, revisar también las herramientas de soporte, el alta de dominios, seguimiento diario por responsable, auditoría, exportación por período y resolución de incidencias. Si el cliente necesita PMS, inventario de terceros, conciliación o notificaciones automáticas, presupuestarlos como módulos independientes, no como prestaciones confirmadas.

### Activación de correo operativo

No activar la recuperación en el portal antes de que GoTrue reciba credenciales SMTP de una cuenta de servicio y pueda entregar desde el dominio remitente. Usar los secretos del VPS (no el repositorio), permitir únicamente las URL de retorno propias y conservar la configuración anterior para rollback.

En ensayo, usar un buzón bajo control del operador y una cuenta ficticia: pedir recuperación, abrir el enlace desde sesión cerrada, cambiar la clave, comprobar la entrada con la nueva clave y que la anterior no sirve. Verificar también el tratamiento de enlaces caducados y el mensaje genérico para cuentas inexistentes. Habilitar `passwordRecovery` en la configuración pública únicamente tras comprobar la entrega y el retorno de extremo a extremo. Las invitaciones y los avisos comerciales son flujos separados; añadir a un agente existente no envía correo.
