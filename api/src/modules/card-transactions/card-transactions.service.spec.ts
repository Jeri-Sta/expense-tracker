import { CardTransactionsService } from './card-transactions.service';
import { describe, expect, it, jest } from '@jest/globals';

describe('CardTransactionsService', () => {
  const card = {
    id: 'card',
    closingDay: 25,
    dueDay: 5,
    name: 'Card',
    color: '#000000',
  };

  function createService(invoiceStatus?: 'open' | 'closed' | 'paid') {
    let id = 0;
    const queryBuilder = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn<() => Promise<{ total: number }>>().mockResolvedValue({ total: 0 }),
    };
    const transactionRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value: any) => {
        const addId = (item: any) => ({ ...item, id: item.id || `transaction-${++id}` });
        return Array.isArray(value) ? value.map(addId) : addId(value);
      }),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const invoiceRepository = {
      findOne: jest.fn(async () =>
        invoiceStatus ? { status: invoiceStatus, totalAmount: 0 } : null,
      ),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    const service = new CardTransactionsService(
      transactionRepository as never,
      invoiceRepository as never,
      { findOne: jest.fn(async () => card) } as never,
      { validateForTransaction: jest.fn(async () => undefined) } as never,
      {} as never,
    );
    return { service, transactionRepository };
  }

  function createBatchService(existingInvoices: any[] = []) {
    let id = 0;
    const invoiceRepository = {
      find: jest.fn(async () => existingInvoices),
      findOne: jest.fn(async () => existingInvoices[0] ?? null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value: any) => ({
        ...value,
        id: value.id || `invoice-${++id}`,
      })),
    };
    const dataSource = {
      transaction: jest.fn(async (callback: (manager: any) => Promise<any>) =>
        callback({ getRepository: () => invoiceRepository }),
      ),
    };
    const service = new CardTransactionsService(
      {} as never,
      invoiceRepository as never,
      { findOne: jest.fn(async () => card) } as never,
      { validateForTransaction: jest.fn(async () => undefined) } as never,
      dataSource as never,
    );
    return { service, invoiceRepository, dataSource };
  }

  it('uses the selected invoice even when the purchase date is outside its cycle', async () => {
    const { service, transactionRepository } = createService();

    await service.create('user', 'workspace', {
      description: 'Purchase',
      amount: 10,
      transactionDate: '2026-01-30',
      invoiceDuePeriod: '2026-03',
      creditCardId: 'card',
    });

    expect(transactionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ invoicePeriod: '2026-02', competencyPeriod: '2026-03' }),
    );
  });

  it('creates consecutive installments across December with an exact total', async () => {
    const { service, transactionRepository } = createService();

    await service.create('user', 'workspace', {
      description: 'Purchase',
      amount: 100,
      transactionDate: '2026-01-01',
      invoiceDuePeriod: '2026-12',
      creditCardId: 'card',
      isInstallment: true,
      totalInstallments: 3,
    });

    const installments = transactionRepository.create.mock.calls
      .map(([value]) => value as any)
      .filter((value) => value.isInstallment);
    expect(installments.map((item) => item.invoicePeriod)).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
    expect(installments.map((item) => item.competencyPeriod)).toEqual([
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(installments.reduce((sum, item) => sum + item.amount, 0)).toBe(100);
  });

  it('rejects creation when an affected invoice is closed', async () => {
    const { service, transactionRepository } = createService('closed');

    await expect(
      service.create('user', 'workspace', {
        description: 'Purchase',
        amount: 10,
        transactionDate: '2026-01-01',
        invoiceDuePeriod: '2026-02',
        creditCardId: 'card',
      }),
    ).rejects.toThrow('Invoice 2026-01 is not open');
    expect(transactionRepository.create).not.toHaveBeenCalled();
  });

  it('filters the selected month by the stored competency', async () => {
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getCount: jest.fn<() => Promise<number>>().mockResolvedValue(0),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn<() => Promise<never[]>>().mockResolvedValue([]),
    };
    const transactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const creditCardRepository = { find: jest.fn() };
    const service = new CardTransactionsService(
      transactionRepository as never,
      {} as never,
      creditCardRepository as never,
      {} as never,
      {} as never,
    );

    await service.findAllPaginated('workspace', { dueYear: 2026, dueMonth: 9 });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'transaction.competencyPeriod = :competencyPeriod',
      { competencyPeriod: '2026-09' },
    );
    expect(creditCardRepository.find).not.toHaveBeenCalled();
  });

  it('adds a single-payment purchase to the selected invoice', async () => {
    const { service, invoiceRepository } = createBatchService();

    const response = await service.batchAddToInvoices('user', 'workspace', {
      creditCardId: 'card',
      startDuePeriod: '2026-12',
      totalAmount: 100,
      installments: 1,
    });

    expect(invoiceRepository.save).toHaveBeenCalledTimes(1);
    expect(invoiceRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        period: '2026-11',
        totalAmount: 100,
        status: 'open',
      }),
    );
    expect(response.installmentAmounts).toEqual([100]);
    expect(response.invoices).toHaveLength(1);
  });

  it('splits an installment purchase across consecutive invoices and rounds cents', async () => {
    const { service, invoiceRepository } = createBatchService();

    const response = await service.batchAddToInvoices('user', 'workspace', {
      creditCardId: 'card',
      startDuePeriod: '2026-12',
      totalAmount: 100,
      installments: 3,
    });

    const created = invoiceRepository.create.mock.calls.map(([value]) => value as any);
    expect(created.map((invoice) => invoice.period)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(response.installmentAmounts).toEqual([33.33, 33.33, 33.34]);
    expect(response.installmentAmounts.reduce((sum, amount) => sum + amount, 0)).toBe(100);
  });

  it('increments an existing invoice total', async () => {
    const existing = {
      id: 'invoice-1',
      period: '2026-11',
      totalAmount: 250,
      status: 'open',
    };
    const { service, invoiceRepository } = createBatchService([existing]);

    await service.batchAddToInvoices('user', 'workspace', {
      creditCardId: 'card',
      startDuePeriod: '2026-12',
      totalAmount: 50,
      installments: 1,
    });

    expect(invoiceRepository.create).not.toHaveBeenCalled();
    expect(invoiceRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'invoice-1', totalAmount: 300 }),
    );
  });

  it('rejects the whole batch when any affected invoice is not open', async () => {
    const existing = {
      id: 'invoice-2',
      period: '2026-12',
      totalAmount: 100,
      status: 'closed',
    };
    const { service, invoiceRepository } = createBatchService([existing]);

    await expect(
      service.batchAddToInvoices('user', 'workspace', {
        creditCardId: 'card',
        startDuePeriod: '2026-12',
        totalAmount: 100,
        installments: 3,
      }),
    ).rejects.toThrow('Invoice 2026-12 is not open');
    expect(invoiceRepository.save).not.toHaveBeenCalled();
  });

  it('updates the total of an open invoice and blocks non-open invoices', async () => {
    const existing = {
      id: 'invoice-1',
      period: '2026-11',
      totalAmount: 100,
      status: 'open',
    };
    const openService = createBatchService([existing]);
    const updated = await openService.service.updateInvoiceTotal('card', '2026-11', 'workspace', {
      totalAmount: 420.5,
    });
    expect(updated.totalAmount).toBe(420.5);

    existing.status = 'paid';
    await expect(
      openService.service.updateInvoiceTotal('card', '2026-11', 'workspace', {
        totalAmount: 10,
      }),
    ).rejects.toThrow('Invoice 2026-11 is not open');
  });
});
