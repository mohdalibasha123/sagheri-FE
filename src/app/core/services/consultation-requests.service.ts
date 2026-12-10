import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import {
  ConsultationRequestInput,
  ConsultationReceipt,
  CustomerRequest,
  StaffRequest,
  Page,
  RequestStatus,
} from '../models/consultation-request.model';
export type RequestArea = 'admin' | 'consultant' | 'user';
@Injectable({ providedIn: 'root' })
export class ConsultationRequestsService {
  private readonly api = inject(ApiService);
  submit(body: ConsultationRequestInput) {
    return this.api.post<ConsultationReceipt>('/consultation-requests', body);
  }
  customer(page: number) {
    return this.api.get<Page<CustomerRequest>>('/user/consultation-requests', { page, size: 20 });
  }
  staff(area: 'admin' | 'consultant', page: number) {
    return this.api.get<Page<StaffRequest>>(`/${area}/consultation-requests`, { page, size: 20 });
  }
  update(area: 'admin' | 'consultant', id: string, status: RequestStatus, staffNotes: string) {
    return this.api.patch<StaffRequest>(
      `/${area}/consultation-requests/${encodeURIComponent(id)}`,
      { status, staffNotes },
    );
  }
}
