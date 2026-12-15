import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropSubscriptions1795000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const cardTransactionsTable = await queryRunner.getTable('card_transactions');

    if (
      cardTransactionsTable?.indices.some(
        (index) => index.name === 'UQ_card_transactions_subscription_charge_date',
      )
    ) {
      await queryRunner.dropIndex(
        'card_transactions',
        'UQ_card_transactions_subscription_charge_date',
      );
    }

    if (
      cardTransactionsTable?.foreignKeys.some(
        (foreignKey) => foreignKey.name === 'FK_card_transactions_subscription',
      )
    ) {
      await queryRunner.dropForeignKey('card_transactions', 'FK_card_transactions_subscription');
    }

    if (await queryRunner.hasColumn('card_transactions', 'subscriptionChargeDate')) {
      await queryRunner.dropColumn('card_transactions', 'subscriptionChargeDate');
    }

    if (await queryRunner.hasColumn('card_transactions', 'subscriptionId')) {
      await queryRunner.dropColumn('card_transactions', 'subscriptionId');
    }

    if (await queryRunner.hasTable('subscriptions')) {
      await queryRunner.dropTable('subscriptions');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(255) NOT NULL,
        amount decimal(12,2) NOT NULL,
        "chargeDay" int NOT NULL,
        "startDate" date NOT NULL,
        "nextChargeDate" date NOT NULL,
        "creditCardId" uuid NOT NULL REFERENCES credit_cards(id) ON DELETE RESTRICT,
        "userId" uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        "workspaceId" uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        "deletedAt" timestamp
      )
    `);
    await queryRunner.query(
      `ALTER TABLE subscriptions ADD CONSTRAINT "CHK_subscriptions_charge_day" CHECK ("chargeDay" BETWEEN 1 AND 31)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_subscriptions_workspace_active_next_charge" ON subscriptions ("workspaceId", "isActive", "nextChargeDate")`,
    );
    await queryRunner.query(
      `ALTER TABLE card_transactions ADD COLUMN IF NOT EXISTS "subscriptionId" uuid REFERENCES subscriptions(id) ON DELETE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE card_transactions ADD COLUMN IF NOT EXISTS "subscriptionChargeDate" date`,
    );
  }
}
