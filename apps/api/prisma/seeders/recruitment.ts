import type { PrismaClient } from '@prisma/client';

export async function seedJobStages(prisma: PrismaClient, newId: () => string): Promise<void> {
  const stages = [
    {
      name: 'Applied', order: 1, isDefault: true, sendEmail: true,
      emailSubject: 'We received your application for {{job_title}}',
      emailBody: 'Dear {{applicant_name}},\n\nThank you for applying to {{job_title}} at {{company_name}}. We have received your application and will review it shortly.\n\nBest regards,\n{{company_name}} Team',
    },
    { name: 'Screening', order: 2, isDefault: false, sendEmail: false, emailSubject: null, emailBody: null },
    {
      name: 'Interview', order: 3, isDefault: false, sendEmail: true,
      emailSubject: 'Interview Invitation for {{job_title}}',
      emailBody: "Dear {{applicant_name}},\n\nWe'd like to invite you to an interview for the {{job_title}} position at {{company_name}}. Our team will reach out shortly with the details.\n\nBest regards,\n{{company_name}} Team",
    },
    {
      name: 'Offer', order: 4, isDefault: false, sendEmail: true,
      emailSubject: 'Job Offer — {{job_title}} at {{company_name}}',
      emailBody: 'Dear {{applicant_name}},\n\nWe are pleased to make you an offer for the {{job_title}} position at {{company_name}}. Please expect to receive the formal offer details soon.\n\nBest regards,\n{{company_name}} Team',
    },
    {
      name: 'Rejected', order: 5, isDefault: false, sendEmail: true,
      emailSubject: 'Update on your application for {{job_title}}',
      emailBody: 'Dear {{applicant_name}},\n\nThank you for your time and interest in the {{job_title}} position at {{company_name}}. After careful consideration, we have decided to move forward with other candidates.\n\nWe wish you success in your job search.\n\nBest regards,\n{{company_name}} Team',
    },
    {
      name: 'Hired', order: 6, isDefault: false, sendEmail: true,
      emailSubject: 'Welcome to {{company_name}}!',
      emailBody: 'Dear {{applicant_name}},\n\nCongratulations! We are thrilled to welcome you to {{company_name}} as our new {{job_title}}. We look forward to having you on the team.\n\nBest regards,\n{{company_name}} Team',
    },
  ];

  for (const stage of stages) {
    await prisma.jobStage.upsert({
      where:  { name: stage.name },
      update: {},
      create: {
        id:           newId(),
        name:         stage.name,
        order:        stage.order,
        isDefault:    stage.isDefault,
        sendEmail:    stage.sendEmail,
        emailSubject: stage.emailSubject ?? undefined,
        emailBody:    stage.emailBody ?? undefined,
      },
    });
  }
  console.log(`Job stages seeded — ${stages.length} upserted`);
}

export async function seedJobCategories(prisma: PrismaClient, newId: () => string): Promise<void> {
  const categories = [
    { name: 'Engineering',      description: 'Software, hardware, and infrastructure roles' },
    { name: 'Product',          description: 'Product management and strategy' },
    { name: 'Design',           description: 'UX, UI, and graphic design' },
    { name: 'Marketing',        description: 'Growth, content, and brand' },
    { name: 'Sales',            description: 'Business development and account management' },
    { name: 'Finance',          description: 'Accounting, FP&A, and treasury' },
    { name: 'Human Resources',  description: 'Talent acquisition and people operations' },
    { name: 'Operations',       description: 'Process, logistics, and supply chain' },
    { name: 'Customer Support', description: 'Help desk and client success' },
    { name: 'Legal',            description: 'Legal counsel and compliance' },
  ];

  for (const cat of categories) {
    await prisma.jobCategory.upsert({
      where:  { name: cat.name },
      update: {},
      create: { id: newId(), name: cat.name, description: cat.description },
    });
  }
  console.log(`Job categories seeded — ${categories.length} upserted`);
}

export async function seedJobOpenings(prisma: PrismaClient, newId: () => string): Promise<void> {
  const dept  = await prisma.department.findFirst({ where: { name: 'Engineering' } });
  const pos   = await prisma.position.findFirst({ where: { name: 'Backend Developer' } });
  const cat   = await prisma.jobCategory.findFirst({ where: { name: 'Engineering' } });
  const admin = await prisma.admin.findFirst();

  if (!dept || !pos || !admin) {
    console.log('Skipping job openings — no department/position/admin found');
    return;
  }

  const jobs = [
    {
      title: 'Senior Backend Developer', slug: 'senior-backend-developer',
      workType: 'full_time' as const, workMode: 'hybrid' as const, experienceLevel: 'senior' as const,
      status: 'open' as const,
      shortDescription: 'We are looking for an experienced backend developer to join our core platform team and help scale our services.',
      startDate: new Date('2026-05-01'), endDate: new Date('2026-07-31'),
    },
    {
      title: 'Frontend Developer', slug: 'frontend-developer',
      workType: 'full_time' as const, workMode: 'remote' as const, experienceLevel: 'mid' as const,
      status: 'open' as const,
      shortDescription: 'Join our product team to build beautiful, performant user interfaces using React and Next.js.',
      startDate: new Date('2026-05-01'), endDate: new Date('2026-08-31'),
    },
    {
      title: 'DevOps Engineer', slug: 'devops-engineer',
      workType: 'full_time' as const, workMode: 'onsite' as const, experienceLevel: 'mid' as const,
      status: 'draft' as const,
      shortDescription: 'Help us build and maintain robust CI/CD pipelines and cloud infrastructure.',
      startDate: new Date('2026-06-01'), endDate: new Date('2026-09-30'),
    },
  ];

  for (const job of jobs) {
    await prisma.jobOpening.upsert({
      where:  { slug: job.slug },
      update: {},
      create: {
        id:               newId(),
        title:            job.title,
        slug:             job.slug,
        department:       { connect: { id: dept.id } },
        position:         { connect: { id: pos.id } },
        creator:          { connect: { id: admin.id } },
        ...(cat ? { category: { connect: { id: cat.id } } } : {}),
        workType:         job.workType,
        workMode:         job.workMode,
        experienceLevel:  job.experienceLevel,
        status:           job.status,
        shortDescription: job.shortDescription,
        startDate:        job.startDate,
        endDate:          job.endDate,
      },
    });
  }
  console.log(`Job openings seeded — ${jobs.length} upserted`);
}
