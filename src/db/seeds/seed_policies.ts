/**
 * Seed script — generates office policy PDFs, uploads them to Supabase Storage
 * (policy-documents bucket), then inserts rows into the policies table.
 *
 * Run:  npx ts-node --transpile-only src/db/seeds/seed_policies.ts
 */

import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

const BUCKET = 'policy-documents';

// ── Policy definitions ──────────────────────────────────────────────────────

interface PolicyDef {
  title: string;
  category: string;
  department: string;
  version: string;
  effective_date: string;
  requires_acknowledgement: boolean;
  content_summary: string;
  sections: { heading: string; body: string }[];
}

const POLICIES: PolicyDef[] = [
  {
    title: 'Code of Conduct Policy',
    category: 'HR',
    department: 'All Departments',
    version: '2.1',
    effective_date: '2025-01-01',
    requires_acknowledgement: true,
    content_summary: 'Defines the professional standards and ethical behaviour expected of all NickelFox employees.',
    sections: [
      {
        heading: '1. Purpose',
        body: 'This policy establishes the standards of professional behaviour expected of all employees, contractors, and third parties acting on behalf of NickelFox Technologies. Our goal is to maintain a workplace built on integrity, respect, and accountability.',
      },
      {
        heading: '2. Scope',
        body: 'This policy applies to all full-time employees, part-time employees, interns, contractors, and vendors who interact with NickelFox systems, clients, or staff.',
      },
      {
        heading: '3. Professional Conduct',
        body: 'Employees are expected to act professionally at all times. This includes: treating colleagues with respect, maintaining confidentiality of sensitive information, avoiding conflicts of interest, refraining from harassment or discrimination, and representing NickelFox positively in all external communications.',
      },
      {
        heading: '4. Reporting Violations',
        body: 'Any employee who witnesses or experiences a violation of this policy should report it to their line manager or directly to HR. Reports can be made anonymously via the internal ethics portal. Retaliation against anyone who reports a violation in good faith is strictly prohibited.',
      },
      {
        heading: '5. Consequences',
        body: 'Violations of this policy may result in disciplinary action up to and including termination of employment. Serious violations may be referred to relevant legal authorities.',
      },
    ],
  },
  {
    title: 'Remote Work Policy',
    category: 'Operations',
    department: 'All Departments',
    version: '1.3',
    effective_date: '2025-03-01',
    requires_acknowledgement: true,
    content_summary: 'Guidelines for employees working remotely, covering availability, security, and equipment standards.',
    sections: [
      {
        heading: '1. Overview',
        body: 'NickelFox Technologies supports flexible working arrangements. This policy outlines the responsibilities and expectations for employees working outside a company office.',
      },
      {
        heading: '2. Eligibility',
        body: 'Remote work arrangements are available to employees whose roles can be performed effectively outside the office and whose performance meets or exceeds expectations. Approval is required from the employee\'s line manager and HR.',
      },
      {
        heading: '3. Availability Requirements',
        body: 'Remote employees must be available during their agreed core hours (10:00 AM – 4:00 PM local time). They must respond to communications within 2 hours during working hours and attend all scheduled video meetings with camera enabled.',
      },
      {
        heading: '4. Security Requirements',
        body: 'Employees must use company-approved VPN when accessing internal systems. Work must only be carried out on company-issued or IT-approved devices. Public Wi-Fi networks must not be used without VPN protection. Screens must be locked when stepping away from the workstation.',
      },
      {
        heading: '5. Equipment and Expenses',
        body: 'NickelFox will provide a standard remote work kit including laptop and peripherals. Employees may claim a monthly home office allowance of up to INR 2,000 for internet and utilities, subject to submission of receipts.',
      },
    ],
  },
  {
    title: 'Data Privacy & Protection Policy',
    category: 'Compliance',
    department: 'IT',
    version: '3.0',
    effective_date: '2025-01-15',
    requires_acknowledgement: true,
    content_summary: 'Governs how NickelFox collects, stores, processes, and protects personal and sensitive data.',
    sections: [
      {
        heading: '1. Purpose',
        body: 'NickelFox Technologies is committed to protecting the privacy of employees, clients, and partners. This policy explains how personal data is collected, used, stored, and protected in compliance with applicable data protection laws.',
      },
      {
        heading: '2. Data Classification',
        body: 'Data is classified into four tiers: Public (freely shareable), Internal (for employees only), Confidential (restricted, need-to-know), and Restricted (highest sensitivity, e.g. PII, financial data). Employees must handle data according to its classification.',
      },
      {
        heading: '3. Data Collection',
        body: 'Personal data is collected only for legitimate business purposes with the data subject\'s knowledge. We collect only the minimum data required (data minimisation principle). Data subjects have the right to access, correct, and request deletion of their data.',
      },
      {
        heading: '4. Data Storage & Retention',
        body: 'All personal data must be stored in approved systems with appropriate access controls. Data must not be stored on personal devices or unapproved cloud services. Retention periods are defined by the Data Retention Schedule; data must be securely deleted at end-of-life.',
      },
      {
        heading: '5. Breach Response',
        body: 'Any suspected data breach must be reported to the Data Protection Officer (DPO) within 24 hours of discovery. The DPO will assess the breach, contain the incident, and notify affected parties and regulators as required by law.',
      },
    ],
  },
  {
    title: 'Leave & Attendance Policy',
    category: 'HR',
    department: 'All Departments',
    version: '1.5',
    effective_date: '2025-04-01',
    requires_acknowledgement: true,
    content_summary: 'Defines leave entitlements, types of leave, attendance expectations, and the process for requesting time off.',
    sections: [
      {
        heading: '1. Annual Leave',
        body: 'Full-time employees are entitled to 24 days of paid annual leave per calendar year, accrued at 2 days per month. Leave must be approved by the line manager at least 5 working days in advance. A maximum of 5 unused days may be carried forward to the next calendar year.',
      },
      {
        heading: '2. Sick Leave',
        body: 'Employees are entitled to 12 days of paid sick leave per calendar year. For absences exceeding 3 consecutive days, a medical certificate from a registered practitioner is required. Sick leave should be reported to the line manager as early as possible on the day of absence.',
      },
      {
        heading: '3. Parental Leave',
        body: 'Maternity leave: 26 weeks fully paid. Paternity leave: 2 weeks fully paid. Adoption leave: 12 weeks paid for primary caregiver. Employees should notify HR of their intention to take parental leave at least 8 weeks before the expected start date.',
      },
      {
        heading: '4. Public Holidays',
        body: 'Employees are entitled to all gazetted public holidays applicable in their state/location. A list of applicable public holidays is published annually by HR. Work performed on a public holiday is compensated at 2x the employee\'s daily rate.',
      },
      {
        heading: '5. Attendance',
        body: 'Employees are expected to maintain a minimum attendance rate of 90% in any given month. Habitual tardiness or unplanned absences will be addressed through the performance management process. Time and attendance is recorded via the HRMS portal.',
      },
    ],
  },
  {
    title: 'Information Security Policy',
    category: 'IT',
    department: 'IT',
    version: '2.2',
    effective_date: '2025-02-01',
    requires_acknowledgement: true,
    content_summary: 'Establishes controls to protect NickelFox information assets from unauthorised access, misuse, and loss.',
    sections: [
      {
        heading: '1. Purpose & Scope',
        body: 'This policy establishes the minimum information security requirements for all NickelFox employees and systems. It applies to all information assets owned or managed by NickelFox, regardless of the medium in which information is held.',
      },
      {
        heading: '2. Access Control',
        body: 'Access to systems and data is granted on a least-privilege basis. All user accounts must be protected with a strong password (minimum 12 characters, mixed case, numbers, and symbols). Multi-factor authentication (MFA) is mandatory for all cloud services and remote access. Access must be reviewed quarterly and revoked immediately upon offboarding.',
      },
      {
        heading: '3. Device Security',
        body: 'All company devices must have: full-disk encryption enabled, approved endpoint protection software installed, automatic screen lock after 5 minutes of inactivity, and OS and software patches applied within 30 days of release. Employees must not install unauthorised software on company devices.',
      },
      {
        heading: '4. Network Security',
        body: 'Employees must not connect company devices to untrusted networks without VPN. Wireless networks at the office use WPA3 encryption. Guest Wi-Fi is segregated from the corporate network. Port scanning, packet sniffing, or any form of network probing without explicit IT authorisation is prohibited.',
      },
      {
        heading: '5. Incident Reporting',
        body: 'Security incidents including malware infections, phishing attempts, lost/stolen devices, and suspected unauthorised access must be reported to the IT Security team immediately via security@nickelfox.com or the internal helpdesk. Do not attempt to remediate a security incident independently.',
      },
    ],
  },
  {
    title: 'Anti-Harassment & Anti-Bullying Policy',
    category: 'HR',
    department: 'All Departments',
    version: '1.2',
    effective_date: '2025-01-01',
    requires_acknowledgement: false,
    content_summary: 'Defines what constitutes harassment and bullying at work and the steps NickelFox takes to prevent and address such behaviour.',
    sections: [
      {
        heading: '1. Commitment',
        body: 'NickelFox Technologies is committed to providing a safe and respectful workplace free from all forms of harassment, bullying, and discrimination. Every employee has the right to work in a dignified environment.',
      },
      {
        heading: '2. Definitions',
        body: 'Harassment: any unwanted conduct related to a protected characteristic (gender, race, religion, disability, sexual orientation, age, etc.) that has the purpose or effect of violating dignity or creating an intimidating, hostile, or offensive environment. Bullying: repeated unreasonable behaviour directed at an individual or group that creates a risk to health and safety.',
      },
      {
        heading: '3. Examples of Prohibited Behaviour',
        body: 'Prohibited behaviours include: derogatory jokes or comments, unwanted physical contact, sharing offensive material, deliberate exclusion, spreading malicious rumours, unreasonable work criticism intended to humiliate, cyber-bullying via company or personal communication channels.',
      },
      {
        heading: '4. Reporting Process',
        body: 'Employees who experience or witness harassment or bullying should: (1) if safe to do so, ask the individual to stop; (2) document the incidents with dates, times, and witnesses; (3) report to HR or use the anonymous ethics hotline. All reports are treated confidentially. Investigations will be completed within 20 working days.',
      },
      {
        heading: '5. Consequences',
        body: 'Confirmed instances of harassment or bullying will result in disciplinary action up to and including dismissal. Where behaviour constitutes a criminal offence, the matter may be referred to law enforcement.',
      },
    ],
  },
  {
    title: 'Expense Reimbursement Policy',
    category: 'Finance',
    department: 'Finance',
    version: '1.1',
    effective_date: '2025-04-01',
    requires_acknowledgement: false,
    content_summary: 'Outlines the rules for claiming business expenses, approved categories, spending limits, and the submission process.',
    sections: [
      {
        heading: '1. Overview',
        body: 'NickelFox will reimburse employees for reasonable and necessary business expenses incurred in the course of their duties. All expenses must be pre-approved where required by this policy and submitted with valid receipts.',
      },
      {
        heading: '2. Travel Expenses',
        body: 'Domestic air travel must be booked economy class unless the journey exceeds 4 hours, in which case business class may be approved. Hotels should not exceed INR 6,000 per night in Tier-1 cities and INR 4,000 in Tier-2 cities. Local transport (taxi/cab) is reimbursable with receipt. Personal vehicle mileage is reimbursed at INR 8 per km.',
      },
      {
        heading: '3. Meals & Entertainment',
        body: 'Client entertainment meals are reimbursable up to INR 3,000 per person per event with prior manager approval. Team meals during business travel are reimbursable at INR 500 per meal. Alcohol is not reimbursable unless approved by a Director or above for client entertainment purposes.',
      },
      {
        heading: '4. Submission Process',
        body: 'Expenses must be submitted within 30 calendar days of incurring the cost. Submit through the HRMS expense module with: original receipts (or e-receipts), the business purpose for each expense, and manager approval for amounts over INR 5,000. Reimbursements are processed in the next payroll cycle after approval.',
      },
      {
        heading: '5. Non-Reimbursable Expenses',
        body: 'The following are not reimbursable: personal entertainment, fines or penalties, expenses without receipts (over INR 200), expenses incurred by family members, first-class travel without Director approval, and expenses submitted more than 60 days after they were incurred.',
      },
    ],
  },
  {
    title: 'Performance Management Policy',
    category: 'HR',
    department: 'All Departments',
    version: '2.0',
    effective_date: '2025-01-01',
    requires_acknowledgement: false,
    content_summary: 'Describes the NickelFox performance review cycle, goal-setting framework, and process for managing underperformance.',
    sections: [
      {
        heading: '1. Review Cycle',
        body: 'NickelFox operates a continuous performance management model with formal reviews conducted twice a year (mid-year in July and year-end in January). Managers and employees must complete goal-setting within the first 30 days of the review cycle.',
      },
      {
        heading: '2. Goal Setting (OKR Framework)',
        body: 'Goals are set using the OKR (Objectives and Key Results) framework. Each employee should have 3–5 objectives per cycle with 2–4 measurable key results each. Goals should be aligned to team and company objectives and agreed jointly between employee and manager.',
      },
      {
        heading: '3. Continuous Feedback',
        body: 'Managers are encouraged to hold 1:1 check-ins at least bi-weekly. Employees may request feedback from peers through the 360-degree feedback tool. Feedback should be specific, timely, and focused on behaviour rather than personality.',
      },
      {
        heading: '4. Performance Ratings',
        body: 'Year-end ratings: Exceptional (5), Exceeds Expectations (4), Meets Expectations (3), Partially Meets Expectations (2), Does Not Meet Expectations (1). Ratings inform annual increment decisions and eligibility for promotion. Ratings of 1 or 2 trigger a formal Performance Improvement Plan (PIP).',
      },
      {
        heading: '5. Performance Improvement Plan',
        body: 'A PIP is a structured 60-day plan with specific, measurable improvement targets. The employee and manager agree on the plan with HR oversight. Progress is reviewed at 30 days and 60 days. Failure to meet the PIP targets may result in termination.',
      },
    ],
  },
];

// ── PDF generator ───────────────────────────────────────────────────────────

const BRAND_COLOR = rgb(0.24, 0.17, 0.30); // #3E2B4D
const ACCENT_COLOR = rgb(0.18, 0.36, 0.91); // #2F5BE7
const BODY_COLOR = rgb(0.2, 0.2, 0.2);
const GRAY_COLOR = rgb(0.5, 0.5, 0.5);
const WHITE = rgb(1, 1, 1);

async function generatePDF(policy: PolicyDef): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await doc.embedFont(StandardFonts.Helvetica);

  const addPage = () => {
    const page = doc.addPage([595, 842]); // A4
    return page;
  };

  let page = addPage();
  let y = 842;

  // ── Header bar ──
  page.drawRectangle({ x: 0, y: 800, width: 595, height: 42, color: BRAND_COLOR });
  page.drawText('NFX Policies — NickelFox Technologies', {
    x: 30, y: 815, size: 11, font: boldFont, color: WHITE,
  });
  page.drawText(`v${policy.version}  |  Effective: ${policy.effective_date}`, {
    x: 400, y: 815, size: 9, font: regularFont, color: rgb(0.8, 0.78, 0.85),
  });

  y = 770;

  // ── Title ──
  page.drawText(policy.title, { x: 40, y, size: 22, font: boldFont, color: BRAND_COLOR });
  y -= 22;

  // ── Meta row ──
  const metaItems = [
    `Category: ${policy.category}`,
    `Department: ${policy.department}`,
    `Requires Acknowledgement: ${policy.requires_acknowledgement ? 'Yes' : 'No'}`,
  ];
  for (const item of metaItems) {
    page.drawText(item, { x: 40, y, size: 9, font: regularFont, color: GRAY_COLOR });
    y -= 13;
  }
  y -= 6;

  // Divider
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 1, color: rgb(0.85, 0.85, 0.9) });
  y -= 14;

  // ── Summary ──
  page.drawText('Summary', { x: 40, y, size: 11, font: boldFont, color: ACCENT_COLOR });
  y -= 14;
  const summaryWords = policy.content_summary.split(' ');
  y = drawWrappedText(page, summaryWords, regularFont, 9.5, BODY_COLOR, 40, 515, y, 15);
  y -= 18;

  // ── Sections ──
  for (const section of policy.sections) {
    if (y < 100) {
      page = addPage();
      // Repeat header
      page.drawRectangle({ x: 0, y: 800, width: 595, height: 42, color: BRAND_COLOR });
      page.drawText('NFX Policies — NickelFox Technologies', {
        x: 30, y: 815, size: 11, font: boldFont, color: WHITE,
      });
      y = 760;
    }

    page.drawText(section.heading, { x: 40, y, size: 11, font: boldFont, color: BRAND_COLOR });
    y -= 14;

    const words = section.body.split(' ');
    y = drawWrappedText(page, words, regularFont, 9.5, BODY_COLOR, 40, 515, y, 15);
    y -= 16;
  }

  // ── Footer on last page ──
  page.drawLine({ start: { x: 40, y: 40 }, end: { x: 555, y: 40 }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) });
  page.drawText(`${policy.title} | Version ${policy.version} | © 2025 NickelFox Technologies`, {
    x: 40, y: 26, size: 7.5, font: regularFont, color: GRAY_COLOR,
  });
  page.drawText(`CONFIDENTIAL — Internal Use Only`, {
    x: 400, y: 26, size: 7.5, font: boldFont, color: rgb(0.7, 0.2, 0.2),
  });

  return doc.save();
}

function drawWrappedText(
  page: ReturnType<PDFDocument['addPage']>,
  words: string[],
  font: ReturnType<PDFDocument['embedFont']> extends Promise<infer F> ? F : never,
  size: number,
  color: ReturnType<typeof rgb>,
  x: number,
  maxWidth: number,
  startY: number,
  lineHeight: number,
): number {
  let line = '';
  let y = startY;

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    const w = font.widthOfTextAtSize(test, size);
    if (w > maxWidth && line) {
      page.drawText(line, { x, y, size, font, color });
      y -= lineHeight;
      line = word;
    } else {
      line = test;
    }
  }
  if (line) {
    page.drawText(line, { x, y, size, font, color });
    y -= lineHeight;
  }
  return y;
}

// ── Supabase uploader ───────────────────────────────────────────────────────

async function uploadAndInsert(policy: PolicyDef): Promise<void> {
  console.log(`\n📄 Processing: ${policy.title}`);

  // Generate PDF
  const pdfBytes = await generatePDF(policy);
  const fileName = `${policy.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-v${policy.version}.pdf`;
  const filePath = `policies/${fileName}`;

  // Upload to storage
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, pdfBytes, {
      contentType: 'application/pdf',
      upsert: true,
    });

  if (uploadError) {
    console.error(`  ✗ Upload failed: ${uploadError.message}`);
    return;
  }
  console.log(`  ✓ Uploaded to storage: ${filePath}`);

  // Check if policy already exists (by title + version)
  const { data: existing } = await supabase
    .from('policies')
    .select('id')
    .eq('title', policy.title)
    .eq('version', policy.version)
    .single();

  if (existing) {
    // Update file_url
    const { error: updateError } = await supabase
      .from('policies')
      .update({ file_url: filePath, content_summary: policy.content_summary })
      .eq('id', existing.id);

    if (updateError) {
      console.error(`  ✗ Update failed: ${updateError.message}`);
    } else {
      console.log(`  ✓ Updated existing policy record`);
    }
    return;
  }

  // Insert new policy row
  const { error: insertError } = await supabase.from('policies').insert({
    title: policy.title,
    category: policy.category,
    department: policy.department,
    version: policy.version,
    effective_date: policy.effective_date,
    file_url: filePath,
    content_summary: policy.content_summary,
    requires_acknowledgement: policy.requires_acknowledgement,
    is_archived: false,
  });

  if (insertError) {
    console.error(`  ✗ Insert failed: ${insertError.message}`);
  } else {
    console.log(`  ✓ Inserted policy into database`);
  }
}

// ── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log('🚀 Starting policy seed...\n');
  console.log(`Supabase URL: ${process.env.SUPABASE_URL}`);
  console.log(`Bucket: ${BUCKET}`);
  console.log(`Policies to seed: ${POLICIES.length}\n`);

  for (const policy of POLICIES) {
    await uploadAndInsert(policy);
  }

  console.log('\n✅ Seed complete!');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
