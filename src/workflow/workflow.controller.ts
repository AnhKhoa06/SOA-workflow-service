import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WorkflowService } from './workflow.service';
import {
  AddWorkflowOrderItemDto,
  CreateProductProxyDto,
  CreateWorkflowOrderDto,
  EndToEndPurchaseDto,
  UpdateWorkflowOrderStatusDto,
} from './dto/workflow.dto';

@ApiBearerAuth('JWT-auth')
@Controller('workflow')
export class WorkflowController {
  constructor(private readonly service: WorkflowService) {}

  // ===== BƯỚC 1: CHỌN SẢN PHẨM =====
  @ApiTags('1. Sản phẩm (Product Service :3001)')
  @Get('products')
  @ApiOperation({
    summary: 'Bước 1: Lấy danh sách sản phẩm (GET localhost:3001/products)',
  })
  listProducts(@Headers('authorization') auth: string) {
    return this.service.listProducts(auth);
  }

  @ApiTags('1. Sản phẩm (Product Service :3001)')
  @Get('products/:id')
  @ApiOperation({
    summary: 'Xem chi tiết sản phẩm (GET localhost:3001/products/:id)',
  })
  getProduct(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') auth: string,
  ) {
    return this.service.getProduct(id, auth);
  }

  @ApiTags('1. Sản phẩm (Product Service :3001)')
  @Post('products')
  @ApiOperation({
    summary: 'Thêm sản phẩm mới vào kho (POST localhost:3001/products)',
  })
  createProduct(
    @Body() dto: CreateProductProxyDto,
    @Headers('authorization') auth: string,
  ) {
    return this.service.createProduct(dto, auth);
  }

  @ApiTags('1. Sản phẩm (Product Service :3001)')
  @Put('products/:id')
  @ApiOperation({
    summary: 'Cập nhật thông tin / tồn kho sản phẩm (PUT localhost:3001/products/:id)',
  })
  updateProduct(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateProductProxyDto,
    @Headers('authorization') auth: string,
  ) {
    return this.service.updateProduct(id, dto, auth);
  }

  // ===== BƯỚC 2: TẠO ĐƠN HÀNG & TRỪ KHO =====
  @ApiTags('2. Đơn hàng & Thanh toán (Order :3002 + Product :3001)')
  @Post('orders')
  @ApiOperation({
    summary:
      'Bước 2: Tạo đơn hàng (POST /orders + POST /order_items + PUT /products/:id trừ kho)',
  })
  createOrder(
    @Body() dto: CreateWorkflowOrderDto,
    @Headers('authorization') auth: string,
  ) {
    return this.service.createOrderWorkflow(dto, auth);
  }

  @ApiTags('2. Đơn hàng & Thanh toán (Order :3002 + Product :3001)')
  @Post('orders/:id/items')
  @ApiOperation({
    summary:
      'Bước 2 (bổ sung): Thêm sản phẩm vào đơn pending (POST /order_items + PUT /products/:id trừ kho)',
  })
  addOrderItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddWorkflowOrderItemDto,
    @Headers('authorization') auth: string,
  ) {
    return this.service.addOrderItemWorkflow(id, dto, auth);
  }

  @ApiTags('2. Đơn hàng & Thanh toán (Order :3002 + Product :3001)')
  @Get('orders')
  @ApiOperation({ summary: 'Lấy danh sách đơn hàng (GET localhost:3002/orders)' })
  listOrders(@Headers('authorization') auth: string) {
    return this.service.listOrders(auth);
  }

  @ApiTags('2. Đơn hàng & Thanh toán (Order :3002 + Product :3001)')
  @Get('orders/:id')
  @ApiOperation({
    summary: 'Xem chi tiết đơn hàng (GET localhost:3002/orders/:id)',
  })
  getOrder(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') auth: string,
  ) {
    return this.service.getOrder(id, auth);
  }

  // ===== BƯỚC 3: THANH TOÁN & VẬN CHUYỂN =====
  @ApiTags('2. Đơn hàng & Thanh toán (Order :3002 + Product :3001)')
  @Put('orders/:id/status')
  @ApiOperation({
    summary:
      'Bước 3: Cập nhật trạng thái đơn hàng khi hoàn tất thanh toán & vận chuyển (PUT /orders/:id, hoàn kho nếu cancelled)',
  })
  updateOrderStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkflowOrderStatusDto,
    @Headers('authorization') auth: string,
  ) {
    return this.service.updateOrderStatusWorkflow(id, dto, auth);
  }

  // ===== BƯỚC 4: TẠO BÁO CÁO =====
  @ApiTags('3. Báo cáo & Thống kê (Report Service :3003)')
  @Post('orders/:id/reports')
  @ApiOperation({
    summary:
      'Bước 4: Tạo báo cáo đơn hàng & báo cáo từng sản phẩm (POST /reports/orders + POST /reports/products)',
  })
  createReports(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') auth: string,
  ) {
    return this.service.createReportsWorkflow(id, auth);
  }

  // ===== QUY TRÌNH TRỌN GÓI 1-CLICK =====
  @ApiTags('4. Quy trình Trọn gói (End-to-End Purchase Workflow)')
  @Post('purchase')
  @ApiOperation({
    summary:
      'Chạy trọn vẹn quy trình mua hàng 4 bước: Kiểm tra SP -> Tạo đơn & Order Items -> Trừ tồn kho -> Completed -> Lập báo cáo Đơn & Sản phẩm',
  })
  runFullPurchase(
    @Body() dto: EndToEndPurchaseDto,
    @Headers('authorization') auth: string,
  ) {
    return this.service.runFullPurchaseWorkflow(dto, auth);
  }

  // ===== BƯỚC 5: THỐNG KÊ BÁN HÀNG =====
  @ApiTags('3. Báo cáo & Thống kê (Report Service :3003)')
  @Get('reports/summary')
  @ApiOperation({
    summary: 'Bước 5: Tổng hợp thống kê bán hàng (doanh thu, chi phí, lợi nhuận, top sản phẩm, tồn kho)',
  })
  getSalesSummary(@Headers('authorization') auth: string) {
    return this.service.getSalesSummary(auth);
  }

  @ApiTags('3. Báo cáo & Thống kê (Report Service :3003)')
  @Get('reports/orders')
  @ApiOperation({
    summary: 'Bước 5: Danh sách báo cáo theo đơn hàng (GET localhost:3003/reports/orders)',
  })
  getOrderReports(@Headers('authorization') auth: string) {
    return this.service.getOrderReports(auth);
  }

  @ApiTags('3. Báo cáo & Thống kê (Report Service :3003)')
  @Get('reports/orders/:id')
  @ApiOperation({
    summary: 'Bước 5: Chi tiết báo cáo một đơn hàng (GET localhost:3003/reports/orders/:id)',
  })
  getOrderReport(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') auth: string,
  ) {
    return this.service.getOrderReport(id, auth);
  }

  @ApiTags('3. Báo cáo & Thống kê (Report Service :3003)')
  @Get('reports/products')
  @ApiOperation({
    summary: 'Bước 5: Danh sách báo cáo theo sản phẩm (GET localhost:3003/reports/products)',
  })
  getProductReports(@Headers('authorization') auth: string) {
    return this.service.getProductReports(auth);
  }

  @ApiTags('3. Báo cáo & Thống kê (Report Service :3003)')
  @Get('reports/products/:id')
  @ApiOperation({
    summary: 'Bước 5: Chi tiết báo cáo một sản phẩm (GET localhost:3003/reports/products/:id)',
  })
  getProductReport(
    @Param('id', ParseIntPipe) id: number,
    @Headers('authorization') auth: string,
  ) {
    return this.service.getProductReport(id, auth);
  }

  // ===== NHẬT KÝ THỰC THI QUY TRÌNH =====
  @ApiTags('4. Quy trình Trọn gói (End-to-End Purchase Workflow)')
  @Get('history')
  @ApiOperation({
    summary: 'Xem lịch sử các phiên chạy quy trình đã lưu trong workflow_db',
  })
  getHistory() {
    return this.service.getWorkflowHistory();
  }

  @ApiTags('4. Quy trình Trọn gói (End-to-End Purchase Workflow)')
  @Get('history/:id')
  @ApiOperation({
    summary: 'Xem chi tiết nhật ký các bước API của một phiên chạy quy trình',
  })
  getHistoryById(@Param('id', ParseIntPipe) id: number) {
    return this.service.getWorkflowHistoryById(id);
  }
}
