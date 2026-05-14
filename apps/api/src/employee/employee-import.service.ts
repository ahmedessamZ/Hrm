import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { EmployeeIdService } from './employee-id.service';
import { MailService } from '../mail/mail.service';
import { ImportEmployeeRowSchema } from '@hrm/dto';

interface ImportError {
  row: number;
  field: string;
  message: string;
}

export interface ImportResult {
  imported: number;
  failed: number;
  errors: ImportError[];
}

@Injectable()
export class EmployeeImportService {
  private readonly logger = new Logger(EmployeeImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly employeeIdService: EmployeeIdService,
    private readonly mailService: MailService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async importFromFile(file: Express.Multer.File): Promise<{ message: string; data: ImportResult }> {
    const rows = await this.parseFile(file);
    const errors: ImportError[] = [];
    const validRows: Array<{
      rowNum: number;
      data: Record<string, unknown>;
      departmentId: string;
      positionId: string;
    }> = [];

    // Pre-fetch departments and positions for name lookups
    const departments = await this.prisma.department.findMany({ where: { isActive: true } });
    const deptMap = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));

    const positions = await this.prisma.position.findMany({
      where: { isActive: true },
      include: { department: true },
    });

    // Validate each row
    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2; // 1-indexed + header row
      const raw = rows[i];

      // Smart national_id parsing — treat as string
      if (raw.national_id && typeof raw.national_id === 'number') {
        raw.national_id = String(raw.national_id);
      }

      // Smart date parsing
      if (raw.company_date_of_joining) {
        raw.company_date_of_joining = this.parseDate(String(raw.company_date_of_joining));
      }
      if (raw.date_of_birth) {
        raw.date_of_birth = this.parseDate(String(raw.date_of_birth));
      }

      const result = ImportEmployeeRowSchema.safeParse(raw);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            row: rowNum,
            field: issue.path.join('.') || 'unknown',
            message: issue.message,
          });
        }
        continue;
      }

      const parsed = result.data;

      // Resolve department
      const deptId = deptMap.get(parsed.department_name.toLowerCase());
      if (!deptId) {
        errors.push({ row: rowNum, field: 'department_name', message: 'Department not found' });
        continue;
      }

      // Resolve position within department
      const pos = positions.find(
        (p) => p.name.toLowerCase() === parsed.position_name.toLowerCase() && p.departmentId === deptId,
      );
      if (!pos) {
        errors.push({ row: rowNum, field: 'position_name', message: 'Position not found in department' });
        continue;
      }

      // Check email uniqueness
      const existingEmail = await this.prisma.employee.findUnique({
        where: { email: parsed.email },
        select: { id: true },
      });
      if (existingEmail) {
        errors.push({ row: rowNum, field: 'email', message: 'Email already exists' });
        continue;
      }

      validRows.push({ rowNum, data: parsed as unknown as Record<string, unknown>, departmentId: deptId, positionId: pos.id });
    }

    // Batch insert valid rows in chunks of 500
    let imported = 0;
    const chunkSize = 500;
    for (let i = 0; i < validRows.length; i += chunkSize) {
      const chunk = validRows.slice(i, i + chunkSize);
      try {
        await this.prisma.$transaction(async (tx) => {
          for (const row of chunk) {
            const data = row.data as Record<string, string | null | undefined>;
            const tempPassword = this.generatePassword();
            const hashedPassword = await bcrypt.hash(tempPassword, 12);
            const employeeId = await this.employeeIdService.generate();

            await tx.employee.create({
              data: {
                id: this.idGen.generate(),
                employeeId,
                name: data.name!,
                email: data.email!,
                password: hashedPassword,
                personalEmail: data.personal_email || undefined,
                phone: data.phone!,
                businessPhone: data.business_phone || undefined,
                dateOfBirth: data.date_of_birth ? new Date(data.date_of_birth) : undefined,
                gender: data.gender! as 'male' | 'female',
                maritalStatus: (data.marital_status as 'single' | 'married' | 'divorced' | 'widowed') || undefined,
                nationalId: data.national_id || undefined,
                address: data.address || undefined,
                emergencyContactName: data.emergency_contact_name || undefined,
                emergencyContactRelation: data.emergency_contact_relation || undefined,
                emergencyContactPhone: data.emergency_contact_phone || undefined,
                departmentId: row.departmentId,
                positionId: row.positionId,
                level: data.level! as 'entry',
                contractType: data.contract_type! as 'permanent',
                companyDateOfJoining: new Date(data.company_date_of_joining!),
                socialInsuranceStatus: (data.social_insurance_status as 'enrolled') || undefined,
                socialInsuranceNumber: data.social_insurance_number || undefined,
              },
            });

            await this.mailService.sendWelcomeEmail(data.email!, tempPassword);
            imported++;
          }
        });
      } catch (err) {
        this.logger.error(`Import batch failed: ${err}`);
        for (const row of chunk) {
          errors.push({ row: row.rowNum, field: 'batch', message: 'Batch insert failed' });
        }
      }
    }

    return {
      message: 'Import completed',
      data: { imported, failed: errors.length, errors },
    };
  }

  private async parseFile(file: Express.Multer.File): Promise<Record<string, unknown>[]> {
    const mime = file.mimetype;

    if (mime === 'text/csv' || file.originalname.endsWith('.csv')) {
      return this.parseCsv(file.buffer);
    }

    if (
      mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.originalname.endsWith('.xlsx')
    ) {
      return this.parseXlsx(file.buffer);
    }

    throw new BadRequestException('Unsupported file format. Use .xlsx or .csv');
  }

  private async parseCsv(buffer: Buffer): Promise<Record<string, unknown>[]> {
    const Papa = await import('papaparse');
    const csvString = buffer.toString('utf-8');
    const result = Papa.default.parse(csvString, {
      header: true,
      dynamicTyping: false,
      skipEmptyLines: true,
    });
    return result.data as Record<string, unknown>[];
  }

  private async parseXlsx(buffer: Buffer): Promise<Record<string, unknown>[]> {
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.default.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new BadRequestException('Excel file has no worksheets');

    const headers: string[] = [];
    const rows: Record<string, unknown>[] = [];

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell, colNumber) => {
          headers[colNumber - 1] = String(cell.text || cell.value).trim().toLowerCase();
        });
        return;
      }

      const obj: Record<string, unknown> = {};
      row.eachCell((cell, colNumber) => {
        const key = headers[colNumber - 1];
        if (key) {
          // Use cell.text to avoid scientific notation for national IDs
          obj[key] = cell.text || String(cell.value ?? '');
        }
      });
      rows.push(obj);
    });

    return rows;
  }

  private parseDate(value: string): string {
    if (!value) return value;

    // Already ISO format
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

    // DD/MM/YYYY
    const ddmmyyyy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (ddmmyyyy) {
      return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
    }

    // MM/DD/YYYY
    const mmddyyyy = value.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (mmddyyyy) {
      return `${mmddyyyy[3]}-${mmddyyyy[1].padStart(2, '0')}-${mmddyyyy[2].padStart(2, '0')}`;
    }

    // Excel serial number
    const serial = parseFloat(value);
    if (!isNaN(serial) && serial > 1 && serial < 100000) {
      const date = new Date(Date.UTC(1899, 11, 30 + Math.floor(serial)));
      return date.toISOString().split('T')[0];
    }

    // Try native parse for text months ("January 15 1990")
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }

    return value;
  }

  private generatePassword(): string {
    const base = crypto.randomBytes(9).toString('base64url');
    // Ensure at least one uppercase and one symbol
    return base.charAt(0).toUpperCase() + base.slice(1) + '!A';
  }
}
