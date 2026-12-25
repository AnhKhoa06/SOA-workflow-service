import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

const decimalToNumber = {
  to: (v: number) => v,
  from: (v: string) => parseFloat(v),
};

export interface WorkflowStepLog {
  step: string;
  service: 'auth-service' | 'product-service' | 'order-service' | 'report-service';
  method: string;
  url: string;
  statusCode: number;
  summary: string;
  durationMs: number;
  timestamp: string;
}

@Entity('workflow_executions')
export class WorkflowExecution {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'order_id', type: 'int', nullable: true })
  orderId: number | null;

  @Column({ name: 'order_report_id', type: 'int', nullable: true })
  orderReportId: number | null;

  @Column({ name: 'customer_name', length: 255 })
  customerName: string;

  @Column({ name: 'customer_email', length: 255 })
  customerEmail: string;

  @Column({
    name: 'total_amount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalToNumber,
  })
  totalAmount: number;

  @Column({ name: 'payment_method', type: 'varchar', length: 100, nullable: true })
  paymentMethod: string | null;

  @Column({
    name: 'shipping_provider',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  shippingProvider: string | null;

  @Column({
    name: 'shipping_address',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  shippingAddress: string | null;

  @Column({ length: 50, default: 'created' })
  status: string;

  @Column({ name: 'steps_log', type: 'json', nullable: true })
  stepsLog: WorkflowStepLog[] | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
