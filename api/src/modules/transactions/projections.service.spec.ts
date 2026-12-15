import { describe, expect, it, jest } from '@jest/globals';
import { RecurrenceFrequency } from '../../common/enums';
import { RecurringTransaction } from '../recurring-transactions/entities/recurring-transaction.entity';
import { ProjectionsService } from './projections.service';

describe('ProjectionsService', () => {
  it('advances quarterly projections by three months', () => {
    const service = new ProjectionsService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const recurring = {
      frequency: RecurrenceFrequency.QUARTERLY,
      interval: 1,
    } as RecurringTransaction;

    const getNextExecutionDate = Reflect.get(service, 'getNextExecutionDate') as (
      recurring: RecurringTransaction,
      currentDate: Date,
    ) => Date;
    const next = getNextExecutionDate.call(service, recurring, new Date(2026, 0, 15, 12));

    expect(next.getFullYear()).toBe(2026);
    expect(next.getMonth()).toBe(3);
    expect(next.getDate()).toBe(15);
  });

  it('calculates card expenses from the invoice due in the month', async () => {
    const creditCardRepository = {
      find: jest.fn(async () => [{ id: 'card-1', closingDay: 25, dueDay: 5 }]),
    };
    const invoiceRepository = {
      findOne: jest.fn(async () => ({ totalAmount: 350 })),
    };
    const service = new ProjectionsService(
      { find: jest.fn(async () => []) } as never,
      {} as never,
      {
        createQueryBuilder: jest.fn(() => ({
          leftJoinAndSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getMany: jest.fn(async () => []),
        })),
      } as never,
      creditCardRepository as never,
      invoiceRepository as never,
    );

    const calculateMonthStats = Reflect.get(service, 'calculateMonthStats') as (
      workspaceId: string,
      year: number,
      month: number,
    ) => Promise<{ cardExpenses: number; totalExpenses: number }>;

    const stats = await calculateMonthStats.call(service, 'workspace-1', 2026, 3);

    expect(invoiceRepository.findOne).toHaveBeenCalledWith({
      where: { creditCardId: 'card-1', period: '2026-02', workspaceId: 'workspace-1' },
    });
    expect(stats.cardExpenses).toBe(350);
    expect(stats.totalExpenses).toBe(350);
  });
});
