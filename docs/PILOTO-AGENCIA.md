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

### Regresión: plazo visible y lectura interrumpida después de guardar

Ejecutar en el piloto aislado con la revisión actual y datos ficticios; no usar operaciones de clientes.

1. Crear una cotización que venza en unos segundos. En **Mis solicitudes**, esperar sin tocar la pantalla: al vencer debe aparecer «Cotización vencida» y quedar deshabilitada «Aceptar cotización». Repetir dejando la pestaña en segundo plano y volviendo después del vencimiento. Con sesiones en distintas zonas, comprobar la misma hora de La Habana. El rechazo de un intento llegado tarde lo decide el servidor.
2. Tras un cobro manual ficticio o una confirmación, interrumpir únicamente el primer **GET** de la lista después de que el servidor haya confirmado el cambio. Debe mantenerse el aviso de éxito de la operación, con las últimas filas marcadas como no actualizadas y las acciones bloqueadas. **Reintentar consulta** debe leer, no volver a ejecutar la operación; después, verificar en el detalle un solo cambio registrado.
3. Abrir un voucher confirmado y cancelar la reserva desde otra sesión sintética. Tras actualizar, la vista del voucher debe cerrarse; si falló la actualización, no debe permitir nuevas descargas hasta verificar el estado. Un archivo descargado anteriormente sigue siendo una copia histórica.

### Regresión: el envío se guardó, pero el viajero no recibió el recibo

Pendiente de ejecutar en el piloto autenticado con base de datos desechable. Preparar un viajero y una agencia ficticios: tres noches, tres huéspedes y dos habitaciones. Comprobar que las mismas fechas, ocupación y unidades pasan de la búsqueda a la ficha, al carrito y a la solicitud.

1. Enviar la solicitud y dejar que el servidor la guarde; simular la pérdida de **solo su respuesta**, no cancelar el envío. Anotar la referencia original desde Ventas y comprobar que hay una única fila.
2. Con la pantalla abierta, probar el reintento: debe conservar la referencia y no generar una segunda fila. Repetir desde un ensayo limpio, recargando el checkout antes del reintento. Comparar referencia, total de filas y criterios completos en Ventas y Mis solicitudes.
3. Si la referencia no aparece tras recargar o el reenvío generaría otra solicitud, registrar la regresión. En un resultado ambiguo la recuperación debe empezar con la consulta de **Mis solicitudes**, no con un reenvío automático. Es una solicitud, no una reserva confirmada. No guardar datos de contacto ni notas en el navegador para implementar la recuperación.

El ensayo aislado del cliente muestra que conserva el identificador del intento en la misma pantalla, pero genera otro tras recargar. Eso no demuestra que el servidor real acepte dos solicitudes; este caso del piloto debe comprobarlo.


### Cobro manual con dos operadores (pendiente de ensayo aislado)

1. En una reserva ficticia confirmada con saldo, A abre «Registrar cobro» desde Ventas con filtro «Todos» y anota un importe y una referencia ficticios. B cancela la reserva. A actualiza la lista sin cambiar el filtro: aparece el aviso, el formulario conserva el borrador y no admite registrar el cobro.
2. Repetir con un abono de B que cambie el saldo y, si el ciclo de cotización lo permite, con una nueva cotización o moneda. Confirmar que A puede cancelar el borrador y que el siguiente formulario muestra el saldo vigente. Con una reserva sin cambios, comprobar que se registra un único recibo con el importe y la moneda correctos.
3. Probar por separado qué rechaza la base si B cambia la reserva después de la última lectura de A. El RPC existente no recibe la identidad ni la moneda esperadas de la cotización; el bloqueo visual no cierra esa ventana ni sustituye las reglas del servidor.
