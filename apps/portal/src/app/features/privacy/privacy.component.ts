import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import { TenantProductService } from "@viajes/tenant-config";
@Component({
  selector: "viajes-privacy",
  standalone: true,
  imports: [RouterLink, IonContent],
  styleUrl: "../../shared/operations.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <ion-content
    ><main class="workspace narrow">
      <span class="kicker">Información de privacidad</span>
      <h1>Tus datos y tu viaje.</h1>
      <section class="panel">
        <h2>Qué información se guarda</h2>
        <p>
          Al crear una cuenta se registra tu correo y nombre. Al solicitar un
          viaje se guardan las fechas, viajeros, servicios elegidos, contacto y
          comentarios necesarios para que la agencia prepare y gestione la
          reserva.
        </p>
        <h2>Quién puede consultarla</h2>
        <p>
          Tú y el equipo autorizado de la agencia que recibe la solicitud podéis
          consultar su estado, cotizaciones y actividad. Cada agencia tiene
          acceso únicamente a sus operaciones. Los administradores técnicos
          mantienen la infraestructura y las copias de seguridad.
        </p>
        <h2>Almacenamiento</h2>
        <p>
          Los datos de cuenta y reservas se alojan en el servidor de la
          plataforma. Los favoritos, carrito e itinerario se guardan en este
          navegador y no se sincronizan entre dispositivos. El inicio de sesión
          utiliza almacenamiento local para mantener la sesión.
        </p>
        <h2>Contacto y solicitudes sobre tus datos</h2>
        <p>
          Contacta con {{ product.config().branding.productName }} en
          <a [href]="'mailto:' + product.config().branding.contactEmail">{{
            product.config().branding.contactEmail
          }}</a>
          para consultar, corregir o solicitar la eliminación de tu información.
          La agencia debe comunicar sus condiciones legales, plazos de
          conservación y políticas de cancelación antes de aceptar una reserva.
        </p>
        <h2>Pagos</h2>
        <p>
          La plataforma no almacena números de tarjeta. Los cobros registrados
          por la agencia reflejan operaciones realizadas fuera de la plataforma.
        </p>
        <a routerLink="/cuenta">Volver a mi cuenta</a>
      </section>
    </main></ion-content
  >`,
})
export class PrivacyComponent {
  protected readonly product = inject(TenantProductService);
}
