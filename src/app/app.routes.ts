import { Routes } from '@angular/router';
import { authGuard, guestGuard, adminGuard, permissionGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  // ─── Public Layout ─────────────────────────────────────────────────────────
  {
    path: '',
    loadComponent: () =>
      import('./core/layout/public-layout/public-layout.component').then(
        (m) => m.PublicLayoutComponent,
      ),
    children: [
      {
        path: 'courses/:courseId/lessons/:lessonId/preview',
        loadComponent: () => import('./features/public/courses/lesson-preview/lesson-preview.component').then(m => m.LessonPreviewComponent),
      },
      {
        path: '',
        loadComponent: () =>
          import('./features/public/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'courses',
        loadComponent: () =>
          import('./features/public/courses/courses-list/courses-list.component').then(
            (m) => m.CoursesListComponent,
          ),
      },
      {
        path: 'courses/:slug',
        loadComponent: () =>
          import('./features/public/courses/course-detail/course-detail.component').then(
            (m) => m.CourseDetailComponent,
          ),
      },
      {
        path: 'specialists',
        loadComponent: () =>
          import(
            './features/public/consultations/specialists-list/specialists-list.component'
          ).then((m) => m.SpecialistsListComponent),
      },
      {
        path: 'specialists/:id',
        loadComponent: () =>
          import(
            './features/public/consultations/specialist-profile/specialist-profile.component'
          ).then((m) => m.SpecialistProfileComponent),
      },
      {
        path: 'consultations/book/:specialistId',
        loadComponent: () =>
          import(
            './features/public/consultations/consultation-booking/consultation-request-route.component'
          ).then((m) => m.ConsultationRequestRouteComponent),
      },
      {
        path: 'faq',
        loadComponent: () =>
          import('./features/public/faq/faq.component').then((m) => m.FaqComponent),
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('./features/public/contact/contact.component').then((m) => m.ContactComponent),
      },
      {
        path: 'about',
        loadComponent: () =>
          import('./features/public/about/about.component').then((m) => m.AboutComponent),
      },
      {
        path: 'terms',
        loadComponent: () =>
          import('./features/public/legal/legal.component').then((m) => m.LegalComponent),
      },
      {
        path: 'privacy',
        loadComponent: () =>
          import('./features/public/legal/legal.component').then((m) => m.LegalComponent),
      },
      {
        path: 'bundles/:slug',
        loadComponent: () => import('./features/public/courses/course-detail/course-detail.component').then(m => m.CourseDetailComponent),
      },
      { path: 'bundles', loadComponent: () => import('./features/public/courses/courses-list/courses-list.component').then(m => m.CoursesListComponent) },
      { path: 'consultations/request/:specialistId', loadComponent: () => import('./features/public/consultations/consultation-booking/consultation-request-route.component').then(m => m.ConsultationRequestRouteComponent) },
      {
        path: 'checkout/course/:courseId',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/checkout/course-checkout/course-checkout.component').then(
            (m) => m.CourseCheckoutComponent,
          ),
      },
      {
        path: 'payment/success',
        canActivate:[authGuard],
        loadComponent: () =>
          import('./features/checkout/payment-success/payment-success.component').then(
            (m) => m.PaymentSuccessComponent,
          ),
      },
      { path:'payment/mock/:reference',canActivate:[authGuard],loadComponent:()=>import('./features/checkout/mock-payment/mock-payment.component').then(m=>m.MockPaymentComponent) },
      {
        path: 'payment/failure',
        canActivate:[authGuard],
        loadComponent: () =>
          import('./features/checkout/payment-failure/payment-failure.component').then(
            (m) => m.PaymentFailureComponent,
          ),
      },
      {
        path: 'payment/pending',
        canActivate:[authGuard],
        loadComponent: () =>
          import('./features/checkout/payment-pending/payment-pending.component').then(
            (m) => m.PaymentPendingComponent,
          ),
      },
    ],
  },

  // ─── Auth Routes ───────────────────────────────────────────────────────────
  {
    path: 'auth',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./core/layout/auth-layout/auth-layout.component').then(
        (m) => m.AuthLayoutComponent,
      ),
    children: [
      {
        path: 'login',
        loadComponent: () =>
          import('./features/auth/login/login.component').then((m) => m.LoginComponent),
      },
      {
        path: 'register',
        loadComponent: () =>
          import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password.component').then(
            (m) => m.ForgotPasswordComponent,
          ),
      },
      {
        path: 'reset-password',
        loadComponent: () =>
          import('./features/auth/reset-password/reset-password.component').then(
            (m) => m.ResetPasswordComponent,
          ),
      },
      {
        path: 'verify-account',
        loadComponent: () =>
          import('./features/auth/verify-account/verify-account.component').then(
            (m) => m.VerifyAccountComponent,
          ),
      },
      { path: '', redirectTo: 'login', pathMatch: 'full' },
    ],
  },

  // ─── User Area ─────────────────────────────────────────────────────────────
  {
    path: 'user',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./core/layout/user-layout/user-layout.component').then(
        (m) => m.UserLayoutComponent,
      ),
    children: [
      { path: 'consultation-requests', data: { requestArea: 'user' }, loadComponent: () => import('./features/consultation-requests/consultation-requests.component').then(m => m.ConsultationRequestsComponent) },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/user/dashboard/user-dashboard.component').then(
            (m) => m.UserDashboardComponent,
          ),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/user/profile/user-profile.component').then(
            (m) => m.UserProfileComponent,
          ),
      },
      {
        path: 'my-courses',
        loadComponent: () =>
          import('./features/user/my-courses/my-courses.component').then(
            (m) => m.MyCoursesComponent,
          ),
      },
      { path: 'sessions', loadComponent: () => import('./features/user/sessions/sessions.component').then(m => m.SessionsComponent) },
      { path: 'courses/:courseId', loadComponent: () => import('./features/user/learning/learning.component').then(m => m.LearningComponent) },
      { path: 'courses/:courseId/lessons/:lessonId', loadComponent: () => import('./features/user/learning/learning.component').then(m => m.LearningComponent) },
      {
        path: 'my-bookings',
        loadComponent: () =>
          import('./features/user/my-bookings/my-bookings.component').then(
            (m) => m.MyBookingsComponent,
          ),
      },
      {
        path: 'payment-history',
        loadComponent: () =>
          import('./features/user/payment-history/payment-history.component').then(
            (m) => m.PaymentHistoryComponent,
          ),
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },

  // ─── Admin Area ─────────────────────────────────────────────────────────────
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () =>
      import('./core/layout/admin-layout/admin-layout.component').then(
        (m) => m.AdminLayoutComponent,
      ),
    children: [
      { path: 'consultation-requests', canActivate: [permissionGuard], data: { requestArea: 'admin', permission: 'BOOKINGS_MANAGE' }, loadComponent: () => import('./features/consultation-requests/consultation-requests.component').then(m => m.ConsultationRequestsComponent) },
      { path: 'users/:id', canActivate: [permissionGuard], data: { permission: 'PROGRESS_READ' }, loadComponent: () => import('./features/admin/users/admin-users.component').then(m => m.AdminUsersComponent) },
      { path: 'bundles', canActivate: [permissionGuard], data: { permission: 'COURSES_MANAGE' }, loadComponent: () => import('./features/admin/courses/admin-courses.component').then(m => m.AdminCoursesComponent) },
      { path: 'faqs', canActivate: [permissionGuard], data: { permission: 'CMS_MANAGE', editorial: 'faqs' }, loadComponent: () => import('./features/admin/editorial/admin-editorial.component').then(m => m.AdminEditorialComponent) },
      { path: 'reviews', canActivate: [permissionGuard], data: { permission: 'CMS_MANAGE', editorial: 'reviews' }, loadComponent: () => import('./features/admin/editorial/admin-editorial.component').then(m => m.AdminEditorialComponent) },
      { path: 'cms', canActivate: [permissionGuard], data: { permission: 'CMS_MANAGE' }, loadComponent: () => import('./features/admin/cms/admin-cms.component').then(m => m.AdminCmsComponent) },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/admin/dashboard/admin-dashboard.component').then(
            (m) => m.AdminDashboardComponent,
          ),
      },
      {
        path: 'courses',
        loadComponent: () =>
          import('./features/admin/courses/admin-courses.component').then(
            (m) => m.AdminCoursesComponent,
          ),
      },
      {
        path: 'specialists',
        loadComponent: () =>
          import('./features/admin/specialists/admin-specialists.component').then(
            (m) => m.AdminSpecialistsComponent,
          ),
      },
      {
        path: 'bookings',
        loadComponent: () =>
          import('./features/admin/bookings/admin-bookings.component').then(
            (m) => m.AdminBookingsComponent,
          ),
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./features/admin/users/admin-users.component').then(
            (m) => m.AdminUsersComponent,
          ),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/admin/settings/admin-settings.component').then(
            (m) => m.AdminSettingsComponent,
          ),
      },
      { path: 'lesson-videos', loadComponent: () => import('./features/admin/lesson-videos/lesson-videos.component').then(m => m.LessonVideosComponent) },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },

  { path: 'consultant/consultation-requests', canActivate: [authGuard,permissionGuard], data: { requestArea:'consultant', permission:'BOOKINGS_OWN_READ' }, loadComponent: () => import('./features/consultation-requests/consultation-requests.component').then(m => m.ConsultationRequestsComponent) },
  { path: '**', redirectTo: '' },
];
