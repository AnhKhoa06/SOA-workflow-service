import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const WORKFLOW_ORDER_STATUSES = ['pending', 'completed', 'cancelled'];

export class AuthCredentialsDto {
  @ApiProperty({ example: 'admin', description: 'Tên đăng nhập hoặc email' })
  @IsString()
  @IsNotEmpty()
  userName: string;

  @ApiProperty({
    example: '123456',
    description:
      'Mật khẩu (nếu isBase64=false hoặc bỏ trống, hệ thống tự mã hóa Base64 trước khi gửi sang Auth Service)',
  })
  @IsString()
  @IsNotEmpty()
  password: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Đặt true nếu mật khẩu đã được mã hóa Base64 sẵn ở client',
  })
  @IsOptional()
  @IsBoolean()
  isBase64?: boolean;
}

export class CreateProductProxyDto {
  @ApiProperty({ example: 'Bàn phím cơ Keychron K2' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ example: 'Switch Brown, LED RGB, kết nối Bluetooth' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 1850000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiProperty({ example: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity: number;
}

export class WorkflowOrderItemDto {
  @ApiProperty({ example: 1, description: 'ID sản phẩm từ Product Service' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  productId: number;

  @ApiProperty({ example: 2, description: 'Số lượng sản phẩm khách đặt mua' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;
}

export class CreateWorkflowOrderDto {
  @ApiProperty({ example: 'Nguyễn Văn An', description: 'Tên khách hàng' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  customerName: string;

  @ApiProperty({
    example: 'nguyenvanan@gmail.com',
    description: 'Email khách hàng',
  })
  @IsEmail()
  @MaxLength(255)
  customerEmail: string;

  @ApiProperty({
    type: [WorkflowOrderItemDto],
    description: 'Danh sách sản phẩm khách chọn mua',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => WorkflowOrderItemDto)
  items: WorkflowOrderItemDto[];
}

export class AddWorkflowOrderItemDto {
  @ApiProperty({ example: 2, description: 'ID sản phẩm cần thêm vào đơn hàng' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  productId: number;

  @ApiProperty({ example: 1, description: 'Số lượng thêm vào đơn hàng' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;
}

export class UpdateWorkflowOrderStatusDto {
  @ApiProperty({
    enum: WORKFLOW_ORDER_STATUSES,
    example: 'completed',
    description: 'Trạng thái mới của đơn hàng (completed / cancelled / pending)',
  })
  @IsIn(WORKFLOW_ORDER_STATUSES)
  status: string;

  @ApiPropertyOptional({
    example: 'VNPay QR',
    description: 'Phương thức thanh toán bên thứ 3 (giả lập)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentMethod?: string;

  @ApiPropertyOptional({
    example: 'Giao Hàng Nhanh (GHN)',
    description: 'Đơn vị vận chuyển bên thứ 3 (giả lập)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  shippingProvider?: string;

  @ApiPropertyOptional({
    example: '170 An Dương Vương, TP. Quy Nhơn',
    description: 'Địa chỉ giao hàng',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  shippingAddress?: string;
}

export class EndToEndPurchaseDto extends CreateWorkflowOrderDto {
  @ApiPropertyOptional({
    example: 'VNPay QR',
    description: 'Phương thức thanh toán bên thứ 3 (giả lập)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentMethod?: string;

  @ApiPropertyOptional({
    example: 'Giao Hàng Nhanh (GHN)',
    description: 'Đơn vị vận chuyển bên thứ 3 (giả lập)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  shippingProvider?: string;

  @ApiPropertyOptional({
    example: '170 An Dương Vương, TP. Quy Nhơn',
    description: 'Địa chỉ giao hàng',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  shippingAddress?: string;
}
