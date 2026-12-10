import { HttpContextToken } from '@angular/common/http';
export const STOP_ON_AUTH_FAILURE = new HttpContextToken<boolean>(() => false);
