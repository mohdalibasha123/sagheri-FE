import { DestroyRef, Injectable, inject, signal, computed } from '@angular/core';
import { UserProfile } from '../models/auth.model';
import { UserRole } from '../enums';
import { Subject } from 'rxjs';

const TOKEN_KEY = 'sagheri_access_token';
const REFRESH_KEY = 'sagheri_refresh_token';
const USER_KEY = 'sagheri_current_user';
const SESSION_KEY = 'sagheri_session_id';

@Injectable({ providedIn: 'root' })
export class AuthStateService {
  readonly sessionEvents = new Subject<'changed' | 'logout' | 'revoked'>();
  readonly currentSessionId = signal<string | null>(localStorage.getItem(SESSION_KEY));
  readonly currentUser = signal<UserProfile | null>(this.readStoredUser());
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly isAdmin = computed(() =>
    this.currentUser()?.roles.includes(UserRole.ADMIN) ?? false,
  );

  constructor() {
    const storage = (event: StorageEvent) => {
      if (event.key !== USER_KEY && event.key !== SESSION_KEY && event.key !== null) return;
      const user = this.readStoredUser();
      const sessionId = localStorage.getItem(SESSION_KEY);
      if (!user || sessionId !== this.currentSessionId() || user.id !== this.currentUser()?.id) {
        this.sessionEvents.next(user ? 'changed' : 'logout');
      }
      this.currentSessionId.set(sessionId);
      this.currentUser.set(user);
    };
    window.addEventListener('storage', storage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', storage));
  }

  setUser(user: UserProfile, accessToken: string, refreshToken: string, sessionId: string | null = this.currentSessionId()): void {
    if (sessionId !== this.currentSessionId() || user.id !== this.currentUser()?.id) this.sessionEvents.next('changed');
    this.currentUser.set(user);
    localStorage.setItem(TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_KEY, refreshToken);
    if (sessionId) localStorage.setItem(SESSION_KEY, sessionId);
    else localStorage.removeItem(SESSION_KEY);
    this.currentSessionId.set(sessionId);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  clearUser(reason: 'logout' | 'revoked' = 'logout'): void {
    this.sessionEvents.next(reason);
    this.currentUser.set(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(SESSION_KEY);
    this.currentSessionId.set(null);
    localStorage.removeItem(USER_KEY);
  }

  getAccessToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_KEY);
  }

  hasRole(role: UserRole): boolean {
    return this.currentUser()?.roles.includes(role) ?? false;
  }

  hasPermission(permission: string): boolean {
    return this.currentUser()?.permissions.includes(permission) ?? false;
  }

  private readStoredUser(): UserProfile | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as UserProfile) : null;
    } catch {
      localStorage.removeItem(USER_KEY);
      return null;
    }
  }
}
