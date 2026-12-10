import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection
} from '@angular/core';
import { provideRouter, withInMemoryScrolling, withRouterConfig } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { provideAnimations } from '@angular/platform-browser/animations';

import { routes } from './app.routes';
import { TenantProductService } from '@viajes/tenant-config';
import { AuthService } from './core/services/auth.service';
import { CatalogService } from './core/services/catalog.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideAppInitializer(() => {
      const auth = inject(AuthService);
      const product = inject(TenantProductService);
      const catalog = inject(CatalogService);
      return auth.whenReady().then(() => product.initialize(auth.profile()?.tenantId)).then(() => catalog.load());
    }),
    provideAnimations(),
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withRouterConfig({ defaultQueryParamsHandling: 'merge' }),
      withInMemoryScrolling({
        anchorScrolling: 'enabled',
        scrollPositionRestoration: 'enabled'
      })
    ),
    provideIonicAngular({
      mode: 'ios'
    })
  ]
};
