const messages: Record<string, string> = {
  authentication_required: "Inicia sesión para continuar.",
  not_authorized: "No tienes permiso para realizar esta acción.",
  already_has_agency: "Tu cuenta ya pertenece a una agencia.",
  invalid_agency: "Revisa el nombre, el enlace y el correo de la agencia.",
  user_must_register_first:
    "Esta persona debe crear su cuenta antes de incorporarse al equipo.",
  user_already_in_agency: "La cuenta ya pertenece a una agencia.",
  cannot_change_owner: "No puedes eliminar al propietario de la agencia.",
  team_plan_limit: "Has alcanzado el número de usuarios incluido en el plan.",
  listing_plan_limit: "Has alcanzado el número de fichas incluido en el plan.",
  media_plan_limit: "Has alcanzado el número de imágenes incluido en el plan.",
  media_check_failed:
    "No se pudo comprobar si esta imagen está en uso. No se eliminó.",
  image_in_use:
    "Esta imagen está siendo utilizada por una ficha. Cámbiala en el catálogo antes de eliminarla.",
  module_not_in_plan: "Esta funcionalidad requiere un plan superior.",
  subscription_inactive:
    "La suscripción está pendiente. Contacta con la plataforma para activarla.",
  invalid_stay: "Revisa las fechas y el número de viajeros o unidades.",
  invalid_contact: "Revisa tus datos de contacto.",
  invalid_listing: "Revisa los datos de la ficha y utiliza una imagen HTTPS.",
  invalid_or_unavailable_items:
    "Una opción ya no está disponible para esas fechas o viajeros.",
  stay_not_finished:
    "La estancia aún no ha terminado. Puedes completarla a partir del día de salida (hora de Cuba).",
  insufficient_availability:
    "No hay cupos suficientes para confirmar estas fechas.",
  block_overlaps_reservation: "Ya hay una reserva confirmada en ese intervalo.",
  stock_has_future_reservations:
    "No puedes reducir los cupos mientras haya reservas futuras.",
  invalid_status_transition:
    "La solicitud cambió de estado. Actualiza e inténtalo de nuevo.",
  quote_expired_or_missing:
    "La cotización ha vencido. Solicita una nueva a la agencia.",
  invalid_quote: "Revisa el importe, la moneda y la vigencia de la cotización.",
  invalid_payment:
    "El cobro debe ser positivo y no superar el saldo pendiente.",
  request_not_payable:
    "Solo se pueden registrar cobros de cotizaciones aceptadas.",
  Invalid_login_credentials: "El correo o la contraseña no son correctos.",
};
export function productError(error: unknown): string {
  const record =
    error && typeof error === "object"
      ? (error as { message?: string; code?: string })
      : {};
  const key = record.message?.replaceAll(" ", "_") ?? "";
  if (messages[key]) return messages[key];
  if (record.code === "23505")
    return "Ya existe un registro con ese enlace o referencia.";
  if (
    record.code === "23514" ||
    record.code === "23502" ||
    record.code === "22P02"
  )
    return "Hay datos incompletos o fuera del rango permitido.";
  if (record.message?.includes("fetch"))
    return "No se pudo conectar. Comprueba tu conexión e inténtalo de nuevo.";
  return "No se pudo completar la acción. Revisa los datos e inténtalo de nuevo.";
}
