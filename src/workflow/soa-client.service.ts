import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { WorkflowStepLog } from './workflow-execution.entity';

export interface RemoteProduct {
  id: number;
  name: string;
  description: string | null;
  price: number;
  quantity: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RemoteOrderItem {
  id: number;
  orderId: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface RemoteOrder {
  id: number;
  customerName: string;
  customerEmail: string;
  totalAmount: number;
  status: string;
  createdAt?: string;
  updatedAt?: string;
  items: RemoteOrderItem[];
}

export interface RemoteProductReport {
  id: number;
  orderReportId: number;
  productId: number;
  totalSold: number;
  revenue: number;
  cost: number;
  profit: number;
  stockQuantity: number;
}

export interface RemoteOrderReport {
  id: number;
  orderId: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  products?: RemoteProductReport[];
}

export interface ServiceHealthItem {
  key: string;
  name: string;
  url: string;
  online: boolean;
  latencyMs: number;
}

// Giao tiếp HTTP với 4 dịch vụ độc lập đã xây dựng ở Bài 2, 3, 4, 5
@Injectable()
export class SoaClientService {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  get authUrl(): string {
    return this.config.get('AUTH_URL', 'http://localhost:3000');
  }

  get productUrl(): string {
    return this.config.get('PRODUCT_URL', 'http://localhost:3001');
  }

  get orderUrl(): string {
    return this.config.get('ORDER_URL', 'http://localhost:3002');
  }

  get reportUrl(): string {
    return this.config.get('REPORT_URL', 'http://localhost:3003');
  }

  private mapError(e: any, serviceName: string): never {
    const status: number | undefined = e?.response?.status;
    const rawMsg = e?.response?.data?.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join('; ')
      : typeof rawMsg === 'string'
        ? rawMsg
        : undefined;

    if (status === 400) {
      throw new BadRequestException(message ?? `Yêu cầu không hợp lệ tại ${serviceName}`);
    }
    if (status === 401) {
      throw new UnauthorizedException(message ?? 'Token không hợp lệ hoặc đã hết hạn');
    }
    if (status === 404) {
      throw new NotFoundException(message ?? `Không tìm thấy dữ liệu tại ${serviceName}`);
    }
    if (status === 409) {
      throw new ConflictException(message ?? `Dữ liệu bị trùng lặp tại ${serviceName}`);
    }
    if (status && status >= 400 && status < 600) {
      throw new HttpException(message ?? `Lỗi từ ${serviceName}`, status);
    }
    throw new ServiceUnavailableException(
      `Không kết nối được dịch vụ ${serviceName}. Hãy kiểm tra service đã được khởi chạy chưa.`,
    );
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    serviceName: string,
    options?: { authHeader?: string; body?: any },
    trace?: {
      steps?: WorkflowStepLog[];
      step: string;
      service: WorkflowStepLog['service'];
      summaryFn?: (data: T) => string;
    },
  ): Promise<T> {
    const started = Date.now();
    const headers: Record<string, string> = {};
    if (options?.authHeader) {
      headers['Authorization'] = options.authHeader;
    }

    try {
      const res = await firstValueFrom(
        this.http.request<T>({
          method,
          url,
          data: options?.body,
          headers,
          timeout: 10000,
        }),
      );
      if (trace?.steps) {
        trace.steps.push({
          step: trace.step,
          service: trace.service,
          method,
          url,
          statusCode: res.status,
          summary: trace.summaryFn ? trace.summaryFn(res.data) : 'Thành công',
          durationMs: Date.now() - started,
          timestamp: new Date().toISOString(),
        });
      }
      return res.data;
    } catch (e: any) {
      if (trace?.steps) {
        trace.steps.push({
          step: trace.step,
          service: trace.service,
          method,
          url,
          statusCode: e?.response?.status ?? 503,
          summary:
            (Array.isArray(e?.response?.data?.message)
              ? e.response.data.message.join('; ')
              : e?.response?.data?.message) ?? `Lỗi kết nối ${serviceName}`,
          durationMs: Date.now() - started,
          timestamp: new Date().toISOString(),
        });
      }
      this.mapError(e, serviceName);
    }
  }

  // ===== AUTH SERVICE (3000) =====
  login(userName: string, base64Password: string) {
    return this.request<{ access_token: string }>(
      'POST',
      `${this.authUrl}/login`,
      'xác thực (cổng 3000)',
      { body: { userName, password: base64Password } },
    );
  }

  register(userName: string, base64Password: string) {
    return this.request<any>(
      'POST',
      `${this.authUrl}/register`,
      'xác thực (cổng 3000)',
      { body: { userName, password: base64Password } },
    );
  }

  verifyAuth(authHeader: string) {
    return this.request<{ valid: boolean; payload: any }>(
      'POST',
      `${this.authUrl}/auth`,
      'xác thực (cổng 3000)',
      { authHeader, body: {} },
    );
  }

  // ===== PRODUCT SERVICE (3001) =====
  getProducts(authHeader: string, steps?: WorkflowStepLog[]) {
    return this.request<RemoteProduct[]>(
      'GET',
      `${this.productUrl}/products`,
      'sản phẩm (cổng 3001)',
      { authHeader },
      steps
        ? {
            steps,
            step: 'Lấy danh sách sản phẩm',
            service: 'product-service',
            summaryFn: (list) => `Lấy được ${list.length} sản phẩm`,
          }
        : undefined,
    );
  }

  getProduct(id: number, authHeader: string, steps?: WorkflowStepLog[]) {
    return this.request<RemoteProduct>(
      'GET',
      `${this.productUrl}/products/${id}`,
      'sản phẩm (cổng 3001)',
      { authHeader },
      steps
        ? {
            steps,
            step: `Kiểm tra sản phẩm #${id}`,
            service: 'product-service',
            summaryFn: (p) =>
              `${p.name} — giá ${Number(p.price).toLocaleString('vi-VN')}đ, tồn kho ${p.quantity}`,
          }
        : undefined,
    );
  }

  createProduct(
    payload: {
      name: string;
      description?: string;
      price: number;
      quantity: number;
    },
    authHeader: string,
  ) {
    return this.request<RemoteProduct>(
      'POST',
      `${this.productUrl}/products`,
      'sản phẩm (cổng 3001)',
      { authHeader, body: payload },
    );
  }

  updateProduct(
    id: number,
    payload: {
      name: string;
      description?: string;
      price: number;
      quantity: number;
    },
    authHeader: string,
    steps?: WorkflowStepLog[],
    stepLabel?: string,
  ) {
    return this.request<RemoteProduct>(
      'PUT',
      `${this.productUrl}/products/${id}`,
      'sản phẩm (cổng 3001)',
      { authHeader, body: payload },
      steps
        ? {
            steps,
            step: stepLabel ?? `Cập nhật tồn kho sản phẩm #${id}`,
            service: 'product-service',
            summaryFn: (p) => `${p.name} -> tồn kho mới: ${p.quantity}`,
          }
        : undefined,
    );
  }

  // ===== ORDER SERVICE (3002) =====
  getOrders(authHeader: string) {
    return this.request<RemoteOrder[]>(
      'GET',
      `${this.orderUrl}/orders`,
      'đơn hàng (cổng 3002)',
      { authHeader },
    );
  }

  getOrder(id: number, authHeader: string, steps?: WorkflowStepLog[]) {
    return this.request<RemoteOrder>(
      'GET',
      `${this.orderUrl}/orders/${id}`,
      'đơn hàng (cổng 3002)',
      { authHeader },
      steps
        ? {
            steps,
            step: `Lấy chi tiết đơn hàng #${id}`,
            service: 'order-service',
            summaryFn: (o) =>
              `Đơn #${o.id} (${o.status}) — ${o.items.length} mặt hàng, tổng ${Number(o.totalAmount).toLocaleString('vi-VN')}đ`,
          }
        : undefined,
    );
  }

  createOrder(
    payload: {
      customerName: string;
      customerEmail: string;
      items: { productId: number; quantity: number }[];
    },
    authHeader: string,
    steps?: WorkflowStepLog[],
  ) {
    return this.request<RemoteOrder>(
      'POST',
      `${this.orderUrl}/orders`,
      'đơn hàng (cổng 3002)',
      { authHeader, body: payload },
      steps
        ? {
            steps,
            step: 'Tạo đơn hàng mới',
            service: 'order-service',
            summaryFn: (o) =>
              `Đã tạo đơn hàng #${o.id} cho ${o.customerName} (trạng thái: ${o.status})`,
          }
        : undefined,
    );
  }

  addOrderItem(
    payload: { orderId: number; productId: number; quantity: number },
    authHeader: string,
    steps?: WorkflowStepLog[],
  ) {
    return this.request<RemoteOrderItem>(
      'POST',
      `${this.orderUrl}/order_items`,
      'đơn hàng (cổng 3002)',
      { authHeader, body: payload },
      steps
        ? {
            steps,
            step: `Thêm sản phẩm #${payload.productId} vào đơn #${payload.orderId}`,
            service: 'order-service',
            summaryFn: (item) =>
              `Đã thêm ${item.quantity} x ${item.productName} (${Number(item.totalPrice).toLocaleString('vi-VN')}đ)`,
          }
        : undefined,
    );
  }

  deleteOrderItem(id: number, authHeader: string) {
    return this.request<any>(
      'DELETE',
      `${this.orderUrl}/order_items/${id}`,
      'đơn hàng (cổng 3002)',
      { authHeader },
    );
  }

  updateOrderStatus(
    id: number,
    status: string,
    authHeader: string,
    steps?: WorkflowStepLog[],
  ) {
    return this.request<RemoteOrder>(
      'PUT',
      `${this.orderUrl}/orders/${id}`,
      'đơn hàng (cổng 3002)',
      { authHeader, body: { status } },
      steps
        ? {
            steps,
            step: `Cập nhật trạng thái đơn #${id} -> ${status}`,
            service: 'order-service',
            summaryFn: (o) =>
              `Đơn #${o.id} chuyển sang trạng thái "${o.status}"`,
          }
        : undefined,
    );
  }

  deleteOrder(id: number, authHeader: string) {
    return this.request<any>(
      'DELETE',
      `${this.orderUrl}/orders/${id}`,
      'đơn hàng (cổng 3002)',
      { authHeader },
    );
  }

  // ===== REPORT SERVICE (3003) =====
  getOrderReports(authHeader: string) {
    return this.request<RemoteOrderReport[]>(
      'GET',
      `${this.reportUrl}/reports/orders`,
      'báo cáo (cổng 3003)',
      { authHeader },
    );
  }

  getOrderReport(id: number, authHeader: string) {
    return this.request<RemoteOrderReport>(
      'GET',
      `${this.reportUrl}/reports/orders/${id}`,
      'báo cáo (cổng 3003)',
      { authHeader },
    );
  }

  createOrderReport(
    orderId: number,
    authHeader: string,
    steps?: WorkflowStepLog[],
  ) {
    return this.request<RemoteOrderReport>(
      'POST',
      `${this.reportUrl}/reports/orders`,
      'báo cáo (cổng 3003)',
      { authHeader, body: { orderId } },
      steps
        ? {
            steps,
            step: `Tạo báo cáo đơn hàng #${orderId}`,
            service: 'report-service',
            summaryFn: (r) =>
              `Báo cáo đơn #${r.id}: Doanh thu ${Number(r.totalRevenue).toLocaleString('vi-VN')}đ, Lợi nhuận ${Number(r.totalProfit).toLocaleString('vi-VN')}đ`,
          }
        : undefined,
    );
  }

  getProductReports(authHeader: string) {
    return this.request<RemoteProductReport[]>(
      'GET',
      `${this.reportUrl}/reports/products`,
      'báo cáo (cổng 3003)',
      { authHeader },
    );
  }

  getProductReport(id: number, authHeader: string) {
    return this.request<RemoteProductReport>(
      'GET',
      `${this.reportUrl}/reports/products/${id}`,
      'báo cáo (cổng 3003)',
      { authHeader },
    );
  }

  createProductReport(
    orderReportId: number,
    productId: number,
    authHeader: string,
    steps?: WorkflowStepLog[],
  ) {
    return this.request<RemoteProductReport>(
      'POST',
      `${this.reportUrl}/reports/products`,
      'báo cáo (cổng 3003)',
      { authHeader, body: { orderReportId, productId } },
      steps
        ? {
            steps,
            step: `Tạo báo cáo sản phẩm #${productId}`,
            service: 'report-service',
            summaryFn: (r) =>
              `Báo cáo SP #${r.id}: Đã bán ${r.totalSold}, tồn kho còn ${r.stockQuantity}, lợi nhuận ${Number(r.profit).toLocaleString('vi-VN')}đ`,
          }
        : undefined,
    );
  }

  // Kiểm tra trạng thái hoạt động của từng dịch vụ (chỉ cần nhận HTTP response kể cả 401/404 là dịch vụ đang chạy)
  async checkServicesHealth(): Promise<ServiceHealthItem[]> {
    const targets = [
      { key: 'auth', name: 'Auth Service (Bài 2)', url: this.authUrl, probe: `${this.authUrl}/auth` },
      { key: 'product', name: 'Product Service (Bài 3)', url: this.productUrl, probe: `${this.productUrl}/products` },
      { key: 'order', name: 'Order Service (Bài 4)', url: this.orderUrl, probe: `${this.orderUrl}/orders` },
      { key: 'report', name: 'Report Service (Bài 5)', url: this.reportUrl, probe: `${this.reportUrl}/reports/orders` },
    ];

    return Promise.all(
      targets.map(async (t) => {
        const started = Date.now();
        try {
          await firstValueFrom(
            this.http.get(t.probe, {
              timeout: 2500,
              validateStatus: () => true,
            }),
          );
          return {
            key: t.key,
            name: t.name,
            url: t.url,
            online: true,
            latencyMs: Date.now() - started,
          };
        } catch {
          return {
            key: t.key,
            name: t.name,
            url: t.url,
            online: false,
            latencyMs: Date.now() - started,
          };
        }
      }),
    );
  }
}
