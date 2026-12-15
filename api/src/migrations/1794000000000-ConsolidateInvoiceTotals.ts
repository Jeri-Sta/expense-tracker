import { MigrationInterface, QueryRunner } from 'typeorm';

export class ConsolidateInvoiceTotals1794000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Consolidate existing card transaction totals into their invoices.
    await queryRunner.query(`
      UPDATE invoices i
      SET "totalAmount" = src.total,
          "updatedAt" = NOW()
      FROM (
        SELECT ct."creditCardId", ct."invoicePeriod" AS period, SUM(ct.amount) AS total
        FROM card_transactions ct
        WHERE ct."deletedAt" IS NULL
        GROUP BY ct."creditCardId", ct."invoicePeriod"
      ) src
      WHERE i."creditCardId" = src."creditCardId"
        AND i.period = src.period
        AND i."deletedAt" IS NULL
    `);

    // Create invoices for periods that only exist as card transactions.
    await queryRunner.query(`
      WITH grouped AS (
        SELECT ct."creditCardId", ct."invoicePeriod" AS period, SUM(ct.amount) AS total
        FROM card_transactions ct
        WHERE ct."deletedAt" IS NULL
        GROUP BY ct."creditCardId", ct."invoicePeriod"
      ),
      missing AS (
        SELECT g."creditCardId",
               g.period,
               g.total,
               cc."closingDay",
               cc."dueDay",
               cc."userId",
               cc."workspaceId",
               substring(g.period from 1 for 4)::int AS y,
               substring(g.period from 6 for 2)::int AS mo
        FROM grouped g
        JOIN credit_cards cc ON cc.id = g."creditCardId"
        LEFT JOIN invoices i
          ON i."creditCardId" = g."creditCardId"
         AND i.period = g.period
        WHERE i.id IS NULL
      ),
      dated AS (
        SELECT m.*,
               make_date(m.y, m.mo, 1) AS close_base,
               (make_date(m.y, m.mo, 1) +
                 CASE WHEN m."dueDay" <= m."closingDay" THEN interval '1 month' ELSE interval '0 month' END
               ) AS due_base
        FROM missing m
      )
      INSERT INTO invoices (
        id, period, status, "totalAmount", "closingDate", "dueDate",
        "creditCardId", "userId", "workspaceId", "createdAt", "updatedAt"
      )
      SELECT gen_random_uuid(),
             period,
             'open',
             total,
             (close_base + (LEAST("closingDay", EXTRACT(DAY FROM (close_base + interval '1 month - 1 day'))::int) - 1) * interval '1 day')::date,
             (due_base + (LEAST("dueDay", EXTRACT(DAY FROM (due_base + interval '1 month - 1 day'))::int) - 1) * interval '1 day')::date,
             "creditCardId",
             "userId",
             "workspaceId",
             NOW(),
             NOW()
      FROM dated
    `);
  }

  public async down(): Promise<void> {
    // Data consolidation is intentionally not reverted: invoices are now the source of truth.
  }
}
