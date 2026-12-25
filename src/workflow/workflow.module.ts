import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { WorkflowExecution } from './workflow-execution.entity';
import { SoaClientService } from './soa-client.service';
import { WorkflowService } from './workflow.service';
import { AuthProxyController } from './auth-proxy.controller';
import { WorkflowController } from './workflow.controller';
import { AuthMiddleware } from '../auth/auth.middleware';

@Module({
  imports: [TypeOrmModule.forFeature([WorkflowExecution]), HttpModule],
  controllers: [AuthProxyController, WorkflowController],
  providers: [SoaClientService, WorkflowService],
})
export class WorkflowModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Mọi API /workflow/... đều phải xác thực JWT qua dịch vụ bài 2 (cổng 3000)
    consumer.apply(AuthMiddleware).forRoutes(WorkflowController);
  }
}
