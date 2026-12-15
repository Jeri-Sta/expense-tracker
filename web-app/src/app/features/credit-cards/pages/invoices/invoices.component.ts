import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { InvoiceService } from '../../services/invoice.service';
import { CreditCardService } from '../../services/credit-card.service';
import { CreditCard } from '../../models/credit-card.model';
import { Invoice } from '../../models/invoice.model';
import { formatCurrency, formatPeriod } from '../../../../shared/utils/format.utils';
import { parseLocalDate } from '../../../../shared/utils/date.utils';
import { ResponsiveAction } from '../../../../shared/components/responsive-actions/responsive-actions.component';

@Component({
  selector: 'app-invoices-page',
  templateUrl: './invoices.component.html',
  styleUrls: ['./invoices.component.scss'],
})
export class InvoicesComponent implements OnInit {
  invoices: Invoice[] = [];
  creditCards: CreditCard[] = [];
  loading = false;
  loadError: string | null = null;
  saving = false;
  submitted = false;

  filterCardId: string | null = null;
  selectedPeriod = '';

  batchDialog = false;
  totalDialog = false;
  batchForm!: FormGroup;
  totalForm!: FormGroup;
  selectedInvoice: Invoice | null = null;
  periodOptions: { label: string; value: string }[] = [];

  private readonly fb = inject(FormBuilder);
  private readonly invoiceService = inject(InvoiceService);
  private readonly creditCardService = inject(CreditCardService);
  private readonly messageService = inject(MessageService);

  readonly formatCurrency = formatCurrency;

  get primaryPageAction(): ResponsiveAction {
    return {
      label: 'Lançar compra',
      icon: 'pi pi-plus',
      disabled: this.creditCards.length === 0,
      command: () => this.openBatchDialog(),
    };
  }

  ngOnInit(): void {
    this.initializeForms();
    this.periodOptions = this.invoiceService.getAvailablePeriods();
    this.selectedPeriod = this.invoiceService.getCurrentPeriod();
    this.loadCreditCards();
    this.loadInvoices();
  }

  initializeForms(): void {
    this.batchForm = this.fb.group({
      creditCardId: ['', Validators.required],
      startDuePeriod: [this.invoiceService.getCurrentPeriod(), Validators.required],
      totalAmount: [null, [Validators.required, Validators.min(0.01)]],
      installments: [1, [Validators.required, Validators.min(1), Validators.max(120)]],
    });
    this.totalForm = this.fb.group({
      totalAmount: [0, [Validators.required, Validators.min(0)]],
    });
  }

  loadCreditCards(): void {
    this.creditCardService.getAll().subscribe({
      next: (cards) => {
        this.creditCards = cards;
      },
      error: (error) => {
        console.error('Error loading credit cards:', error);
        this.messageService.add({
          severity: 'error',
          summary: 'Erro',
          detail: 'Erro ao carregar cartões de crédito',
        });
      },
    });
  }

  loadInvoices(): void {
    this.loading = true;
    this.loadError = null;

    const [year, month] = this.selectedPeriod.split('-').map(Number);
    const request = this.selectedPeriod
      ? this.invoiceService.getInvoicesByDueMonth(year, month, this.filterCardId || undefined)
      : this.invoiceService.getInvoices(this.filterCardId || undefined);

    request.subscribe({
      next: (invoices) => {
        this.invoices = invoices;
        this.loading = false;
      },
      error: (error) => {
        console.error('Error loading invoices:', error);
        this.loading = false;
        this.loadError = 'Não foi possível carregar as faturas. Tente novamente.';
      },
    });
  }

  onFilterChange(): void {
    this.loadInvoices();
  }

  openBatchDialog(): void {
    this.submitted = false;
    this.batchForm.reset({
      creditCardId: this.filterCardId || this.creditCards[0]?.id || '',
      startDuePeriod: this.invoiceService.getCurrentPeriod(),
      totalAmount: null,
      installments: 1,
    });
    this.batchDialog = true;
  }

  hideBatchDialog(): void {
    this.batchDialog = false;
    this.submitted = false;
  }

  saveBatch(): void {
    if (this.saving) return;
    this.submitted = true;
    if (this.batchForm.invalid) return;

    const value = this.batchForm.value;
    this.saving = true;
    this.invoiceService
      .batchAddToInvoices({
        creditCardId: value.creditCardId,
        startDuePeriod: value.startDuePeriod,
        totalAmount: Number(value.totalAmount),
        installments: Number(value.installments),
      })
      .subscribe({
        next: (response) => {
          this.saving = false;
          this.batchDialog = false;
          this.messageService.add({
            severity: 'success',
            summary: 'Sucesso',
            detail: `${response.invoices.length} ${
              response.invoices.length === 1 ? 'fatura atualizada' : 'faturas atualizadas'
            } com sucesso`,
          });
          this.loadInvoices();
        },
        error: (error) => {
          console.error('Error adding purchase to invoices:', error);
          this.saving = false;
          this.messageService.add({
            severity: 'error',
            summary: 'Erro',
            detail: error?.error?.message || 'Erro ao lançar compra nas faturas',
          });
        },
      });
  }

  openTotalDialog(invoice: Invoice): void {
    this.selectedInvoice = invoice;
    this.submitted = false;
    this.totalForm.reset({ totalAmount: Number(invoice.totalAmount) });
    this.totalDialog = true;
  }

  hideTotalDialog(): void {
    this.totalDialog = false;
    this.selectedInvoice = null;
    this.submitted = false;
  }

  saveTotal(): void {
    if (this.saving || !this.selectedInvoice) return;
    this.submitted = true;
    if (this.totalForm.invalid) return;

    this.saving = true;
    this.invoiceService
      .updateInvoiceTotal(this.selectedInvoice.creditCardId, this.selectedInvoice.period, {
        totalAmount: Number(this.totalForm.value.totalAmount),
      })
      .subscribe({
        next: () => {
          this.saving = false;
          this.totalDialog = false;
          this.selectedInvoice = null;
          this.messageService.add({
            severity: 'success',
            summary: 'Sucesso',
            detail: 'Valor da fatura atualizado com sucesso',
          });
          this.loadInvoices();
        },
        error: (error) => {
          console.error('Error updating invoice total:', error);
          this.saving = false;
          this.messageService.add({
            severity: 'error',
            summary: 'Erro',
            detail: error?.error?.message || 'Erro ao atualizar o valor da fatura',
          });
        },
      });
  }

  toggleInvoiceStatus(invoice: Invoice): void {
    const nextStatus = invoice.status === 'paid' ? 'open' : 'paid';
    this.invoiceService
      .updateInvoiceStatus(invoice.creditCardId, invoice.period, { status: nextStatus })
      .subscribe({
        next: () => {
          this.messageService.add({
            severity: 'success',
            summary: 'Sucesso',
            detail: nextStatus === 'paid' ? 'Fatura marcada como paga' : 'Fatura reaberta',
          });
          this.loadInvoices();
        },
        error: (error) => {
          console.error('Error updating invoice status:', error);
          this.messageService.add({
            severity: 'error',
            summary: 'Erro',
            detail: error?.error?.message || 'Erro ao atualizar o status da fatura',
          });
        },
      });
  }

  getBatchPreview(): string {
    const total = Number(this.batchForm?.get('totalAmount')?.value || 0);
    const installments = Number(this.batchForm?.get('installments')?.value || 1);
    const startPeriod = this.batchForm?.get('startDuePeriod')?.value;
    if (!startPeriod || total <= 0 || installments < 1) return '';

    const endPeriod = this.addMonths(startPeriod, installments - 1);
    const installmentAmount = formatCurrency(total / installments);
    if (installments === 1) {
      return `Será somado ${formatCurrency(total)} na fatura de ${formatPeriod(startPeriod)}.`;
    }
    return `${installments}x de aprox. ${installmentAmount}, de ${formatPeriod(
      startPeriod,
    )} até ${formatPeriod(endPeriod)}.`;
  }

  formatDueDate(date?: Date | string): string {
    if (!date) return '-';
    return parseLocalDate(date).toLocaleDateString('pt-BR');
  }

  getStatusLabel(status: Invoice['status']): string {
    if (status === 'paid') return 'Paga';
    if (status === 'closed') return 'Fechada';
    return 'Aberta';
  }

  getStatusSeverity(status: Invoice['status']): 'success' | 'warning' | 'info' {
    if (status === 'paid') return 'success';
    if (status === 'closed') return 'warning';
    return 'info';
  }

  private addMonths(period: string, months: number): string {
    const [yearStr, monthStr] = period.split('-');
    let year = Number.parseInt(yearStr, 10);
    let month = Number.parseInt(monthStr, 10) - 1 + months;
    while (month > 11) {
      month -= 12;
      year += 1;
    }
    while (month < 0) {
      month += 12;
      year -= 1;
    }
    return `${year}-${String(month + 1).padStart(2, '0')}`;
  }
}
