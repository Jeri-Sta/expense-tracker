import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreditCard } from './entities/credit-card.entity';
import { Invoice } from '../card-transactions/entities/invoice.entity';
import { CreateCreditCardDto } from './dto/create-credit-card.dto';
import { UpdateCreditCardDto } from './dto/update-credit-card.dto';
import { CreditCardResponseDto } from './dto/credit-card-response.dto';
import { getCurrentPeriod } from '../../common/utils/date.utils';
import { InvoiceStatus } from '../../common/enums';

@Injectable()
export class CreditCardsService {
  constructor(
    @InjectRepository(CreditCard)
    private readonly creditCardRepository: Repository<CreditCard>,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
  ) {}

  async create(
    userId: string,
    workspaceId: string,
    createDto: CreateCreditCardDto,
  ): Promise<CreditCardResponseDto> {
    const creditCard = this.creditCardRepository.create({
      ...createDto,
      userId,
      workspaceId,
    });

    const savedCard = await this.creditCardRepository.save(creditCard);
    return this.mapToResponseDto(savedCard);
  }

  async findAll(workspaceId: string): Promise<CreditCardResponseDto[]> {
    const cards = await this.creditCardRepository.find({
      where: { workspaceId, isActive: true },
      order: { name: 'ASC' },
    });

    return Promise.all(cards.map((card) => this.mapToResponseDtoWithUsage(card)));
  }

  async findOne(id: string, workspaceId: string): Promise<CreditCardResponseDto> {
    const card = await this.creditCardRepository.findOne({
      where: { id, workspaceId },
    });

    if (!card) {
      throw new NotFoundException('Credit card not found');
    }

    return this.mapToResponseDtoWithUsage(card);
  }

  async update(
    id: string,
    workspaceId: string,
    updateDto: UpdateCreditCardDto,
  ): Promise<CreditCardResponseDto> {
    const card = await this.creditCardRepository.findOne({
      where: { id, workspaceId },
    });

    if (!card) {
      throw new NotFoundException('Credit card not found');
    }

    Object.assign(card, updateDto);
    const savedCard = await this.creditCardRepository.save(card);
    return this.mapToResponseDtoWithUsage(savedCard);
  }

  async remove(id: string, workspaceId: string): Promise<void> {
    const card = await this.creditCardRepository.findOne({
      where: { id, workspaceId },
    });

    if (!card) {
      throw new NotFoundException('Credit card not found');
    }

    // Soft delete by setting isActive to false
    await this.creditCardRepository.update(id, { isActive: false });
  }

  private mapToResponseDto(card: CreditCard): CreditCardResponseDto {
    return {
      id: card.id,
      name: card.name,
      color: card.color,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      totalLimit: Number(card.totalLimit),
      isActive: card.isActive,
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
    };
  }

  private async mapToResponseDtoWithUsage(card: CreditCard): Promise<CreditCardResponseDto> {
    const currentPeriod = getCurrentPeriod();
    const result = await this.invoiceRepository
      .createQueryBuilder('invoice')
      .select('SUM(invoice.totalAmount)', 'total')
      .where('invoice.creditCardId = :creditCardId', { creditCardId: card.id })
      .andWhere('invoice.workspaceId = :workspaceId', { workspaceId: card.workspaceId })
      .andWhere('invoice.period >= :period', { period: currentPeriod })
      .andWhere('invoice.status != :paid', { paid: InvoiceStatus.PAID })
      .andWhere('invoice.deletedAt IS NULL')
      .getRawOne();

    const usedLimit = Number(result?.total || 0);
    const availableLimit = Number(card.totalLimit) - usedLimit;

    return {
      ...this.mapToResponseDto(card),
      usedLimit,
      availableLimit,
    };
  }
}
