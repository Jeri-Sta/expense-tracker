import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { CardTransaction } from './entities/card-transaction.entity';
import { Invoice } from './entities/invoice.entity';
import { CreditCard } from '../credit-cards/entities/credit-card.entity';
import { CreateCardTransactionDto } from './dto/create-card-transaction.dto';
import { UpdateCardTransactionDto } from './dto/update-card-transaction.dto';
import {
  CardTransactionResponseDto,
  PaginatedCardTransactionsResponse,
} from './dto/card-transaction-response.dto';
import { CardTransactionFilterDto } from './dto/card-transaction-filter.dto';
import {
  BatchAddToInvoicesDto,
  BatchAddToInvoicesResponseDto,
  InvoiceResponseDto,
  UpdateInvoiceStatusDto,
  UpdateInvoiceTotalDto,
} from './dto/invoice.dto';
import { InvoiceStatus, CategoryType } from '../../common/enums';
import { CategoriesService } from '../categories/categories.service';
import { splitAmount } from '../../common/utils/money.utils';
import { parseLocalDate, getCurrentPeriod } from '../../common/utils/date.utils';
import {
  getInvoiceCompetencyPeriod,
  getInvoicePeriodFromDuePeriod,
  getInvoicePeriodsWithDueDateInMonth,
} from '../../common/utils/invoice.utils';

@Injectable()
export class CardTransactionsService {
  constructor(
    @InjectRepository(CardTransaction)
    private readonly transactionRepository: Repository<CardTransaction>,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(CreditCard)
    private readonly creditCardRepository: Repository<CreditCard>,
    private readonly categoriesService: CategoriesService,
    private readonly dataSource: DataSource,
  ) {}

  async create(
    userId: string,
    workspaceId: string,
    createDto: CreateCardTransactionDto,
  ): Promise<CardTransactionResponseDto> {
    // Validate credit card belongs to user and workspace
    const creditCard = await this.creditCardRepository.findOne({
      where: { id: createDto.creditCardId, workspaceId },
    });

    if (!creditCard) {
      throw new NotFoundException('Credit card not found');
    }

    await this.categoriesService.validateForTransaction(
      createDto.categoryId,
      workspaceId,
      CategoryType.EXPENSE,
    );

    // Validate installments
    if (
      createDto.isInstallment &&
      (!createDto.totalInstallments || createDto.totalInstallments < 2)
    ) {
      throw new BadRequestException(
        'Total installments must be at least 2 for installment purchases',
      );
    }

    const baseInvoicePeriod = getInvoicePeriodFromDuePeriod(
      createDto.invoiceDuePeriod,
      creditCard.closingDay,
      creditCard.dueDay,
    );
    const periods = Array.from(
      { length: createDto.isInstallment ? createDto.totalInstallments! : 1 },
      (_, index) => this.addMonthsToInvoicePeriod(baseInvoicePeriod, index),
    );
    await this.assertInvoicesOpen(creditCard.id, periods, workspaceId);

    if (createDto.isInstallment && createDto.totalInstallments) {
      // Create parent transaction (first installment)
      return this.createInstallmentTransaction(
        userId,
        workspaceId,
        createDto,
        creditCard,
        baseInvoicePeriod,
      );
    } else {
      // Create single transaction
      return this.createSingleTransaction(
        userId,
        workspaceId,
        createDto,
        creditCard,
        baseInvoicePeriod,
      );
    }
  }

  private async createSingleTransaction(
    userId: string,
    workspaceId: string,
    createDto: CreateCardTransactionDto,
    creditCard: CreditCard,
    invoicePeriod: string,
  ): Promise<CardTransactionResponseDto> {
    const transaction = this.transactionRepository.create({
      description: createDto.description,
      amount: createDto.amount,
      transactionDate: parseLocalDate(createDto.transactionDate),
      invoicePeriod,
      competencyPeriod: getInvoiceCompetencyPeriod(
        invoicePeriod,
        creditCard.closingDay,
        creditCard.dueDay,
      ),
      isInstallment: false,
      creditCardId: createDto.creditCardId,
      categoryId: createDto.categoryId,
      userId,
      workspaceId,
    });

    const savedTransaction = await this.transactionRepository.save(transaction);
    await this.recalculateInvoiceTotalFromTransactions(
      creditCard.id,
      invoicePeriod,
      userId,
      workspaceId,
      creditCard,
    );

    return this.mapToResponseDto(savedTransaction, creditCard);
  }

  private async createInstallmentTransaction(
    userId: string,
    workspaceId: string,
    createDto: CreateCardTransactionDto,
    creditCard: CreditCard,
    baseInvoicePeriod: string,
  ): Promise<CardTransactionResponseDto> {
    const totalInstallments = createDto.totalInstallments!;
    const installmentAmounts = splitAmount(createDto.amount, totalInstallments);
    const transactions: CardTransaction[] = [];

    // Create all installment transactions
    for (let i = 1; i <= totalInstallments; i++) {
      const invoicePeriod = this.addMonthsToInvoicePeriod(baseInvoicePeriod, i - 1);
      const competencyPeriod = getInvoiceCompetencyPeriod(
        invoicePeriod,
        creditCard.closingDay,
        creditCard.dueDay,
      );

      const transaction = this.transactionRepository.create({
        description: createDto.description,
        amount: installmentAmounts[i - 1],
        transactionDate: parseLocalDate(createDto.transactionDate),
        invoicePeriod,
        competencyPeriod,
        isInstallment: true,
        installmentNumber: i,
        totalInstallments: createDto.totalInstallments,
        creditCardId: createDto.creditCardId,
        categoryId: createDto.categoryId,
        userId,
        workspaceId,
      });

      transactions.push(transaction);
    }

    // Save all transactions
    const savedTransactions = await this.transactionRepository.save(transactions);

    // Set parent-child relationships (first transaction is parent)
    const parentTransaction = savedTransactions[0];
    for (let i = 1; i < savedTransactions.length; i++) {
      savedTransactions[i].parentTransactionId = parentTransaction.id;
    }
    await this.transactionRepository.save(savedTransactions.slice(1));

    // Update invoice totals for all affected periods
    const uniquePeriods = [...new Set(transactions.map((t) => t.invoicePeriod))];
    for (const period of uniquePeriods) {
      await this.recalculateInvoiceTotalFromTransactions(
        creditCard.id,
        period,
        userId,
        workspaceId,
        creditCard,
      );
    }

    return this.mapToResponseDto(parentTransaction, creditCard);
  }

  /**
   * Find all card transactions with pagination and sorting support
   */
  async findAllPaginated(
    workspaceId: string,
    filterDto: CardTransactionFilterDto,
  ): Promise<PaginatedCardTransactionsResponse> {
    const {
      creditCardId,
      invoicePeriod,
      dueYear,
      dueMonth,
      page = 1,
      limit = 10,
      sortField = 'transactionDate',
      sortOrder = 'DESC',
    } = filterDto;

    const competencyPeriod =
      dueYear && dueMonth ? `${dueYear}-${String(dueMonth).padStart(2, '0')}` : undefined;

    const queryBuilder = this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.creditCard', 'creditCard')
      .leftJoinAndSelect('transaction.category', 'category')
      .leftJoinAndSelect('transaction.parentTransaction', 'parent')
      .where('transaction.workspaceId = :workspaceId', {
        workspaceId,
      });

    // The selected month represents the competency explicitly assigned by the user.
    if (competencyPeriod) {
      queryBuilder.andWhere('transaction.competencyPeriod = :competencyPeriod', {
        competencyPeriod,
      });
    } else if (invoicePeriod) {
      queryBuilder.andWhere('transaction.invoicePeriod = :invoicePeriod', { invoicePeriod });
    } else {
      // When not filtering by period, only get parent transactions
      queryBuilder.andWhere('transaction.parentTransactionId IS NULL');
    }

    if (creditCardId) {
      queryBuilder.andWhere('transaction.creditCardId = :creditCardId', { creditCardId });
    }

    // Apply sorting
    const sortColumn =
      sortField === 'transactionDate'
        ? 'transaction.transactionDate'
        : sortField === 'description'
          ? 'transaction.description'
          : sortField === 'amount'
            ? 'transaction.amount'
            : 'transaction.createdAt';
    queryBuilder.orderBy(sortColumn, sortOrder);

    // Get total count before pagination
    const total = await queryBuilder.getCount();

    // Apply pagination
    const skip = (page - 1) * limit;
    queryBuilder.skip(skip).take(limit);

    const transactions = await queryBuilder.getMany();

    // Map to response DTOs
    const data = transactions.map((t) => {
      const parentTransaction = t.parentTransaction;
      return {
        id: t.id,
        description: parentTransaction ? parentTransaction.description : t.description,
        amount: Number(t.amount),
        transactionDate: t.transactionDate,
        invoicePeriod: t.invoicePeriod,
        competencyPeriod: t.competencyPeriod,
        isInstallment: t.isInstallment,
        installmentNumber: t.installmentNumber,
        totalInstallments: t.totalInstallments || parentTransaction?.totalInstallments,
        installmentLabel:
          t.isInstallment &&
          t.installmentNumber &&
          (t.totalInstallments || parentTransaction?.totalInstallments)
            ? `${t.installmentNumber}/${t.totalInstallments || parentTransaction?.totalInstallments}`
            : undefined,
        parentTransactionId: t.parentTransactionId,
        creditCardId: t.creditCardId,
        creditCardName: t.creditCard?.name,
        creditCardColor: t.creditCard?.color,
        categoryId: t.categoryId,
        categoryName: t.category?.name,
        categoryColor: t.category?.color,
        categoryIcon: t.category?.icon,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      };
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findAll(
    workspaceId: string,
    creditCardId?: string,
    invoicePeriod?: string,
  ): Promise<CardTransactionResponseDto[]> {
    // When filtering by invoicePeriod, we need to get all transactions that have installments in that period
    // This includes both parent transactions and child transactions that fall in the period

    if (invoicePeriod) {
      // Get all transactions (both parent and child) for the period
      const periodQueryBuilder = this.transactionRepository
        .createQueryBuilder('transaction')
        .leftJoinAndSelect('transaction.creditCard', 'creditCard')
        .leftJoinAndSelect('transaction.category', 'category')
        .leftJoinAndSelect('transaction.parentTransaction', 'parent')
        .where('transaction.workspaceId = :workspaceId', {
          workspaceId,
        })
        .andWhere('transaction.invoicePeriod = :invoicePeriod', { invoicePeriod });

      if (creditCardId) {
        periodQueryBuilder.andWhere('transaction.creditCardId = :creditCardId', { creditCardId });
      }

      periodQueryBuilder.orderBy('transaction.transactionDate', 'DESC');

      const periodTransactions = await periodQueryBuilder.getMany();

      // Map transactions: for child transactions, we need to show them as the installment they are
      return periodTransactions.map((t) => {
        // If it's a child transaction, get parent info for the original description
        const parentTransaction = t.parentTransaction;

        return {
          id: t.id,
          description: parentTransaction ? parentTransaction.description : t.description,
          amount: Number(t.amount),
          transactionDate: t.transactionDate,
          invoicePeriod: t.invoicePeriod,
          competencyPeriod: t.competencyPeriod,
          isInstallment: t.isInstallment,
          installmentNumber: t.installmentNumber,
          totalInstallments: t.totalInstallments || parentTransaction?.totalInstallments,
          installmentLabel:
            t.isInstallment &&
            t.installmentNumber &&
            (t.totalInstallments || parentTransaction?.totalInstallments)
              ? `${t.installmentNumber}/${t.totalInstallments || parentTransaction?.totalInstallments}`
              : undefined,
          parentTransactionId: t.parentTransactionId,
          creditCardId: t.creditCardId,
          creditCardName: t.creditCard?.name,
          creditCardColor: t.creditCard?.color,
          categoryId: t.categoryId,
          categoryName: t.category?.name,
          categoryColor: t.category?.color,
          categoryIcon: t.category?.icon,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        };
      });
    }

    // When not filtering by period, return parent transactions with their children
    const queryBuilder = this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.creditCard', 'creditCard')
      .leftJoinAndSelect('transaction.category', 'category')
      .leftJoinAndSelect('transaction.childTransactions', 'children')
      .where('transaction.workspaceId = :workspaceId', {
        workspaceId,
      })
      .andWhere('transaction.parentTransactionId IS NULL'); // Only get parent transactions

    if (creditCardId) {
      queryBuilder.andWhere('transaction.creditCardId = :creditCardId', { creditCardId });
    }

    queryBuilder.orderBy('transaction.transactionDate', 'DESC');

    const transactions = await queryBuilder.getMany();
    return transactions.map((t) => this.mapToResponseDto(t, t.creditCard, t.childTransactions));
  }

  async findByCard(
    workspaceId: string,
    creditCardId: string,
  ): Promise<CardTransactionResponseDto[]> {
    return this.findAll(workspaceId, creditCardId);
  }

  async findByInvoice(
    workspaceId: string,
    creditCardId: string,
    invoicePeriod: string,
  ): Promise<CardTransactionResponseDto[]> {
    return this.findAll(workspaceId, creditCardId, invoicePeriod);
  }

  async findOne(id: string, workspaceId: string): Promise<CardTransactionResponseDto> {
    const transaction = await this.transactionRepository.findOne({
      where: { id, workspaceId },
      relations: ['creditCard', 'category', 'childTransactions'],
    });

    if (!transaction) {
      throw new NotFoundException('Card transaction not found');
    }

    return this.mapToResponseDto(
      transaction,
      transaction.creditCard,
      transaction.childTransactions,
    );
  }

  async update(
    id: string,
    userId: string,
    workspaceId: string,
    updateDto: UpdateCardTransactionDto,
  ): Promise<CardTransactionResponseDto> {
    const transaction = await this.transactionRepository.findOne({
      where: { id, workspaceId },
      relations: ['creditCard', 'category', 'childTransactions'],
    });

    if (!transaction) {
      throw new NotFoundException('Card transaction not found');
    }

    // Cannot update child transactions directly
    if (transaction.parentTransactionId) {
      throw new BadRequestException(
        'Cannot update installment child transactions directly. Update the parent transaction.',
      );
    }

    await this.categoriesService.validateForTransaction(
      updateDto.categoryId || undefined,
      workspaceId,
      CategoryType.EXPENSE,
    );

    const affectedPeriods = new Set([
      transaction.invoicePeriod,
      ...(transaction.childTransactions || []).map((child) => child.invoicePeriod),
    ]);

    // Build update object for the parent transaction
    const updateFields: Partial<CardTransaction> = {};

    if (updateDto.description !== undefined) {
      updateFields.description = updateDto.description;
    }
    if (updateDto.amount !== undefined && !transaction.isInstallment) {
      updateFields.amount = updateDto.amount;
    }
    if ('categoryId' in updateDto) {
      updateFields.categoryId = updateDto.categoryId || null;
    }
    if (updateDto.transactionDate !== undefined) {
      updateFields.transactionDate = parseLocalDate(updateDto.transactionDate);
    }

    const baseInvoicePeriod = updateDto.invoiceDuePeriod
      ? getInvoicePeriodFromDuePeriod(
          updateDto.invoiceDuePeriod,
          transaction.creditCard.closingDay,
          transaction.creditCard.dueDay,
        )
      : transaction.invoicePeriod;
    const installments = [transaction, ...(transaction.childTransactions || [])].sort(
      (a, b) => (a.installmentNumber || 0) - (b.installmentNumber || 0),
    );
    const newPeriods = installments.map((_, index) =>
      this.addMonthsToInvoicePeriod(baseInvoicePeriod, index),
    );
    if (updateDto.amount !== undefined || updateDto.invoiceDuePeriod !== undefined) {
      await this.assertInvoicesOpen(
        transaction.creditCardId,
        [...affectedPeriods, ...newPeriods],
        workspaceId,
      );
    }
    if (updateDto.invoiceDuePeriod !== undefined) {
      updateFields.invoicePeriod = baseInvoicePeriod;
      updateFields.competencyPeriod = updateDto.invoiceDuePeriod;
    }

    // Update parent transaction using repository.update for direct SQL update
    await this.transactionRepository.update({ id }, updateFields);

    // Update child transactions if this is a parent installment transaction
    if (
      transaction.isInstallment &&
      transaction.childTransactions &&
      transaction.childTransactions.length > 0
    ) {
      const installmentAmounts = splitAmount(
        updateDto.amount ?? installments.reduce((sum, item) => sum + Number(item.amount), 0),
        installments.length,
      );

      for (let index = 0; index < installments.length; index++) {
        const itemUpdate: Partial<CardTransaction> = {};
        if ('categoryId' in updateDto) itemUpdate.categoryId = updateDto.categoryId || null;
        if (updateDto.description !== undefined) itemUpdate.description = updateDto.description;
        if (updateDto.amount !== undefined) {
          itemUpdate.amount = installmentAmounts[index];
        }
        if (updateDto.transactionDate !== undefined) {
          itemUpdate.transactionDate = parseLocalDate(updateDto.transactionDate);
        }
        if (updateDto.invoiceDuePeriod !== undefined) {
          itemUpdate.invoicePeriod = this.addMonthsToInvoicePeriod(baseInvoicePeriod, index);
          affectedPeriods.add(itemUpdate.invoicePeriod);
          itemUpdate.competencyPeriod = getInvoiceCompetencyPeriod(
            itemUpdate.invoicePeriod,
            transaction.creditCard.closingDay,
            transaction.creditCard.dueDay,
          );
        }
        await this.transactionRepository.update({ id: installments[index].id }, itemUpdate);
      }
    }

    // Update invoice totals
    const creditCard = await this.creditCardRepository.findOne({
      where: { id: transaction.creditCardId },
    });

    if (updateDto.amount !== undefined || updateDto.invoiceDuePeriod !== undefined) {
      affectedPeriods.add(updateFields.invoicePeriod || transaction.invoicePeriod);
      for (const period of affectedPeriods) {
        await this.recalculateInvoiceTotalFromTransactions(
          transaction.creditCardId,
          period,
          userId,
          workspaceId,
          creditCard!,
        );
      }
    }

    // Reload transaction with updated category relation
    const updatedTransaction = await this.transactionRepository.findOne({
      where: { id },
      relations: ['creditCard', 'category', 'childTransactions'],
    });

    return this.mapToResponseDto(
      updatedTransaction!,
      updatedTransaction!.creditCard,
      updatedTransaction!.childTransactions,
    );
  }

  async remove(id: string, userId: string, workspaceId: string): Promise<void> {
    const transaction = await this.transactionRepository.findOne({
      where: { id, workspaceId },
      relations: ['childTransactions', 'creditCard'],
    });

    if (!transaction) {
      throw new NotFoundException('Card transaction not found');
    }

    const affectedPeriods: string[] = [transaction.invoicePeriod];
    const creditCardId = transaction.creditCardId;

    // If it's a parent installment, delete all children
    if (transaction.childTransactions && transaction.childTransactions.length > 0) {
      for (const child of transaction.childTransactions) {
        if (!affectedPeriods.includes(child.invoicePeriod)) {
          affectedPeriods.push(child.invoicePeriod);
        }
      }
    }

    await this.assertInvoicesOpen(creditCardId, affectedPeriods, workspaceId);
    if (transaction.childTransactions && transaction.childTransactions.length > 0) {
      await this.transactionRepository.remove(transaction.childTransactions);
    }

    await this.transactionRepository.remove(transaction);

    // Update invoice totals for all affected periods
    const creditCard = await this.creditCardRepository.findOne({
      where: { id: creditCardId },
    });

    for (const period of affectedPeriods) {
      await this.recalculateInvoiceTotalFromTransactions(
        creditCardId,
        period,
        userId,
        workspaceId,
        creditCard!,
      );
    }
  }

  // Invoice management
  async getInvoices(workspaceId: string, creditCardId?: string): Promise<InvoiceResponseDto[]> {
    const queryBuilder = this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.creditCard', 'creditCard')
      .where('invoice.workspaceId = :workspaceId', {
        workspaceId,
      });

    if (creditCardId) {
      queryBuilder.andWhere('invoice.creditCardId = :creditCardId', { creditCardId });
    }

    queryBuilder.orderBy('invoice.period', 'DESC');

    const invoices = await queryBuilder.getMany();
    return invoices.map((inv) => this.mapInvoiceToResponseDto(inv));
  }

  async getInvoice(
    creditCardId: string,
    period: string,
    workspaceId: string,
  ): Promise<InvoiceResponseDto> {
    const invoice = await this.invoiceRepository.findOne({
      where: { creditCardId, period, workspaceId },
      relations: ['creditCard'],
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    return this.mapInvoiceToResponseDto(invoice);
  }

  async updateInvoiceStatus(
    creditCardId: string,
    period: string,
    workspaceId: string,
    updateDto: UpdateInvoiceStatusDto,
  ): Promise<InvoiceResponseDto> {
    let invoice = await this.invoiceRepository.findOne({
      where: { creditCardId, period, workspaceId },
      relations: ['creditCard'],
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    invoice.status = updateDto.status;
    if (updateDto.status === InvoiceStatus.PAID) {
      invoice.paidAt = new Date();
    } else {
      invoice.paidAt = null as any;
    }

    invoice = await this.invoiceRepository.save(invoice);
    return this.mapInvoiceToResponseDto(invoice);
  }

  async updateInvoiceTotal(
    creditCardId: string,
    period: string,
    workspaceId: string,
    updateDto: UpdateInvoiceTotalDto,
  ): Promise<InvoiceResponseDto> {
    const invoice = await this.invoiceRepository.findOne({
      where: { creditCardId, period, workspaceId },
      relations: ['creditCard'],
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    if (invoice.status !== InvoiceStatus.OPEN) {
      throw new BadRequestException(`Invoice ${period} is not open`);
    }

    invoice.totalAmount = updateDto.totalAmount;
    const savedInvoice = await this.invoiceRepository.save(invoice);
    return this.mapInvoiceToResponseDto(savedInvoice);
  }

  /**
   * Adds a purchase to the starting invoice and the following ones, splitting
   * the total amount across the requested number of installments. No
   * installment transactions are created; only invoice totals are updated.
   */
  async batchAddToInvoices(
    userId: string,
    workspaceId: string,
    dto: BatchAddToInvoicesDto,
  ): Promise<BatchAddToInvoicesResponseDto> {
    const creditCard = await this.creditCardRepository.findOne({
      where: { id: dto.creditCardId, workspaceId },
    });

    if (!creditCard) {
      throw new NotFoundException('Credit card not found');
    }

    const baseInvoicePeriod = getInvoicePeriodFromDuePeriod(
      dto.startDuePeriod,
      creditCard.closingDay,
      creditCard.dueDay,
    );
    const installmentAmounts = splitAmount(dto.totalAmount, dto.installments);
    const periods = Array.from({ length: dto.installments }, (_, index) =>
      this.addMonthsToInvoicePeriod(baseInvoicePeriod, index),
    );

    const savedInvoices = await this.dataSource.transaction(async (manager) => {
      const invoiceRepository = manager.getRepository(Invoice);
      const existingInvoices = await invoiceRepository.find({
        where: {
          creditCardId: creditCard.id,
          workspaceId,
          period: In(periods),
        },
      });
      const invoicesByPeriod = new Map(
        existingInvoices.map((invoice) => [invoice.period, invoice]),
      );

      for (const period of periods) {
        const invoice = invoicesByPeriod.get(period);
        if (invoice && invoice.status !== InvoiceStatus.OPEN) {
          throw new BadRequestException(`Invoice ${period} is not open`);
        }
      }

      const result: Invoice[] = [];
      for (let index = 0; index < periods.length; index++) {
        const period = periods[index];
        let invoice = invoicesByPeriod.get(period);

        if (!invoice) {
          invoice = invoiceRepository.create({
            period,
            creditCardId: creditCard.id,
            userId,
            workspaceId,
            totalAmount: installmentAmounts[index],
            status: InvoiceStatus.OPEN,
            ...this.buildInvoiceDates(period, creditCard),
          });
        } else {
          invoice.totalAmount = Number(invoice.totalAmount) + installmentAmounts[index];
        }

        result.push(await invoiceRepository.save(invoice));
      }

      return result;
    });

    return {
      invoices: savedInvoices.map((invoice) => this.mapInvoiceToResponseDto(invoice, creditCard)),
      installmentAmounts,
      installments: dto.installments,
    };
  }

  // Summary methods for dashboard
  async getCardUsage(workspaceId: string, creditCardId: string): Promise<number> {
    const currentPeriod = getCurrentPeriod();

    const result = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('SUM(transaction.amount)', 'total')
      .where('transaction.workspaceId = :workspaceId', {
        workspaceId,
      })
      .andWhere('transaction.creditCardId = :creditCardId', { creditCardId })
      .andWhere('transaction.invoicePeriod = :period', { period: currentPeriod })
      .getRawOne();

    return Number(result?.total || 0);
  }

  async getPendingInstallments(
    workspaceId: string,
    period?: string,
  ): Promise<CardTransactionResponseDto[]> {
    const targetPeriod = period || getCurrentPeriod();

    const transactions = await this.transactionRepository
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.creditCard', 'creditCard')
      .leftJoinAndSelect('transaction.category', 'category')
      .where('transaction.workspaceId = :workspaceId', {
        workspaceId,
      })
      .andWhere('transaction.isInstallment = :isInstallment', { isInstallment: true })
      .andWhere('transaction.invoicePeriod >= :period', { period: targetPeriod })
      .andWhere('transaction.parentTransactionId IS NULL')
      .orderBy('transaction.invoicePeriod', 'ASC')
      .addOrderBy('transaction.transactionDate', 'DESC')
      .getMany();

    return transactions.map((t) => this.mapToResponseDto(t, t.creditCard));
  }

  async getMonthlyCardExpenses(workspaceId: string, period: string): Promise<number> {
    const result = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('SUM(transaction.amount)', 'total')
      .where('transaction.workspaceId = :workspaceId', {
        workspaceId,
      })
      .andWhere('transaction.invoicePeriod = :period', { period })
      .getRawOne();

    return Number(result?.total || 0);
  }

  /**
   * Get invoices by the invoice due month.
   * This returns invoices that have their due date in the target month/year.
   */
  async getInvoicesByDueMonth(
    workspaceId: string,
    year: number,
    month: number,
    creditCardId?: string,
  ): Promise<InvoiceResponseDto[]> {
    // Get all credit cards for the user to determine invoice periods
    const whereCondition: any = { workspaceId, isActive: true };
    if (creditCardId) {
      whereCondition.id = creditCardId;
    }

    const creditCards = await this.creditCardRepository.find({
      where: whereCondition,
    });

    if (creditCards.length === 0) {
      return [];
    }

    const allInvoices: InvoiceResponseDto[] = [];

    for (const card of creditCards) {
      // Calculate which invoice period has due date in the target month
      const [invoicePeriod] = getInvoicePeriodsWithDueDateInMonth(
        card.closingDay,
        card.dueDay,
        year,
        month,
      );

      // Get invoice for this card and period
      const invoice = await this.invoiceRepository.findOne({
        where: { creditCardId: card.id, period: invoicePeriod, workspaceId },
        relations: ['creditCard'],
      });

      if (invoice) {
        allInvoices.push(this.mapInvoiceToResponseDto(invoice));
      }
    }

    return allInvoices;
  }

  /**
   * Get card transactions by the invoice due month.
   * This calculates which invoice periods have their due date in the target month/year.
   */
  async findByDueMonth(
    workspaceId: string,
    year: number,
    month: number,
    creditCardId?: string,
  ): Promise<CardTransactionResponseDto[]> {
    // Get all credit cards for the user to determine invoice periods
    const whereCondition: any = { workspaceId, isActive: true };
    if (creditCardId) {
      whereCondition.id = creditCardId;
    }

    const creditCards = await this.creditCardRepository.find({
      where: whereCondition,
    });

    if (creditCards.length === 0) {
      return [];
    }

    const allTransactions: CardTransactionResponseDto[] = [];

    for (const card of creditCards) {
      // Calculate which invoice period has due date in the target month
      const [invoicePeriod] = getInvoicePeriodsWithDueDateInMonth(
        card.closingDay,
        card.dueDay,
        year,
        month,
      );

      // Get transactions for this card and period
      const transactions = await this.findAll(workspaceId, card.id, invoicePeriod);
      allTransactions.push(...transactions);
    }

    // Sort by transaction date descending
    return allTransactions.sort(
      (a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime(),
    );
  }

  // Helper methods
  private addMonthsToInvoicePeriod(invoicePeriod: string, months: number): string {
    const [yearStr, monthStr] = invoicePeriod.split('-');
    let year = parseInt(yearStr);
    let month = parseInt(monthStr) - 1 + months;

    while (month > 11) {
      month -= 12;
      year += 1;
    }

    return `${year}-${String(month + 1).padStart(2, '0')}`;
  }

  private async assertInvoicesOpen(
    creditCardId: string,
    periods: Iterable<string>,
    workspaceId: string,
  ): Promise<void> {
    for (const period of new Set(periods)) {
      const invoice = await this.invoiceRepository.findOne({
        where: { creditCardId, period, workspaceId },
      });
      if (invoice && invoice.status !== InvoiceStatus.OPEN) {
        throw new BadRequestException(`Invoice ${period} is not open`);
      }
    }
  }

  private async recalculateInvoiceTotalFromTransactions(
    creditCardId: string,
    period: string,
    userId: string,
    workspaceId: string,
    creditCard: CreditCard,
  ): Promise<void> {
    // Calculate total for this invoice period
    const result = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('SUM(transaction.amount)', 'total')
      .where('transaction.creditCardId = :creditCardId', { creditCardId })
      .andWhere('transaction.invoicePeriod = :period', { period })
      .getRawOne();

    const totalAmount = Number(result?.total || 0);

    // Find or create invoice
    let invoice = await this.invoiceRepository.findOne({
      where: { creditCardId, period },
    });

    if (!invoice) {
      invoice = this.invoiceRepository.create({
        period,
        creditCardId,
        userId,
        workspaceId,
        totalAmount,
        ...this.buildInvoiceDates(period, creditCard),
        status: InvoiceStatus.OPEN,
      });
    } else {
      invoice.totalAmount = totalAmount;
    }

    await this.invoiceRepository.save(invoice);
  }

  private buildInvoiceDates(
    period: string,
    creditCard: CreditCard,
  ): { closingDate: Date; dueDate: Date } {
    const [yearStr, monthStr] = period.split('-');
    const year = parseInt(yearStr);
    const month = parseInt(monthStr) - 1;

    const closingDate = new Date(year, month, creditCard.closingDay);
    const dueDate = new Date(year, month, creditCard.dueDay);

    // If due day is before closing day, due date is next month
    if (creditCard.dueDay <= creditCard.closingDay) {
      dueDate.setMonth(dueDate.getMonth() + 1);
    }

    return { closingDate, dueDate };
  }

  private mapToResponseDto(
    transaction: CardTransaction,
    creditCard?: CreditCard,
    childTransactions?: CardTransaction[],
  ): CardTransactionResponseDto {
    const dto: CardTransactionResponseDto = {
      id: transaction.id,
      description: transaction.description,
      amount: Number(transaction.amount),
      transactionDate: transaction.transactionDate,
      invoicePeriod: transaction.invoicePeriod,
      competencyPeriod: transaction.competencyPeriod,
      isInstallment: transaction.isInstallment,
      installmentNumber: transaction.installmentNumber,
      totalInstallments: transaction.totalInstallments,
      installmentLabel: transaction.isInstallment
        ? `${transaction.installmentNumber}/${transaction.totalInstallments}`
        : undefined,
      parentTransactionId: transaction.parentTransactionId,
      creditCardId: transaction.creditCardId,
      creditCardName: creditCard?.name,
      creditCardColor: creditCard?.color,
      categoryId: transaction.categoryId,
      categoryName: (transaction as any).category?.name,
      categoryColor: (transaction as any).category?.color,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
    };

    if (childTransactions && childTransactions.length > 0) {
      dto.childTransactions = childTransactions.map((child) =>
        this.mapToResponseDto(child, creditCard),
      );
    }

    return dto;
  }

  private mapInvoiceToResponseDto(invoice: Invoice, creditCard?: CreditCard): InvoiceResponseDto {
    const card = (invoice as any).creditCard ?? creditCard;
    return {
      id: invoice.id,
      period: invoice.period,
      status: invoice.status,
      totalAmount: Number(invoice.totalAmount),
      paidAt: invoice.paidAt,
      closingDate: invoice.closingDate,
      dueDate: invoice.dueDate,
      creditCardId: invoice.creditCardId,
      creditCardName: card?.name,
      creditCardColor: card?.color,
      createdAt: invoice.createdAt,
      updatedAt: invoice.updatedAt,
    };
  }
}
