import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { IonContent } from "@ionic/angular/standalone";
import {
  getSupabaseClient,
  getSupabaseRuntimeConfig,
} from "@viajes/supabase-adapter";
import { AuthService } from "../../core/services/auth.service";
import { productError } from "../../core/utils/product-error";

@Component({
  selector: "viajes-auth",
  standalone: true,
  imports: [FormsModule, RouterLink, IonContent],
  styleUrl: "../../shared/operations.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <ion-content
    ><main class="workspace narrow auth-workspace">
      <span class="kicker">Tu cuenta</span>
      <h1>
        {{
          auth.isAuthenticated()
            ? "Hola, " + (auth.profile()?.fullName || "viajero")
            : mode() === "login"
              ? "Bienvenido de nuevo."
              : "Empieza tu próximo viaje."
        }}
      </h1>
      @if (!auth.isAuthenticated()) {
        <p class="auth-intro">
          Un mismo espacio para tus solicitudes, cotizaciones y reservas.
        </p>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (message()) {
        <p class="success" role="status">{{ message() }}</p>
      }
      @if (auth.isAuthenticated()) {
        <section class="panel">
          <p>{{ auth.profile()?.email }}</p>
          <p>
            Acceso:
            {{
              auth.profile()?.role === "admin"
                ? "Propietario de agencia"
                : auth.profile()?.role === "operator"
                  ? "Equipo de agencia"
                  : "Viajero"
            }}
          </p>
          <nav>
            <a routerLink="/solicitudes">Mis reservas y cotizaciones</a
            ><a
              [routerLink]="
                auth.profile()?.tenantId ? '/operator' : '/agencias'
              "
              >{{
                auth.profile()?.tenantId ? "Mi agencia" : "Crear mi agencia"
              }}</a
            >
          </nav>
          <form #passwordForm="ngForm" (ngSubmit)="changePassword()">
            <label
              >Nueva contraseña<input
                type="password"
                name="newPassword"
                [(ngModel)]="newPassword"
                minlength="10"
                required
                autocomplete="new-password"
            /></label>
            <p>
              <button [disabled]="busy() || passwordForm.invalid">
                Actualizar contraseña
              </button>
            </p>
          </form>
          <button class="secondary" [disabled]="busy()" (click)="logout()">
            Cerrar sesión
          </button>
        </section>
      } @else {
        <div class="actions auth-switch" aria-label="Acceso a tu cuenta">
          <button
            class="secondary"
            [attr.aria-pressed]="mode() === 'login'"
            (click)="mode.set('login')"
          >
            Iniciar sesión</button
          ><button
            class="secondary"
            [attr.aria-pressed]="mode() === 'register'"
            (click)="mode.set('register')"
          >
            Crear cuenta
          </button>
        </div>
        <form
          class="panel"
          #authForm="ngForm"
          (ngSubmit)="submit()"
          [attr.aria-busy]="busy()"
        >
          <div class="form-grid">
            @if (mode() === "register") {
              <label class="wide"
                >Nombre y apellidos<input
                  name="fullName"
                  #nameField="ngModel"
                  [(ngModel)]="fullName"
                  [attr.aria-invalid]="
                    nameField.touched && nameField.invalid ? true : null
                  "
                  aria-describedby="name-feedback"
                  required
                  minlength="2"
                  maxlength="150"
                  autocomplete="name"
                /><small
                  id="name-feedback"
                  class="field-feedback"
                  aria-live="polite"
                  >{{
                    nameField.touched && nameField.invalid
                      ? "Escribe tu nombre y apellidos (al menos 2 caracteres)."
                      : ""
                  }}</small
                ></label
              >
            }
            <label class="wide"
              >Correo electrónico<input
                type="email"
                email
                name="email"
                #emailField="ngModel"
                [(ngModel)]="email"
                [attr.aria-invalid]="
                  emailField.touched && emailField.invalid ? true : null
                "
                aria-describedby="email-feedback"
                required
                maxlength="254"
                autocomplete="email"
              /><small
                id="email-feedback"
                class="field-feedback"
                aria-live="polite"
                >{{
                  emailField.touched && emailField.invalid
                    ? "Usa un correo válido, como nombre@correo.com."
                    : ""
                }}</small
              ></label
            >
            <label class="wide"
              >Contraseña<input
                type="password"
                name="password"
                #passwordField="ngModel"
                [(ngModel)]="password"
                [attr.aria-invalid]="
                  passwordField.touched && passwordField.invalid ? true : null
                "
                aria-describedby="password-feedback"
                required
                [minlength]="mode() === 'register' ? 10 : 1"
                [autocomplete]="
                  mode() === 'register' ? 'new-password' : 'current-password'
                "
              /><small
                id="password-feedback"
                class="field-feedback"
                [class.hint]="!passwordField.touched || passwordField.valid"
                aria-live="polite"
                >{{
                  passwordField.touched && passwordField.invalid
                    ? mode() === "register"
                      ? "La contraseña debe tener al menos 10 caracteres."
                      : "Escribe la contraseña de tu cuenta."
                    : mode() === "register"
                      ? "Al menos 10 caracteres."
                      : ""
                }}</small
              ></label
            >
            @if (mode() === "register") {
              <label class="wide check"
                ><input
                  type="checkbox"
                  name="consent"
                  [(ngModel)]="consent"
                  required
                />He leído la
                <a routerLink="/privacidad">información de privacidad</a
                >.</label
              >
            }
            <button
              class="wide"
              [disabled]="busy() || authForm.invalid"
              [attr.aria-busy]="busy()"
            >
              {{
                busy()
                  ? "Conectando…"
                  : mode() === "login"
                    ? "Entrar"
                    : "Crear cuenta"
              }}
            </button>
          </div>
        </form>
        <button class="secondary" [disabled]="busy()" (click)="recover()">
          He olvidado mi contraseña
        </button>
        <p>
          ¿Gestionas una agencia? Crea tu cuenta y
          <a routerLink="/agencias">configura tu espacio de trabajo</a>.
        </p>
      }
    </main></ion-content
  >`,
})
export class AuthComponent {
  protected readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  protected readonly mode = signal<"login" | "register">("login");
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected email = "";
  protected password = "";
  protected fullName = "";
  protected consent = false;
  protected newPassword = "";

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      if (this.mode() === "login")
        await this.auth.signIn(this.email.trim(), this.password);
      else {
        if (!this.consent) return;
        await this.auth.signUp(
          this.email.trim(),
          this.password,
          this.fullName.trim(),
        );
      }
      if (this.auth.isAuthenticated()) {
        const target =
          this.route.snapshot.queryParamMap.get("returnUrl") || "/";
        const url = new URL(target, window.location.origin);
        window.location.assign(
          url.origin === window.location.origin && target.startsWith("/")
            ? url.href
            : "/",
        );
      } else
        this.message.set(
          "Revisa tu correo para confirmar la cuenta y después inicia sesión.",
        );
    } catch (error) {
      this.error.set(productError(error));
    } finally {
      this.busy.set(false);
    }
  }
  protected async logout(): Promise<void> {
    this.busy.set(true);
    try {
      await this.auth.signOut();
      window.location.assign("/");
    } catch (error) {
      this.error.set(productError(error));
      this.busy.set(false);
    }
  }
  protected async changePassword(): Promise<void> {
    if (this.busy() || this.newPassword.length < 10) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const { error } = await getSupabaseClient()!.auth.updateUser({
        password: this.newPassword,
      });
      if (error) throw error;
      this.newPassword = "";
      this.message.set("Contraseña actualizada.");
    } catch (error) {
      this.error.set(productError(error));
    } finally {
      this.busy.set(false);
    }
  }
  protected async recover(): Promise<void> {
    this.error.set(null);
    this.message.set(null);
    if (!getSupabaseRuntimeConfig().passwordRecovery) {
      this.message.set(
        "La recuperación por correo aún no está habilitada. Contacta con el soporte de la agencia para recuperar el acceso.",
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.error.set("Escribe primero el correo de tu cuenta.");
      return;
    }
    this.busy.set(true);
    try {
      const { error } = await getSupabaseClient()!.auth.resetPasswordForEmail(
        this.email.trim(),
        { redirectTo: window.location.origin + "/cuenta" },
      );
      if (error) throw error;
      this.message.set(
        "Si existe una cuenta con ese correo, recibirás un enlace para recuperar el acceso.",
      );
    } catch (error) {
      this.error.set(productError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
