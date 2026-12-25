import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkflowModule } from './workflow/workflow.module';
import { WorkflowExecution } from './workflow/workflow-execution.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        type: 'mysql',
        host: c.get('DB_HOST', 'localhost'),
        port: +c.get('DB_PORT', '3306'),
        username: c.get('DB_USER', 'root'),
        password: c.get('DB_PASS', '123456'),
        database: c.get('DB_NAME', 'workflow_db'),
        entities: [WorkflowExecution],
        synchronize: false,
      }),
    }),
    WorkflowModule,
  ],
})
export class AppModule {}
