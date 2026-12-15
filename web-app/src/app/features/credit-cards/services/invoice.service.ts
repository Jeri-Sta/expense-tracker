import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { formatPeriod, getAvailablePeriods } from '../../../shared/utils/format.utils';
import {
  BatchAddToInvoicesDto,
  BatchAddToInvoicesResponse,
  Invoice,
  UpdateInvoiceStatusDto,
  UpdateInvoiceTotalDto,
} from '../models/invoice.model';

@Injectable({
  providedIn: 'root',
})
export class InvoiceService {
  private readonly apiUrl = `${environment.apiUrl}/card-transactions`;

  private readonly http = inject(HttpClient);

  getInvoices(creditCardId?: string): Observable<Invoice[]> {
    let params = new HttpParams();
    if (creditCardId) {
      params = params.set('creditCardId', creditCardId);
    }
    return this.http.get<Invoice[]>(`${this.apiUrl}/invoices/all`, { params });
  }

  getInvoice(creditCardId: string, period: string): Observable<Invoice> {
    return this.http.get<Invoice>(`${this.apiUrl}/invoices/${creditCardId}/${period}`);
  }

  getInvoicesByDueMonth(year: number, month: number, creditCardId?: string): Observable<Invoice[]> {
    let params = new HttpParams();
    if (creditCardId) {
      params = params.set('creditCardId', creditCardId);
    }
    return this.http.get<Invoice[]>(`${this.apiUrl}/invoices/by-due-month/${year}/${month}`, {
      params,
    });
  }

  updateInvoiceStatus(
    creditCardId: string,
    period: string,
    status: UpdateInvoiceStatusDto,
  ): Observable<Invoice> {
    return this.http.patch<Invoice>(
      `${this.apiUrl}/invoices/${creditCardId}/${period}/status`,
      status,
    );
  }

  updateInvoiceTotal(
    creditCardId: string,
    period: string,
    total: UpdateInvoiceTotalDto,
  ): Observable<Invoice> {
    return this.http.patch<Invoice>(
      `${this.apiUrl}/invoices/${creditCardId}/${period}/total`,
      total,
    );
  }

  batchAddToInvoices(dto: BatchAddToInvoicesDto): Observable<BatchAddToInvoicesResponse> {
    return this.http.post<BatchAddToInvoicesResponse>(`${this.apiUrl}/invoices/batch`, dto);
  }

  getAvailablePeriods(): { label: string; value: string }[] {
    return getAvailablePeriods(12, 24);
  }

  getCurrentPeriod(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  formatPeriod(period: string): string {
    return formatPeriod(period);
  }
}
