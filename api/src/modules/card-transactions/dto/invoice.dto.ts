import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsUUID, Matches, Max, Min } from 'class-validator';
import { InvoiceStatus } from '../../../common/enums';

export class InvoiceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ description: 'Invoice period in YYYY-MM format' })
  period: string;

  @ApiProperty({ enum: InvoiceStatus })
  status: InvoiceStatus;

  @ApiProperty()
  totalAmount: number;

  @ApiProperty({ required: false })
  paidAt?: Date;

  @ApiProperty({ required: false })
  closingDate?: Date;

  @ApiProperty({ required: false })
  dueDate?: Date;

  @ApiProperty()
  creditCardId: string;

  @ApiProperty({ required: false })
  creditCardName?: string;

  @ApiProperty({ required: false })
  creditCardColor?: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class UpdateInvoiceStatusDto {
  @ApiProperty({ enum: InvoiceStatus })
  @IsEnum(InvoiceStatus)
  status: InvoiceStatus;
}

export class UpdateInvoiceTotalDto {
  @ApiProperty({ description: 'Invoice total amount', example: 1250.5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  totalAmount: number;
}

export class BatchAddToInvoicesDto {
  @ApiProperty({ description: 'Credit card ID' })
  @IsUUID()
  @IsNotEmpty()
  creditCardId: string;

  @ApiProperty({
    description: 'Starting invoice due period (YYYY-MM)',
    example: '2026-12',
  })
  @IsNotEmpty()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  startDuePeriod: string;

  @ApiProperty({ description: 'Total purchase amount', example: 1000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  totalAmount: number;

  @ApiProperty({ description: 'Number of installments (1 = single payment)', example: 10 })
  @IsInt()
  @Min(1)
  @Max(120)
  installments: number;
}

export class BatchAddToInvoicesResponseDto {
  @ApiProperty({ type: [InvoiceResponseDto] })
  invoices: InvoiceResponseDto[];

  @ApiProperty({ type: [Number] })
  installmentAmounts: number[];

  @ApiProperty()
  installments: number;
}
