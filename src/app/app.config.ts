// src/app/app.config.ts

import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideAppInitializer,
  provideZoneChangeDetection,
  inject,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { providePrimeNG } from 'primeng/config';
import Aura from '@primeuix/themes/aura';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { LocalProgressService } from './core/services/local-progress.service';

const QUIZ_API_MIGRATION_KEY = 'cloudcase-hub:quiz-api-migration:v1';

function migrateLegacyQuizProgress(): void {
  try {
    if (localStorage.getItem(QUIZ_API_MIGRATION_KEY) === 'done') return;
    inject(LocalProgressService).clearLegacyQuizProgress();
    localStorage.setItem(QUIZ_API_MIGRATION_KEY, 'done');
  } catch {
    // The migration is best effort when browser storage is unavailable.
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    provideAppInitializer(() => {
      migrateLegacyQuizProgress();
      return inject(AuthService).initialize();
    }),
    provideAnimationsAsync(),
    providePrimeNG({
      theme: {
        preset: Aura,
        options: {
          darkModeSelector: '.dark-mode',
          cssLayer: {
            name: 'primeng',
            order: 'tailwind-base, primeng, tailwind-utilities',
          },
        },
      },
    }),
  ],
};
