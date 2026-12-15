import { Controller, Get, Post, Body, Patch, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { CardTransactionsService } from './card-transactions.service';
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
import { User } from '../users/entities/user.entity';

@ApiTags('Card Transactions')
@Controller('card-transactions')
export class CardTransactionsController {
  constructor(private readonly cardTransactionsService: CardTransactionsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all card transactions with pagination and sorting' })
  @ApiResponse({
    status: 200,
    description: 'Card transactions retrieved successfully',
  })
  findAll(
    @GetUser() user: User,
    @Query() filterDto: CardTransactionFilterDto,
  ): Promise<PaginatedCardTransactionsResponse> {
    return this.cardTransactionsService.findAllPaginated(user.workspaceId, filterDto);
  }

  @Get('by-due-month/:year/:month')
  @ApiOperation({ summary: 'Get card transactions by invoice due month' })
  @ApiResponse({
    status: 200,
    description: 'Card transactions retrieved successfully by due month',
    type: [CardTransactionResponseDto],
  })
  @ApiQuery({ name: 'creditCardId', required: false, description: 'Filter by credit card ID' })
  findByDueMonth(
    @GetUser() user: User,
    @Param('year') year: string,
    @Param('month') month: string,
    @Query('creditCardId') creditCardId?: string,
  ): Promise<CardTransactionResponseDto[]> {
    return this.cardTransactionsService.findByDueMonth(
      user.workspaceId,
      Number.parseInt(year, 10),
      Number.parseInt(month, 10),
      creditCardId,
    );
  }

  @Get('installments/pending')
  @ApiOperation({ summary: 'Get pending installment transactions' })
  @ApiResponse({
    status: 200,
    description: 'Pending installments retrieved successfully',
    type: [CardTransactionResponseDto],
  })
  @ApiQuery({ name: 'period', required: false, description: 'Starting period (YYYY-MM)' })
  getPendingInstallments(
    @GetUser() user: User,
    @Query('period') period?: string,
  ): Promise<CardTransactionResponseDto[]> {
    return this.cardTransactionsService.getPendingInstallments(user.workspaceId, period);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get card transaction by ID' })
  @ApiResponse({
    status: 200,
    description: 'Card transaction retrieved successfully',
    type: CardTransactionResponseDto,
  })
  findOne(
    @GetUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CardTransactionResponseDto> {
    return this.cardTransactionsService.findOne(id, user.workspaceId);
  }

  // Invoice endpoints
  @Get('invoices/all')
  @ApiOperation({ summary: 'Get all invoices' })
  @ApiResponse({
    status: 200,
    description: 'Invoices retrieved successfully',
    type: [InvoiceResponseDto],
  })
  @ApiQuery({ name: 'creditCardId', required: false, description: 'Filter by credit card ID' })
  getInvoices(
    @GetUser() user: User,
    @Query('creditCardId') creditCardId?: string,
  ): Promise<InvoiceResponseDto[]> {
    return this.cardTransactionsService.getInvoices(user.workspaceId, creditCardId);
  }

  @Get('invoices/by-due-month/:year/:month')
  @ApiOperation({ summary: 'Get invoices by invoice due month' })
  @ApiResponse({
    status: 200,
    description: 'Invoices retrieved successfully by due month',
    type: [InvoiceResponseDto],
  })
  @ApiQuery({ name: 'creditCardId', required: false, description: 'Filter by credit card ID' })
  getInvoicesByDueMonth(
    @GetUser() user: User,
    @Param('year') year: string,
    @Param('month') month: string,
    @Query('creditCardId') creditCardId?: string,
  ): Promise<InvoiceResponseDto[]> {
    return this.cardTransactionsService.getInvoicesByDueMonth(
      user.workspaceId,
      Number.parseInt(year, 10),
      Number.parseInt(month, 10),
      creditCardId,
    );
  }

  @Get('invoices/:creditCardId/:period')
  @ApiOperation({ summary: 'Get invoice by credit card and period' })
  @ApiResponse({
    status: 200,
    description: 'Invoice retrieved successfully',
    type: InvoiceResponseDto,
  })
  getInvoice(
    @GetUser() user: User,
    @Param('creditCardId', ParseUUIDPipe) creditCardId: string,
    @Param('period') period: string,
  ): Promise<InvoiceResponseDto> {
    return this.cardTransactionsService.getInvoice(creditCardId, period, user.workspaceId);
  }

  @Patch('invoices/:creditCardId/:period/status')
  @ApiOperation({ summary: 'Update invoice status' })
  @ApiResponse({
    status: 200,
    description: 'Invoice status updated successfully',
    type: InvoiceResponseDto,
  })
  updateInvoiceStatus(
    @GetUser() user: User,
    @Param('creditCardId', ParseUUIDPipe) creditCardId: string,
    @Param('period') period: string,
    @Body() updateDto: UpdateInvoiceStatusDto,
  ): Promise<InvoiceResponseDto> {
    return this.cardTransactionsService.updateInvoiceStatus(
      creditCardId,
      period,
      user.workspaceId,
      updateDto,
    );
  }

  @Patch('invoices/:creditCardId/:period/total')
  @ApiOperation({ summary: 'Update invoice total amount' })
  @ApiResponse({
    status: 200,
    description: 'Invoice total updated successfully',
    type: InvoiceResponseDto,
  })
  updateInvoiceTotal(
    @GetUser() user: User,
    @Param('creditCardId', ParseUUIDPipe) creditCardId: string,
    @Param('period') period: string,
    @Body() updateDto: UpdateInvoiceTotalDto,
  ): Promise<InvoiceResponseDto> {
    return this.cardTransactionsService.updateInvoiceTotal(
      creditCardId,
      period,
      user.workspaceId,
      updateDto,
    );
  }

  @Post('invoices/batch')
  @ApiOperation({ summary: 'Add a purchase to one or more invoices' })
  @ApiResponse({
    status: 201,
    description: 'Invoices updated successfully',
    type: BatchAddToInvoicesResponseDto,
  })
  batchAddToInvoices(
    @GetUser() user: User,
    @Body() dto: BatchAddToInvoicesDto,
  ): Promise<BatchAddToInvoicesResponseDto> {
    return this.cardTransactionsService.batchAddToInvoices(user.id, user.workspaceId, dto);
  }
}
