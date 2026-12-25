import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { WorkflowService } from './workflow.service';
import { SoaClientService } from './soa-client.service';

describe('WorkflowService', () => {
  let service: WorkflowService;
  let soa: jest.Mocked<SoaClientService>;
  let repo: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    findOneBy: jest.Mock;
  };

  beforeEach(() => {
    repo = {
      create: jest.fn((v) => v),
      save: jest.fn(async (v) => ({ id: 1, ...v })),
      findOne: jest.fn(),
      find: jest.fn(),
      findOneBy: jest.fn(),
    };
    soa = {
      login: jest.fn(),
      register: jest.fn(),
      verifyAuth: jest.fn(),
      getProducts: jest.fn(),
      getProduct: jest.fn(),
      createProduct: jest.fn(),
      updateProduct: jest.fn(),
      getOrders: jest.fn(),
      getOrder: jest.fn(),
      createOrder: jest.fn(),
      addOrderItem: jest.fn(),
      deleteOrderItem: jest.fn(),
      updateOrderStatus: jest.fn(),
      deleteOrder: jest.fn(),
      getOrderReports: jest.fn(),
      getOrderReport: jest.fn(),
      createOrderReport: jest.fn(),
      getProductReports: jest.fn(),
      getProductReport: jest.fn(),
      createProductReport: jest.fn(),
      checkServicesHealth: jest.fn(),
    } as any;

    service = new WorkflowService(repo as any, soa);
  });

  it('tự động mã hóa Base64 mật khẩu khi đăng nhập', async () => {
    soa.login.mockResolvedValue({ access_token: 'jwt-123' });
    const res = await service.login({ userName: 'admin', password: '123456' });
    expect(soa.login).toHaveBeenCalledWith(
      'admin',
      Buffer.from('123456').toString('base64'),
    );
    expect(res.access_token).toBe('jwt-123');
  });

  it('tạo đơn nhiều sản phẩm: gọi POST /orders, POST /order_items và PUT /products/:id trừ kho', async () => {
    const p1 = { id: 1, name: 'Laptop', description: 'Dell', price: 15000000, quantity: 10 };
    const p2 = { id: 2, name: 'Chuột', description: 'Logitech', price: 350000, quantity: 50 };

    soa.getProduct.mockResolvedValueOnce(p1).mockResolvedValueOnce(p2);
    soa.createOrder.mockResolvedValue({
      id: 10,
      customerName: 'An',
      customerEmail: 'an@gmail.com',
      totalAmount: 15000000,
      status: 'pending',
      items: [{ id: 1, orderId: 10, productId: 1, productName: 'Laptop', quantity: 1, unitPrice: 15000000, totalPrice: 15000000 }],
    });
    soa.addOrderItem.mockResolvedValue({
      id: 2,
      orderId: 10,
      productId: 2,
      productName: 'Chuột',
      quantity: 2,
      unitPrice: 350000,
      totalPrice: 700000,
    });
    soa.updateProduct
      .mockResolvedValueOnce({ ...p1, quantity: 9 })
      .mockResolvedValueOnce({ ...p2, quantity: 48 });
    soa.getOrder.mockResolvedValue({
      id: 10,
      customerName: 'An',
      customerEmail: 'an@gmail.com',
      totalAmount: 15700000,
      status: 'pending',
      items: [
        { id: 1, orderId: 10, productId: 1, productName: 'Laptop', quantity: 1, unitPrice: 15000000, totalPrice: 15000000 },
        { id: 2, orderId: 10, productId: 2, productName: 'Chuột', quantity: 2, unitPrice: 350000, totalPrice: 700000 },
      ],
    });

    const result = await service.createOrderWorkflow(
      {
        customerName: 'An',
        customerEmail: 'an@gmail.com',
        items: [
          { productId: 1, quantity: 1 },
          { productId: 2, quantity: 2 },
        ],
      },
      'Bearer token',
    );

    expect(soa.createOrder).toHaveBeenCalledTimes(1);
    expect(soa.addOrderItem).toHaveBeenCalledTimes(1);
    expect(soa.updateProduct).toHaveBeenCalledWith(
      1,
      { name: 'Laptop', description: 'Dell', price: 15000000, quantity: 9 },
      'Bearer token',
      expect.any(Array),
      expect.any(String),
    );
    expect(soa.updateProduct).toHaveBeenCalledWith(
      2,
      { name: 'Chuột', description: 'Logitech', price: 350000, quantity: 48 },
      'Bearer token',
      expect.any(Array),
      expect.any(String),
    );
    expect(result.order.totalAmount).toBe(15700000);
  });

  it('từ chối tạo đơn khi không đủ tồn kho', async () => {
    soa.getProduct.mockResolvedValue({
      id: 1,
      name: 'Laptop',
      description: 'Dell',
      price: 15000000,
      quantity: 1,
    });

    await expect(
      service.createOrderWorkflow(
        {
          customerName: 'An',
          customerEmail: 'an@gmail.com',
          items: [{ productId: 1, quantity: 5 }],
        },
        'Bearer token',
      ),
    ).rejects.toThrow(BadRequestException);
    expect(soa.createOrder).not.toHaveBeenCalled();
  });

  it('hoàn lại tồn kho khi hủy đơn hàng đang pending', async () => {
    const order = {
      id: 5,
      customerName: 'An',
      customerEmail: 'an@gmail.com',
      totalAmount: 700000,
      status: 'pending',
      items: [
        { id: 1, orderId: 5, productId: 2, productName: 'Chuột', quantity: 2, unitPrice: 350000, totalPrice: 700000 },
      ],
    };
    const p2 = { id: 2, name: 'Chuột', description: 'Logitech', price: 350000, quantity: 48 };

    soa.getOrder.mockResolvedValue(order);
    soa.updateOrderStatus.mockResolvedValue({ ...order, status: 'cancelled' });
    soa.getProduct.mockResolvedValue(p2);
    soa.updateProduct.mockResolvedValue({ ...p2, quantity: 50 });
    repo.findOne.mockResolvedValue(null);

    const res = await service.updateOrderStatusWorkflow(
      5,
      { status: 'cancelled' },
      'Bearer token',
    );

    expect(soa.updateProduct).toHaveBeenCalledWith(
      2,
      { name: 'Chuột', description: 'Logitech', price: 350000, quantity: 50 },
      'Bearer token',
      expect.any(Array),
      expect.any(String),
    );
    expect(res.restoredProducts[0].quantity).toBe(50);
  });
});
