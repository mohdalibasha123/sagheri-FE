import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BackendCourseSummary } from './public-content.service';
import { LanguageStateService } from '../state/language-state.service';
import { AuthStateService } from '../state/auth-state.service';

export type CatalogCurrency = 'JOD' | 'USD';
const KEY = 'sagheri_catalog_currency';
function storedCurrency(): CatalogCurrency | null {
  const value = localStorage.getItem(KEY);
  return value === 'JOD' || value === 'USD' ? value : null;
}

@Injectable({ providedIn: 'root' })
export class CatalogPreferencesService {
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageStateService);
  private readonly auth = inject(AuthStateService);
  private readonly explicit = signal<CatalogCurrency | null>(storedCurrency());
  private readonly resolved = signal<CatalogCurrency>('JOD');
  private country = '';
  private generation = 0;
  readonly currency = computed(() => this.explicit() ?? this.resolved());
  constructor() {
    this.resolve();
    effect(() => {
      const country = this.auth.currentUser()?.country;
      if (country) untracked(() => this.residence(country));
    });
  }
  select(value: string): void {
    if (value !== 'JOD' && value !== 'USD') return;
    this.explicit.set(value);
    localStorage.setItem(KEY, value);
    this.resolve();
  }
  residence(country: string): void {
    this.country = country.trim().toUpperCase();
    this.resolve();
  }
  amount(product: Pick<BackendCourseSummary, 'priceAmount' | 'priceAmountUsd'>): number | null {
    const value = this.currency() === 'USD' ? product.priceAmountUsd : product.priceAmount;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }
  price(product: Pick<BackendCourseSummary, 'priceAmount' | 'priceAmountUsd'>): string {
    const amount = this.amount(product);
    return amount === null
      ? this.language.language() === 'en'
        ? 'Price unavailable'
        : 'السعر غير متاح'
      : new Intl.NumberFormat(this.language.language(), {
          style: 'currency',
          currency: this.currency(),
          maximumFractionDigits: 2,
        }).format(amount);
  }
  private resolve(): void {
    const generation = ++this.generation;
    let params = new HttpParams();
    if (this.country) params = params.set('country', this.country);
    const requested = this.explicit() ?? (!this.country ? 'JOD' : null);
    if (requested) params = params.set('currency', requested);
    this.resolved.set(!this.country || this.country === 'JO' ? 'JOD' : 'USD');
    this.http
      .get<{ data: { supportedCurrencies: CatalogCurrency[]; currency: CatalogCurrency } }>(
        `${environment.apiBaseUrl}/catalog/preferences`,
        { params },
      )
      .pipe(timeout(10000))
      .subscribe({
        next: (response) => {
          if (generation === this.generation && ['JOD', 'USD'].includes(response.data.currency))
            this.resolved.set(response.data.currency);
        },
        error: () => {},
      });
  }
}

export function formatDuration(minutes: number | undefined, english: boolean): string {
  if (minutes === undefined || minutes < 0) return '';
  const hours = Math.floor(minutes / 60),
    remainder = minutes % 60;
  return [
    hours ? `${hours} ${english ? (hours === 1 ? 'hour' : 'hours') : 'ساعة'}` : '',
    remainder || !hours ? `${remainder} ${english ? 'minutes' : 'دقيقة'}` : '',
  ]
    .filter(Boolean)
    .join(english ? ' ' : ' و ');
}
