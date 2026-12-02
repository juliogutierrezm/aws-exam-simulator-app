// src/app/app.routes.ts

import { CanDeactivateFn, Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
const sessionLeaveGuard: CanDeactivateFn<{ canLeave: () => Promise<boolean> }> = component => component.canLeave();

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.component').then(m => m.LoginComponent),
    title: 'Iniciar sesión - CloudCase Hub',
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/home.component').then(m => m.HomeComponent),
    pathMatch: 'full',
    title: 'CloudCase Hub',
  },
  {
    path: 'practice',
    canActivate: [authGuard],
    loadComponent: () => import('./features/practice/practice.component').then(m => m.PracticeComponent),
    title: 'Practice - CloudCase Hub',
  },
  {
    path: 'exam',
    canActivate: [authGuard],
    loadComponent: () => import('./features/practice/practice.component').then(m => m.PracticeComponent),
    title: 'Exam - CloudCase Hub',
  },
  {
    path: 'practice/session',
    canActivate: [authGuard],
    canDeactivate: [sessionLeaveGuard],
    loadComponent: () => import('./features/quiz-session/quiz-session.component').then(m => m.QuizSessionComponent),
    title: 'Quiz Session - CloudCase Hub',
  },
  {
    path: 'exam/session',
    canActivate: [authGuard],
    canDeactivate: [sessionLeaveGuard],
    loadComponent: () => import('./features/quiz-session/quiz-session.component').then(m => m.QuizSessionComponent),
    title: 'Exam Session - CloudCase Hub',
  },
  {
    path: 'services',
    canActivate: [authGuard],
    loadComponent: () => import('./features/services/services.component').then(m => m.ServicesComponent),
    title: 'Services - CloudCase Hub',
  },
  {
    path: 'results',
    canActivate: [authGuard],
    loadComponent: () => import('./features/results/results.component').then(m => m.ResultsComponent),
    title: 'Results - CloudCase Hub',
  },
  {
    path: 'review',
    canActivate: [authGuard],
    loadComponent: () => import('./features/review/review.component').then(m => m.ReviewComponent),
    title: 'Review - CloudCase Hub',
  },
  {
    path: 'icon-gallery',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/icon-gallery/icon-gallery.component').then(
        m => m.IconGalleryComponent
      ),
    title: 'Icon Gallery - CloudCase Hub',
  },
  {
    path: 'dev/icons',
    redirectTo: '',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'icon-gallery',
  },
];
