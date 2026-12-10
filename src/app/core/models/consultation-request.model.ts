export type RequestStatus = 'NEW' | 'CONTACTED' | 'COMPLETED' | 'CANCELLED';
export interface ConsultationRequestInput {
  specialistId: string;
  fullName: string;
  contactMethod: 'EMAIL' | 'WHATSAPP';
  email?: string;
  whatsappNumber?: string;
  country?: string;
  problemDescription: string;
  preferredContactTime?: string;
}
export interface ConsultationReceipt {
  id: string;
  status: RequestStatus;
  confirmationAr: string;
  confirmationEn: string;
}
export interface CustomerRequest {
  id: string;
  specialistId: string;
  status: RequestStatus;
  createdAt: string;
}
export interface StaffRequest extends CustomerRequest {
  specialistNameAr: string;
  specialistNameEn: string;
  fullName: string;
  email?: string;
  whatsappNumber?: string;
  country?: string;
  contactMethod: 'EMAIL' | 'WHATSAPP';
  problemDescription: string;
  preferredContactTime?: string;
  staffNotes?: string;
  updatedAt: string;
}
export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
