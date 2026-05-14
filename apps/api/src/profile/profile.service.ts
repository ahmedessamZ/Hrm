import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { ChangePasswordDto, UpdateProfileDto } from '@hrm/dto';
import { serializeEmployee } from '../employee/serializers/employee.serializer';
import type { FileResource } from '@hrm/types';

const EMPLOYEE_FULL_INCLUDE = {
  department: true,
  position: true,
  manager: true,
  avatar: true,
} as const;

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async findMe(userId: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: userId, deletedAt: null },
      include: EMPLOYEE_FULL_INCLUDE,
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    return {
      message: 'Profile retrieved successfully',
      data: serializeEmployee(employee, this.storageService),
    };
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    const updated = await this.prisma.employee.update({
      where: { id: userId },
      data: {
        personalEmail: dto.personal_email !== undefined ? dto.personal_email : undefined,
        phone: dto.phone !== undefined ? dto.phone : undefined,
        address: dto.address !== undefined ? dto.address : undefined,
        emergencyContactName: dto.emergency_contact_name !== undefined ? dto.emergency_contact_name : undefined,
        emergencyContactPhone: dto.emergency_contact_phone !== undefined ? dto.emergency_contact_phone : undefined,
      },
      include: EMPLOYEE_FULL_INCLUDE,
    });

    return {
      message: 'Profile updated successfully',
      data: serializeEmployee(updated, this.storageService),
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, password: true },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    const isMatch = await bcrypt.compare(dto.current_password, employee.password);
    if (!isMatch) throw new BadRequestException({ messageKey: 'profile.current_password_wrong' });

    const hashed = await bcrypt.hash(dto.new_password, 12);
    await this.prisma.employee.update({
      where: { id: userId },
      data: { password: hashed },
    });

    await this.prisma.refreshToken.updateMany({
      where: { userId, userType: 'employee', revoked: false },
      data: { revoked: true },
    });

    return { messageKey: 'profile.password_changed' };
  }

  async replaceAvatar(
    userId: string,
    file: Express.Multer.File,
  ): Promise<{ messageKey: string; data: FileResource }> {
    const employee = await this.prisma.employee.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, avatarId: true },
    });
    if (!employee) throw new NotFoundException({ messageKey: 'employee.not_found' });

    // Upload new avatar
    const newFile = await this.storageService.upload(
      file.buffer,
      file.mimetype,
      'avatars',
      file.originalname,
    );

    // Delete old avatar if exists
    if (employee.avatarId) {
      await this.storageService.delete(employee.avatarId);
    }

    // Update employee's avatar reference
    await this.prisma.employee.update({
      where: { id: userId },
      data: { avatarId: newFile.id },
    });

    return {
      messageKey: 'profile.avatar_uploaded',
      data: this.storageService.toFileResource(newFile),
    };
  }
}
