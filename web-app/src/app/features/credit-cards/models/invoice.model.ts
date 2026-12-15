import { InvoiceStatus } from '../../../core/types/common.types';

export type { InvoiceStatus };

export interface Invoice {
  id: string;
  period: string;
  status: InvoiceStatus;
  totalAmount: number;
  paidAt?: Date;
  closingDate?: Date;
  dueDate?: Date;
  creditCardId: string;
  creditCardName?: string;
  creditCardColor?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdateInvoiceStatusDto {
  status: InvoiceStatus;
}

export interface UpdateInvoiceTotalDto {
  totalAmount: number;
}

export interface BatchAddToInvoicesDto {
  creditCardId: string;
  startDuePeriod: string;
  totalAmount: number;
  installments: number;
}

export interface BatchAddToInvoicesResponse {
  invoices: Invoice[];
  installmentAmounts: number[];
  installments: number;
}
