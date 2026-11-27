import { jsPDF } from 'jspdf';
import type {
  AuditFlowItem,
  Customer,
  MaterialCatalog,
  ProductDistribution,
} from '../types/isp';
import { formatDisplayDate } from './dateFormat';

function fmtMoneyPdf(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${safe < 0 ? '-' : ''}BDT ${abs}`;
}

function drawHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  docNumber: string,
  dateStr: string,
) {
  // Navy top bar (A4 width = 210mm)
  doc.setFillColor(11, 18, 33);
  doc.rect(0, 0, 210, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('SPEEDNET RUPSHA', 16, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text(
    '100% Optical Fiber Internet · Hotline: 09639227045 · WhatsApp: 01986068012',
    16,
    22,
  );
  doc.text('Rupsha, Khulna, Bangladesh', 16, 27.5);

  // Right invoice title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, 194, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(226, 232, 240);
  doc.text(subtitle, 194, 21.5, { align: 'right' });
  doc.text(`Ref: ${docNumber}  |  Date: ${dateStr}`, 194, 27.5, {
    align: 'right',
  });
}

function drawA5InvoiceHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  docNumber: string,
  dateStr: string,
) {
  // Deep navy executive banner (A5 Landscape width = 210mm)
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 22, 'F');

  // Crisp sky-blue accent rule
  doc.setFillColor(14, 165, 233);
  doc.rect(0, 22, 210, 1.1, 'F');

  // Left brand identity
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('SPEEDNET RUPSHA', 12, 9.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(186, 230, 253);
  doc.text(
    '100% Optical Fiber ISP  ·  Hotline: 09639227045  ·  WhatsApp: 01986068012',
    12,
    14.8,
  );
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7);
  doc.text('Rupsha, Khulna, Bangladesh', 12, 19.2);

  // Right document badge box
  doc.setFillColor(30, 41, 59);
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.25);
  doc.roundedRect(132, 3, 66, 16.2, 1.5, 1.5, 'FD');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(title, 195, 8, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(125, 211, 252);
  doc.text(subtitle, 195, 12.4, { align: 'right' });

  doc.setFontSize(6.7);
  doc.setTextColor(203, 213, 225);
  doc.text(`${docNumber}  |  ${dateStr}`, 195, 16.8, { align: 'right' });
}

function drawA5InvoiceFooter(doc: jsPDF, docLabel: string) {
  // Signature lines (A5 Landscape height = 148mm)
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(12, 128, 62, 128);
  doc.line(148, 128, 198, 128);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('Technician / Storekeeper', 37, 132.5, { align: 'center' });
  doc.text('Authorized Manager', 173, 132.5, { align: 'center' });

  doc.setDrawColor(226, 232, 240);
  doc.line(12, 137, 198, 137);

  doc.setFontSize(6.6);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `SpeedNet Rupsha  ·  ${docLabel} (A5 Landscape · 210 × 148 mm)  ·  Computer-generated official invoice`,
    105,
    142,
    { align: 'center' },
  );
}

/**
 * 1. Separate Product Material Invoice PDF — A5 Landscape (210mm × 148mm)
 */
export function generateProductInvoicePdf(
  dist: ProductDistribution,
  customer?: Customer,
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5',
  });

  drawA5InvoiceHeader(
    doc,
    'PRODUCT MATERIAL INVOICE',
    'Field Cable & Hardware Slip',
    `PROD-${dist.workOrderId}`,
    formatDisplayDate(dist.distributedAt),
  );

  // Dual Info Cards (y = 26..44)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(12, 26, 91, 18, 1.5, 1.5, 'FD');
  doc.roundedRect(107, 26, 91, 18, 1.5, 1.5, 'FD');

  doc.setFillColor(37, 99, 235);
  doc.rect(12.4, 26.2, 90.2, 0.9, 'F');
  doc.setFillColor(14, 165, 233);
  doc.rect(107.4, 26.2, 90.2, 0.9, 'F');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('SUBSCRIBER', 15, 31);
  doc.text('CONNECTION DETAILS', 110, 31);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(dist.customerName.slice(0, 34), 15, 35.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `${dist.customerPhone}  ·  ${dist.customerAddress.slice(0, 44)}`,
    15,
    40.6,
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(29, 78, 216);
  doc.text(dist.packageName, 110, 35.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Work Order: ${dist.workOrderId}  ·  Source: ${dist.source === 'auto' ? 'Auto (Registration)' : 'Manual Entry'}`,
    110,
    40.6,
  );

  // Itemized Product Table (y = 48)
  let y = 48;
  doc.setFillColor(15, 23, 42);
  doc.rect(12, y, 186, 6.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('#', 15, y + 4.7);
  doc.text('MATERIAL DESCRIPTION', 23, y + 4.7);
  doc.text('QTY / METER', 132, y + 4.7, { align: 'right' });
  doc.text('UNIT RATE', 164, y + 4.7, { align: 'right' });
  doc.text('AMOUNT', 195, y + 4.7, { align: 'right' });

  y += 6.8;
  const readingNote =
    dist.startReading != null && dist.endReading != null
      ? ` (Reading: ${dist.startReading}m -> ${dist.endReading}m)`
      : '';

  const rows = [
    {
      idx: '01',
      desc: `${dist.fiberTypeName}${readingNote}`,
      qty: `${dist.fiberMeters} m`,
      rate: `${fmtMoneyPdf(dist.fiberRatePerMeter)}/m`,
      total: fmtMoneyPdf(dist.cableCost),
    },
    {
      idx: '02',
      desc: `TJ Box — ${dist.tjName}`,
      qty: `${dist.tjQty} pcs`,
      rate: fmtMoneyPdf(dist.tjUnitCost),
      total: fmtMoneyPdf(dist.tjQty * dist.tjUnitCost),
    },
    {
      idx: '03',
      desc: `Patch Cord — ${dist.patchCordName}`,
      qty: `${dist.patchCordQty} pcs`,
      rate: fmtMoneyPdf(dist.patchCordUnitCost),
      total: fmtMoneyPdf(dist.patchCordQty * dist.patchCordUnitCost),
    },
  ];

  rows.forEach((row, i) => {
    const rowH = 8.4;
    if (i % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(12, y, 186, rowH, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    doc.text(row.idx, 15, y + 5.6);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(row.desc.slice(0, 58), 23, y + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(row.qty, 132, y + 5.6, { align: 'right' });
    doc.text(row.rate, 164, y + 5.6, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(row.total, 195, y + 5.6, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(12, y + rowH, 198, y + rowH);
    y += rowH;
  });

  // Bottom Summary & Notes Row (y = 85..112)
  y += 5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(12, y, 100, 27, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('ALLOCATION NOTES', 15, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(51, 65, 85);
  const noteStr =
    dist.notes ||
    (customer?.reference
      ? `Reference: ${customer.reference}`
      : 'Standard field material issuance.');
  const noteLines = doc.splitTextToSize(noteStr, 92) as string[];
  doc.text(noteLines.slice(0, 2), 15, y + 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(4, 120, 87);
  doc.text('Verified Stock Issue  ·  3 Line Items', 15, y + 23);

  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(116, y, 82, 27, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Fiber Cable Cost:', 119.5, y + 6.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fmtMoneyPdf(dist.cableCost), 194.5, y + 6.5, { align: 'right' });

  doc.setTextColor(71, 85, 105);
  doc.text('Accessories (TJ + Patch):', 119.5, y + 12);
  doc.setTextColor(15, 23, 42);
  doc.text(fmtMoneyPdf(dist.accessoriesCost), 194.5, y + 12, { align: 'right' });

  doc.setFillColor(30, 64, 175);
  doc.roundedRect(118.5, y + 15.5, 77, 9, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(219, 234, 254);
  doc.text('TOTAL COST', 121.5, y + 21.3);
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);
  doc.text(fmtMoneyPdf(dist.totalMaterialCost), 193, y + 21.3, {
    align: 'right',
  });

  drawA5InvoiceFooter(doc, 'Product Material Invoice');
  doc.save(`Product-Invoice-${dist.workOrderId}-A5-Landscape.pdf`);
}

/**
 * 2. Financial Cost & Profit/Loss Invoice PDF — A5 Landscape (210mm × 148mm)
 */
export function generateFinancialProfitInvoicePdf(
  dist: ProductDistribution,
  customer?: Customer,
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5',
  });

  drawA5InvoiceHeader(
    doc,
    'PROFIT & LOSS INVOICE',
    'Cost Reconciliation Statement',
    `FIN-${dist.workOrderId}`,
    formatDisplayDate(dist.distributedAt),
  );

  // Dual Info Cards (y = 26..44)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(12, 26, 91, 18, 1.5, 1.5, 'FD');
  doc.roundedRect(107, 26, 91, 18, 1.5, 1.5, 'FD');

  doc.setFillColor(16, 185, 129);
  doc.rect(12.4, 26.2, 90.2, 0.9, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(107.4, 26.2, 90.2, 0.9, 'F');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('SUBSCRIBER', 15, 31);
  doc.text('SETTLEMENT ACCOUNT', 110, 31);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(dist.customerName.slice(0, 34), 15, 35.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `${dist.customerPhone}  ·  ${dist.customerAddress.slice(0, 44)}`,
    15,
    40.6,
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(29, 78, 216);
  doc.text(dist.packageName, 110, 35.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(51, 65, 85);
  const recoveryPct =
    dist.totalMaterialCost > 0
      ? ((dist.serviceChargeCollected / dist.totalMaterialCost) * 100).toFixed(1)
      : '100.0';
  doc.text(
    `Work Order: ${dist.workOrderId}  ·  Cost Recovery: ${recoveryPct}%`,
    110,
    40.6,
  );

  // Left Column (x = 12..126, w = 114): Financial Breakdown Table
  let y = 48;
  doc.setFillColor(15, 23, 42);
  doc.rect(12, y, 114, 6.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('FINANCIAL COMPONENT', 15, y + 4.7);
  doc.text('DETAILS', 64, y + 4.7);
  doc.text('AMOUNT', 123, y + 4.7, { align: 'right' });

  y += 6.8;
  const monthlyBill = customer?.monthlyBill ?? 0;
  const billingMonths = customer?.billingMonths ?? 1;
  const packageTotal = monthlyBill * billingMonths;

  const lines = [
    {
      label: 'Service Fee Collected',
      detail: 'Installation fee',
      amount: fmtMoneyPdf(dist.serviceChargeCollected),
      bold: true,
      color: [4, 120, 87] as [number, number, number],
    },
    {
      label: 'Optical Fiber Cable',
      detail: `${dist.fiberMeters}m @ ${fmtMoneyPdf(dist.fiberRatePerMeter)}/m`,
      amount: `- ${fmtMoneyPdf(dist.cableCost)}`,
      bold: false,
      color: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'TJ Box Cost',
      detail: `${dist.tjName.slice(0, 16)} (x${dist.tjQty})`,
      amount: `- ${fmtMoneyPdf(dist.tjQty * dist.tjUnitCost)}`,
      bold: false,
      color: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Patch Cord Cost',
      detail: `${dist.patchCordName.slice(0, 16)} (x${dist.patchCordQty})`,
      amount: `- ${fmtMoneyPdf(dist.patchCordQty * dist.patchCordUnitCost)}`,
      bold: false,
      color: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Total Material Cost',
      detail: 'Fiber + Accessories',
      amount: fmtMoneyPdf(dist.totalMaterialCost),
      bold: true,
      color: [180, 83, 9] as [number, number, number],
    },
  ];

  lines.forEach((line, idx) => {
    const rowH = 9.2;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(12, y, 114, rowH, 'F');
    }
    doc.setFont('helvetica', line.bold ? 'bold' : 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(15, 23, 42);
    doc.text(line.label, 15, y + 5.9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(line.detail, 64, y + 5.9);

    doc.setFont('helvetica', line.bold ? 'bold' : 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(line.color[0], line.color[1], line.color[2]);
    doc.text(line.amount, 123, y + 5.9, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(12, y + rowH, 126, y + rowH);
    y += rowH;
  });

  // Right Column (x = 130..198, w = 68): Net Profit/Loss Card + Package Billing Card
  const isProfit = dist.netProfitLoss >= 0;
  doc.setFillColor(isProfit ? 240 : 254, isProfit ? 253 : 242, isProfit ? 244 : 242);
  doc.setDrawColor(isProfit ? 134 : 252, isProfit ? 239 : 165, isProfit ? 172 : 165);
  doc.roundedRect(130, 48, 68, 30, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(isProfit ? 22 : 185, isProfit ? 101 : 28, isProfit ? 52 : 28);
  doc.text(
    isProfit ? 'NET INSTALLATION PROFIT' : 'NET INSTALLATION DEFICIT',
    134,
    55,
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(
    `${dist.netProfitLoss >= 0 ? '+' : ''}${fmtMoneyPdf(dist.netProfitLoss)}`,
    134,
    64.5,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(`Service Fee - Material Cost (${recoveryPct}%)`, 134, 72.5);

  if (customer) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(130, 81, 68, 29, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(100, 116, 139);
    doc.text('CUSTOMER PACKAGE BILLING', 134, 87.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Package (${billingMonths} mo): ${fmtMoneyPdf(packageTotal)}`,
      134,
      94,
    );
    doc.text(
      `Service Fee: ${fmtMoneyPdf(dist.serviceChargeCollected)}`,
      134,
      99.5,
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(29, 78, 216);
    doc.text(
      `Total: ${fmtMoneyPdf(packageTotal + dist.serviceChargeCollected)}`,
      134,
      106,
    );
  }

  drawA5InvoiceFooter(doc, 'Financial Profit & Loss Invoice');
  doc.save(`Financial-Profit-Invoice-${dist.workOrderId}-A5-Landscape.pdf`);
}

export type AuditPdfFilterType =
  | 'SC Statement'
  | 'Office Fund Statement'
  | 'Loan Fund Statement'
  | 'All'
  | AuditFlowItem['sourceType'];

export interface AuditPdfMeta {
  referenceDate?: string;
  fromDate?: string;
  toDate?: string;
  sourceFilterLabel?: string;
}

function drawAuditHeader(
  doc: jsPDF,
  title: string,
  periodSubtitle: string,
  docNumber: string,
  printedDate: string,
  isContinuation = false,
) {
  // Deep navy executive banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 32, 'F');

  // Crisp sky-blue structural bottom rule
  doc.setFillColor(14, 165, 233);
  doc.rect(0, 32, 210, 1.4, 'F');

  // Left brand identity block
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('SPEEDNET RUPSHA', 14, 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(186, 230, 253);
  doc.text(
    '100% Optical Fiber Internet  |  Hotline: 09639227045  |  WhatsApp: 01986068012',
    14,
    20.2,
  );
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7.6);
  doc.text('Rupsha, Khulna, Bangladesh  ·  ISP Operations & Treasury Ledger', 14, 25.8);

  // Right structured document badge box
  doc.setFillColor(30, 41, 59);
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.3);
  doc.roundedRect(122, 4.8, 74, 22.5, 2, 2, 'FD');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    isContinuation ? `${title} (CONT.)` : title,
    192.5,
    11.5,
    { align: 'right' },
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(125, 211, 252);
  doc.text(periodSubtitle.slice(0, 40), 192.5, 17.5, { align: 'right' });

  doc.setFontSize(7);
  doc.setTextColor(203, 213, 225);
  doc.text(`Ref: ${docNumber}  |  ${printedDate}`, 192.5, 23.2, { align: 'right' });
}

function stampAuditFooters(doc: jsPDF, reportTitle: string) {
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);

    // Signature zone
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(14, 267, 62, 267);
    doc.line(81, 267, 129, 267);
    doc.line(148, 267, 196, 267);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Prepared By (Accounts)', 38, 272, { align: 'center' });
    doc.text('Verified By (Operations)', 105, 272, { align: 'center' });
    doc.text('Authorized Manager', 172, 272, { align: 'center' });

    // Bottom thin separator + page counter
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 279, 196, 279);
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `SpeedNet Rupsha  ·  ${reportTitle}  ·  Computer-generated financial document`,
      14,
      284.5,
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(`Page ${page} of ${totalPages}`, 196, 284.5, { align: 'right' });
  }
}

function drawAccentKpiCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  subtext: string,
  accentRgb: [number, number, number],
  valueRgb: [number, number, number] = [15, 23, 42],
) {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2, 2, 'FD');

  // Top accent strip
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.rect(x + 0.8, y + 0.3, w - 1.6, 1.3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(100, 116, 139);
  doc.text(label, x + 3.2, y + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(valueRgb[0], valueRgb[1], valueRgb[2]);
  doc.text(value, x + 3.2, y + 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(100, 116, 139);
  doc.text(subtext.slice(0, 32), x + 3.2, y + 18.2);
}

function buildPeriodSubtitle(periodLabel: string, meta?: AuditPdfMeta): string {
  if (meta?.fromDate || meta?.toDate) {
    const f = meta.fromDate ? formatDisplayDate(meta.fromDate) : 'Start';
    const t = meta.toDate ? formatDisplayDate(meta.toDate) : 'Present';
    return `Range: ${f} to ${t}`;
  }
  if (periodLabel === 'Daily' && meta?.referenceDate) {
    return `Daily  ·  ${formatDisplayDate(meta.referenceDate)}`;
  }
  if (periodLabel === 'Monthly' && meta?.referenceDate) {
    const parts = formatDisplayDate(meta.referenceDate).split(' ');
    const monthYear = parts.length >= 3 ? `${parts[1]} ${parts[2]}` : meta.referenceDate.slice(0, 7);
    return `Monthly  ·  ${monthYear}`;
  }
  if (periodLabel === 'Yearly' && meta?.referenceDate) {
    return `Yearly  ·  ${meta.referenceDate.slice(0, 4)}`;
  }
  return periodLabel === 'All' ? 'All Time Ledger' : `${periodLabel} Report`;
}

/**
 * 3. Modern Executive Expense Audit & Fund Running Statement PDF
 */
export function generateExpenseAuditPdf(
  summary: {
    openingServiceChargeBalance?: number;
    totalServiceChargeReceived: number;
    providedToDailyExpense: number;
    providedToProductExpense: number;
    totalProvidedFromServiceCharge?: number;
    openingOfficeFundBalance?: number;
    totalOfficeFundAdded?: number;
    totalFromOfficeFund?: number;
    closingOfficeFundBalance?: number;
    openingLoanFundBalance?: number;
    totalLoanFundAdded?: number;
    totalFromLoanFund?: number;
    closingLoanFundBalance?: number;
    totalFromEmployeePocket?: number;
    totalDailyExpensesAllSources?: number;
    totalProductExpensesAllSources?: number;
    remainingServiceChargeBalance: number;
    closingServiceChargeBalance?: number;
  },
  ledger: AuditFlowItem[],
  periodLabel: string,
  filterType: AuditPdfFilterType = 'SC Statement',
  meta?: AuditPdfMeta,
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const today = new Date().toISOString().slice(0, 10);
  const docRef = `AUD-${today.replace(/-/g, '')}`;
  const printedDate = formatDisplayDate(today);
  const periodSubtitle = buildPeriodSubtitle(periodLabel, meta);

  const isExpenseOnly =
    filterType === 'Daily Expense' || filterType === 'Product Expense';
  const isServiceChargeOnly = filterType === 'Service Charge';
  const isScStatement = filterType === 'SC Statement';
  const isOfficeStatement = filterType === 'Office Fund Statement';
  const isLoanStatement = filterType === 'Loan Fund Statement';
  const isSingleFundStatement =
    isScStatement || isOfficeStatement || isLoanStatement;

  const reportTitle =
    isScStatement
      ? 'SERVICE CHARGE STATEMENT'
      : isOfficeStatement
        ? 'OFFICE FUND STATEMENT'
        : isLoanStatement
          ? 'LOAN FUND STATEMENT'
          : filterType === 'Daily Expense'
            ? periodLabel === 'Monthly'
              ? 'MONTHLY DAILY EXPENSE'
              : 'DAILY EXPENSE REPORT'
            : filterType === 'Product Expense'
              ? periodLabel === 'Monthly'
                ? 'MONTHLY PRODUCT EXPENSE'
                : 'PRODUCT EXPENSE REPORT'
              : isServiceChargeOnly
                ? 'SERVICE CHARGE REPORT'
                : 'EXPENSE AUDIT STATEMENT';

  drawAuditHeader(doc, reportTitle, periodSubtitle, docRef, printedDate, false);

  const filteredTotal = ledger.reduce((sum, item) => sum + item.amount, 0);
  const openingBal = isOfficeStatement
    ? (summary.openingOfficeFundBalance ?? 0)
    : isLoanStatement
      ? (summary.openingLoanFundBalance ?? 0)
      : (summary.openingServiceChargeBalance ?? 0);

  const totalAddedInPeriod = isOfficeStatement
    ? (summary.totalOfficeFundAdded ?? 0)
    : isLoanStatement
      ? (summary.totalLoanFundAdded ?? 0)
      : summary.totalServiceChargeReceived;

  const totalDeductedInPeriod = isOfficeStatement
    ? (summary.totalFromOfficeFund ?? 0)
    : isLoanStatement
      ? (summary.totalFromLoanFund ?? 0)
      : (summary.totalProvidedFromServiceCharge ??
        summary.providedToDailyExpense + summary.providedToProductExpense);

  const closingBal = isOfficeStatement
    ? (summary.closingOfficeFundBalance ??
      openingBal + totalAddedInPeriod - totalDeductedInPeriod)
    : isLoanStatement
      ? (summary.closingLoanFundBalance ??
        openingBal + totalAddedInPeriod - totalDeductedInPeriod)
      : (summary.closingServiceChargeBalance ??
        openingBal + summary.remainingServiceChargeBalance);

  // KPI Cards Zone (y = 39..60)
  const kpiY = 39;
  const kpiH = 21;

  if (isExpenseOnly) {
    const scUsed = ledger
      .filter((r) => r.fundingSource === 'Service Charge Pool')
      .reduce((s, r) => s + r.amount, 0);
    const officeUsed = ledger
      .filter(
        (r) =>
          r.fundingSource === 'Office Fund' ||
          r.fundingSource === 'Business Cash',
      )
      .reduce((s, r) => s + r.amount, 0);
    const pocketUsed = ledger
      .filter((r) => r.fundingSource === 'Employee Pocket')
      .reduce((s, r) => s + r.amount, 0);
    const loanUsed = ledger
      .filter((r) => r.fundingSource === 'Loan Fund')
      .reduce((s, r) => s + r.amount, 0);

    const isDaily = filterType === 'Daily Expense';
    drawAccentKpiCard(
      doc,
      14,
      kpiY,
      58,
      kpiH,
      isDaily ? 'TOTAL DAILY EXPENSE' : 'TOTAL PRODUCT EXPENSE',
      fmtMoneyPdf(filteredTotal),
      meta?.sourceFilterLabel && meta.sourceFilterLabel !== 'All'
        ? `Source: ${meta.sourceFilterLabel}`
        : 'All approved funding sources',
      isDaily ? [37, 99, 235] : [217, 119, 6],
      [15, 23, 42],
    );
    drawAccentKpiCard(
      doc,
      76,
      kpiY,
      58,
      kpiH,
      'RECORDED VOUCHERS',
      `${ledger.length} ${ledger.length === 1 ? 'Entry' : 'Entries'}`,
      `Avg: ${fmtMoneyPdf(ledger.length > 0 ? filteredTotal / ledger.length : 0)} / entry`,
      [14, 165, 233],
      [15, 23, 42],
    );
    drawAccentKpiCard(
      doc,
      138,
      kpiY,
      58,
      kpiH,
      'REPORT PERIOD',
      periodLabel === 'All' ? 'ALL TIME' : periodLabel.toUpperCase(),
      periodSubtitle,
      [15, 23, 42],
      [30, 64, 175],
    );

    // Funding source breakdown ribbon (y = 63.5..72.5)
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(14, 63.5, 182, 9, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    doc.text('FUNDING SUMMARY:', 17.5, 69.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(15, 23, 42);
    const ribbonText = `SC Pool: ${fmtMoneyPdf(scUsed)}    |    Office Fund: ${fmtMoneyPdf(officeUsed)}    |    Emp. Pocket: ${fmtMoneyPdf(pocketUsed)}    |    Loan Fund: ${fmtMoneyPdf(loanUsed)}`;
    doc.text(ribbonText, 192.5, 69.2, { align: 'right' });
  } else if (isServiceChargeOnly) {
    drawAccentKpiCard(
      doc,
      14,
      kpiY,
      58,
      kpiH,
      'TOTAL SC RECEIVED',
      fmtMoneyPdf(filteredTotal),
      'Verified customer collections',
      [22, 163, 74],
      [21, 128, 61],
    );
    drawAccentKpiCard(
      doc,
      76,
      kpiY,
      58,
      kpiH,
      'TOTAL CONNECTIONS',
      `${ledger.length} Records`,
      'Completed subscriber installations',
      [14, 165, 233],
      [15, 23, 42],
    );
    drawAccentKpiCard(
      doc,
      138,
      kpiY,
      58,
      kpiH,
      'REPORT PERIOD',
      periodLabel === 'All' ? 'ALL TIME' : periodLabel.toUpperCase(),
      periodSubtitle,
      [15, 23, 42],
      [30, 64, 175],
    );
  } else if (isSingleFundStatement) {
    const fundAccent: [number, number, number] = isOfficeStatement
      ? [2, 132, 199]
      : isLoanStatement
        ? [124, 58, 237]
        : [22, 163, 74];
    const cards: Array<{
      label: string;
      val: string;
      sub: string;
      accent: [number, number, number];
      valColor: [number, number, number];
    }> = [
      {
        label: 'OPENING BALANCE',
        val: fmtMoneyPdf(openingBal),
        sub: 'Brought forward',
        accent: [100, 116, 139],
        valColor: [15, 23, 42],
      },
      {
        label: isScStatement ? 'TOTAL RECEIVED (+)' : 'TOTAL ADDED (+)',
        val: fmtMoneyPdf(totalAddedInPeriod),
        sub: 'Inflows in period',
        accent: [22, 163, 74],
        valColor: [21, 128, 61],
      },
      {
        label: 'TOTAL DEDUCTED (-)',
        val: fmtMoneyPdf(totalDeductedInPeriod),
        sub: 'Expenses & outflows',
        accent: [220, 38, 38],
        valColor: [185, 28, 28],
      },
      {
        label: 'CLOSING BALANCE',
        val: fmtMoneyPdf(closingBal),
        sub: `${ledger.length} transactions`,
        accent: fundAccent,
        valColor: closingBal >= 0 ? [15, 23, 42] : [185, 28, 28],
      },
    ];
    cards.forEach((c, idx) => {
      drawAccentKpiCard(
        doc,
        14 + idx * 46.25,
        kpiY,
        43.25,
        kpiH,
        c.label,
        c.val,
        c.sub,
        c.accent,
        c.valColor,
      );
    });
  } else {
    const cards: Array<{
      label: string;
      val: string;
      sub: string;
      accent: [number, number, number];
      valColor: [number, number, number];
    }> = [
      {
        label: 'SERVICE CHARGE IN',
        val: fmtMoneyPdf(summary.totalServiceChargeReceived),
        sub: 'Collections & deposits',
        accent: [22, 163, 74],
        valColor: [21, 128, 61],
      },
      {
        label: 'DAILY EXPENSE',
        val: fmtMoneyPdf(
          summary.totalDailyExpensesAllSources ?? summary.providedToDailyExpense,
        ),
        sub: 'All funding sources',
        accent: [37, 99, 235],
        valColor: [15, 23, 42],
      },
      {
        label: 'PRODUCT EXPENSE',
        val: fmtMoneyPdf(
          summary.totalProductExpensesAllSources ??
            summary.providedToProductExpense,
        ),
        sub: 'Stock & hardware',
        accent: [217, 119, 6],
        valColor: [15, 23, 42],
      },
      {
        label: 'SC POOL BALANCE',
        val: fmtMoneyPdf(closingBal),
        sub: `Office: ${fmtMoneyPdf(summary.closingOfficeFundBalance ?? 0)}`,
        accent: [15, 23, 42],
        valColor: closingBal >= 0 ? [15, 23, 42] : [185, 28, 28],
      },
    ];
    cards.forEach((c, idx) => {
      drawAccentKpiCard(
        doc,
        14 + idx * 46.25,
        kpiY,
        43.25,
        kpiH,
        c.label,
        c.val,
        c.sub,
        c.accent,
        c.valColor,
      );
    });
  }

  // Table starts below KPI cards (+ ribbon if expense-only)
  let y = isExpenseOnly ? 77.5 : 66;
  const maxPageY = 250;

  const drawTableHeader = (yPos: number) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(14, yPos, 182, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);

    if (isExpenseOnly || isServiceChargeOnly) {
      doc.text('#', 17.5, yPos + 5.7, { align: 'center' });
      doc.text('DATE', 23.5, yPos + 5.7);
      doc.text('PERSON', 46.5, yPos + 5.7);
      doc.text(isExpenseOnly ? 'FUND FROM' : 'TYPE', 73.5, yPos + 5.7);
      doc.text('PARTICULARS & DETAILS', 109.5, yPos + 5.7);
      doc.text('AMOUNT (BDT)', 193.5, yPos + 5.7, { align: 'right' });
    } else {
      doc.text('DATE', 16.5, yPos + 5.7);
      doc.text('PERSON', 38.5, yPos + 5.7);
      doc.text('PARTICULARS & FUND SOURCE', 62.5, yPos + 5.7);
      doc.text('ADDED (+)', 144, yPos + 5.7, { align: 'right' });
      doc.text('DEDUCTED (-)', 169, yPos + 5.7, { align: 'right' });
      doc.text(isSingleFundStatement ? 'BALANCE' : 'BAL / FUND', 193.5, yPos + 5.7, {
        align: 'right',
      });
    }
    return yPos + 8.5;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > maxPageY) {
      doc.addPage();
      drawAuditHeader(doc, reportTitle, periodSubtitle, docRef, printedDate, true);
      y = drawTableHeader(39);
    }
  };

  y = drawTableHeader(y);

  if (isExpenseOnly || isServiceChargeOnly) {
    ledger.forEach((item, idx) => {
      const fundLabel =
        item.fundFromLabel ||
        (item.fundingSource === 'Business Cash'
          ? 'Office Fund'
          : item.fundingSource || 'Office Fund');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      const titleLines = doc.splitTextToSize(item.title, 54).slice(0, 2) as string[];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      const personLines = doc
        .splitTextToSize(item.personName || 'Office Staff', 24)
        .slice(0, 2) as string[];
      const fundLines = doc
        .splitTextToSize(isExpenseOnly ? fundLabel : item.sourceType, 33)
        .slice(0, 2) as string[];

      const maxLines = Math.max(titleLines.length, personLines.length, fundLines.length);
      const rowH = maxLines > 1 ? 12.5 : 9.5;
      ensureSpace(rowH);

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y, 182, rowH, 'F');
      }

      // Outer & row borders
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(14, y, 14, y + rowH);
      doc.line(196, y, 196, y + rowH);
      doc.line(14, y + rowH, 196, y + rowH);

      // Row number
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(100, 116, 139);
      doc.text(String(idx + 1).padStart(2, '0'), 17.5, y + 5.8, { align: 'center' });

      // Date
      doc.setTextColor(51, 65, 85);
      doc.text(formatDisplayDate(item.date), 23.5, y + 5.8);

      // Person
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      personLines.forEach((line, li) => {
        doc.text(line, 46.5, y + 5.5 + li * 3.7);
      });

      // Fund From
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      if (item.fundingSource === 'Employee Pocket') {
        doc.setTextColor(109, 40, 217);
      } else if (
        item.fundingSource === 'Office Fund' ||
        item.fundingSource === 'Business Cash'
      ) {
        doc.setTextColor(3, 105, 161);
      } else if (item.fundingSource === 'Loan Fund') {
        doc.setTextColor(126, 34, 206);
      } else {
        doc.setTextColor(21, 128, 61);
      }
      fundLines.forEach((line, li) => {
        doc.text(line, 73.5, y + 5.5 + li * 3.7);
      });

      // Particulars
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(15, 23, 42);
      titleLines.forEach((line, li) => {
        doc.text(line, 109.5, y + 5.5 + li * 3.8);
      });

      // Amount
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.7);
      doc.setTextColor(
        isServiceChargeOnly ? 21 : 15,
        isServiceChargeOnly ? 128 : 23,
        isServiceChargeOnly ? 61 : 42,
      );
      doc.text(fmtMoneyPdf(item.amount), 193.5, y + 5.8, { align: 'right' });

      y += rowH;
    });

    if (ledger.length === 0) {
      ensureSpace(14);
      doc.setDrawColor(226, 232, 240);
      doc.rect(14, y, 182, 13, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('No recorded entries match the selected filters.', 105, y + 8, {
        align: 'center',
      });
      y += 13;
    }

    // Modern Total Summary Bar
    ensureSpace(11);
    doc.setFillColor(226, 232, 240);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.rect(14, y, 182, 10, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `GRAND TOTAL  (${ledger.length} ${ledger.length === 1 ? 'ENTRY' : 'ENTRIES'})`,
      17.5,
      y + 6.5,
    );
    doc.setFontSize(8.8);
    doc.text(fmtMoneyPdf(filteredTotal), 193.5, y + 6.5, { align: 'right' });
  } else {
    // Chronological Running Statement Table
    if (openingBal !== 0 && isSingleFundStatement) {
      ensureSpace(9.5);
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(191, 219, 254);
      doc.setLineWidth(0.25);
      doc.rect(14, y, 182, 9.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(30, 64, 175);
      doc.text('Opening', 16.5, y + 6);
      doc.text('-', 38.5, y + 6);
      doc.text('Opening Balance (Brought Forward from Prior Period)', 62.5, y + 6);
      doc.text('-', 144, y + 6, { align: 'right' });
      doc.text('-', 169, y + 6, { align: 'right' });
      doc.text(fmtMoneyPdf(openingBal), 193.5, y + 6, { align: 'right' });
      y += 9.5;
    }

    let totalIn = 0;
    let totalOut = 0;

    ledger.forEach((item, idx) => {
      if (item.direction === 'inflow') totalIn += item.amount;
      else totalOut += item.amount;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      const titleLines = doc.splitTextToSize(item.title, 56).slice(0, 2) as string[];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      const subLine = (item.subtitle || '').slice(0, 56);
      const personLines = doc
        .splitTextToSize(item.personName || 'Office Staff', 21)
        .slice(0, 2) as string[];

      const rowH = titleLines.length > 1 ? 14 : 11.5;
      ensureSpace(rowH);

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y, 182, rowH, 'F');
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(14, y, 14, y + rowH);
      doc.line(196, y, 196, y + rowH);
      doc.line(14, y + rowH, 196, y + rowH);

      // Date
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(51, 65, 85);
      doc.text(formatDisplayDate(item.date), 16.5, y + 5.5);

      // Person
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(15, 23, 42);
      personLines.forEach((line, li) => {
        doc.text(line, 38.5, y + 5.5 + li * 3.6);
      });

      // Particulars + Subtitle
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(15, 23, 42);
      titleLines.forEach((line, li) => {
        doc.text(line, 62.5, y + 5 + li * 3.5);
      });
      if (subLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(100, 116, 139);
        doc.text(subLine, 62.5, y + 5 + titleLines.length * 3.5 + 0.5);
      }

      // Added (+) / Deducted (-)
      if (item.direction === 'inflow') {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.3);
        doc.setTextColor(21, 128, 61);
        doc.text(`+${fmtMoneyPdf(item.amount)}`, 144, y + 5.8, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(148, 163, 184);
        doc.text('-', 169, y + 5.8, { align: 'right' });
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.3);
        doc.setTextColor(148, 163, 184);
        doc.text('-', 144, y + 5.8, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(185, 28, 28);
        doc.text(`-${fmtMoneyPdf(item.amount)}`, 169, y + 5.8, { align: 'right' });
      }

      // Balance / Fund label
      const showNumericBal =
        isSingleFundStatement ||
        item.fundingSource === 'Service Charge Pool' ||
        item.fundingSource === 'Office Fund' ||
        item.fundingSource === 'Loan Fund';

      if (showNumericBal) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(
          item.runningBalance >= 0 ? 15 : 185,
          item.runningBalance >= 0 ? 23 : 28,
          item.runningBalance >= 0 ? 42 : 28,
        );
        doc.text(fmtMoneyPdf(item.runningBalance), 193.5, y + 5.5, {
          align: 'right',
        });
        if (!isSingleFundStatement && item.fundingSource) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6);
          doc.setTextColor(100, 116, 139);
          doc.text(
            item.fundingSource === 'Service Charge Pool'
              ? 'SC Pool Bal.'
              : `${item.fundingSource} Bal.`,
            193.5,
            y + 9.2,
            { align: 'right' },
          );
        }
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(109, 40, 217);
        doc.text(
          `Due: ${(item.fundedByName || item.personName || 'Staff').slice(0, 13)}`,
          193.5,
          y + 5.8,
          { align: 'right' },
        );
      }

      y += rowH;
    });

    if (ledger.length === 0) {
      ensureSpace(14);
      doc.setDrawColor(226, 232, 240);
      doc.rect(14, y, 182, 13, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('No transactions recorded for this period.', 105, y + 8, {
        align: 'center',
      });
      y += 13;
    }

    // Closing Balance Footer Row
    ensureSpace(11);
    doc.setFillColor(226, 232, 240);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.rect(14, y, 182, 10, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    const closingLabel = isOfficeStatement
      ? 'CLOSING OFFICE FUND BALANCE'
      : isLoanStatement
        ? 'CLOSING LOAN FUND BALANCE'
        : isScStatement
          ? 'CLOSING SERVICE CHARGE BALANCE'
          : 'TOTAL IN / OUT & SC POOL CLOSING';
    doc.text(closingLabel, 16.5, y + 6.4);

    doc.setTextColor(21, 128, 61);
    doc.text(`+${fmtMoneyPdf(totalIn)}`, 144, y + 6.4, { align: 'right' });
    doc.setTextColor(185, 28, 28);
    doc.text(`-${fmtMoneyPdf(totalOut)}`, 169, y + 6.4, { align: 'right' });
    doc.setTextColor(15, 23, 42);
    doc.text(fmtMoneyPdf(closingBal), 193.5, y + 6.4, { align: 'right' });
  }

  stampAuditFooters(doc, reportTitle);
  const slug = filterType.toLowerCase().replace(/\s+/g, '-');
  doc.save(`${slug}-report-${periodLabel.toLowerCase()}.pdf`);
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Single-Page A4 Completed Connection Handover & Confirmation Form PDF
 */
export function generateCompletedConnectionFormPdf(
  customer: Customer,
  distribution: ProductDistribution | null,
  catalog: MaterialCatalog,
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const completionDate =
    customer.completedAt || customer.connectionDate || customer.applicationDate;

  drawHeader(
    doc,
    'CONNECTION COMPLETION FORM',
    'Official Subscriber Handover & Material Copy',
    customer.workOrderId,
    formatDisplayDate(completionDate),
  );

  // 1. Customer Information Box
  let y = 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. CUSTOMER INFORMATION', 16, y);
  doc.setDrawColor(203, 213, 225);
  doc.line(16, y + 2, 194, y + 2);

  y += 6;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(16, y, 178, 28, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Customer Name:', 21, y + 7);
  doc.text('Mobile / WhatsApp:', 21, y + 14);
  doc.text('Address:', 21, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(customer.fullName, 56, y + 7);
  doc.text(
    customer.alternateNumber
      ? `${customer.whatsappNumber} / ${customer.alternateNumber}`
      : customer.whatsappNumber,
    56,
    y + 14,
  );
  doc.setFont('helvetica', 'normal');
  doc.text(customer.address.slice(0, 62), 56, y + 21);

  doc.setTextColor(100, 116, 139);
  doc.text('Work Order:', 132, y + 7);
  doc.text('Applied Date:', 132, y + 14);
  doc.text('Reference:', 132, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(customer.workOrderId, 158, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDisplayDate(customer.applicationDate), 158, y + 14);
  doc.text((customer.reference || 'Direct').slice(0, 20), 158, y + 21);

  // 2. Package & Billing Details
  y += 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. PACKAGE & BILLING DETAILS', 16, y);
  doc.setDrawColor(203, 213, 225);
  doc.line(16, y + 2, 194, y + 2);

  y += 6;
  const totalInitial =
    customer.monthlyBill * customer.billingMonths + customer.serviceCharge;
  const cols = [
    { label: 'SELECTED PACKAGE', value: customer.packageName, sub: `${customer.speedMbps} Mbps` },
    { label: 'MONTHLY BILL', value: fmtMoneyPdf(customer.monthlyBill), sub: `${customer.billingMonths} Month Cycle` },
    { label: 'SERVICE CHARGE', value: fmtMoneyPdf(customer.serviceCharge), sub: 'One-Time / Non-Refundable' },
    { label: 'TOTAL PAYABLE', value: fmtMoneyPdf(totalInitial), sub: 'Bill + One-Time Charge' },
  ];
  const cardW = 43;
  cols.forEach((col, i) => {
    const cx = 16 + i * 45;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, y, cardW, 20, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(col.label, cx + 3, y + 5.5);
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(col.value, cx + 3, y + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(col.sub, cx + 3, y + 17);
  });

  // 3. Installed Product & Material Details
  y += 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('3. INSTALLED PRODUCT & MATERIAL DETAILS', 16, y);
  doc.setDrawColor(203, 213, 225);
  doc.line(16, y + 2, 194, y + 2);

  y += 6;
  doc.setFillColor(15, 23, 42);
  doc.rect(16, y, 178, 8.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('#', 20, y + 5.5);
  doc.text('PRODUCT / MATERIAL ITEM', 29, y + 5.5);
  doc.text('SPECIFICATION / READING', 102, y + 5.5);
  doc.text('QTY / LENGTH', 190, y + 5.5, { align: 'right' });
  y += 8.5;

  const productLines: Array<{ name: string; spec: string; qty: string }> = [];
  if (distribution) {
    if (distribution.fiberMeters > 0) {
      productLines.push({
        name: distribution.fiberTypeName || 'Optical Fiber Cable',
        spec:
          distribution.startReading != null && distribution.endReading != null
            ? `Reading: ${distribution.startReading}m - ${distribution.endReading}m`
            : 'Optical Fiber Drop Cable',
        qty: `${distribution.fiberMeters} Meter`,
      });
    }
    if (distribution.tjQty > 0 && distribution.tjName !== 'None') {
      productLines.push({
        name: distribution.tjName,
        spec: 'Fiber Termination / Junction Box',
        qty: `${distribution.tjQty} Pcs`,
      });
    }
    if (distribution.patchCordQty > 0 && distribution.patchCordName !== 'None') {
      productLines.push({
        name: distribution.patchCordName,
        spec: 'Optical Patch Cord',
        qty: `${distribution.patchCordQty} Pcs`,
      });
    }
  } else if (customer.preAssignedMaterials) {
    const pre = customer.preAssignedMaterials;
    const f = catalog.fiberOptions.find((x) => x.id === pre.fiberTypeId);
    const t = catalog.tjOptions.find((x) => x.id === pre.tjTypeId);
    const p = catalog.patchCordOptions.find((x) => x.id === pre.patchCordTypeId);
    const meters =
      pre.startReading != null && pre.endReading != null && pre.endReading >= pre.startReading
        ? pre.endReading - pre.startReading
        : pre.fiberMeters;
    if (meters > 0 && f) {
      productLines.push({
        name: f.name,
        spec:
          pre.startReading != null && pre.endReading != null
            ? `Reading: ${pre.startReading}m - ${pre.endReading}m`
            : 'Optical Fiber Drop Cable',
        qty: `${meters} Meter`,
      });
    }
    if (pre.tjQty > 0 && t && t.id !== 'none') {
      productLines.push({ name: t.name, spec: 'Fiber Termination / Junction Box', qty: `${pre.tjQty} Pcs` });
    }
    if (pre.patchCordQty > 0 && p && p.id !== 'none') {
      productLines.push({ name: p.name, spec: 'Optical Patch Cord', qty: `${pre.patchCordQty} Pcs` });
    }
  }

  if (productLines.length === 0) {
    doc.setDrawColor(226, 232, 240);
    doc.rect(16, y, 178, 10, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Standard optical fiber connection completed (no extra itemized material logged).',
      20,
      y + 6.5,
    );
    y += 10;
  } else {
    productLines.forEach((line, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(16, y, 178, 9, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(16, y + 9, 194, y + 9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(String(idx + 1), 20, y + 6);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(line.name, 29, y + 6);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(line.spec, 102, y + 6);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(line.qty, 190, y + 6, { align: 'right' });
      y += 9;
    });
  }

  // 4. Terms & Conditions Box (Strict One-Time Non-Refundable Service Charge)
  y += 12;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(16, y, 178, 42, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('4. TERMS & CONDITIONS (SERVICE CHARGE POLICY)', 21, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const clause1 = doc.splitTextToSize(
    '1. Any Service Charge paid by the customer at the time of taking the connection is strictly NON-REFUNDABLE. This Service Charge is a ONE-TIME installation and connection setup fee.',
    168,
  );
  doc.text(clause1, 21, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  const clause2 = doc.splitTextToSize(
    '2. All installed optical fiber cable, TJ box, and patch cord materials listed above have been verified and handed over in working condition.',
    168,
  );
  doc.text(clause2, 21, y + 25);

  doc.text(
    '3. Uninterrupted internet service continues subject to regular monthly package bill payment.',
    21,
    y + 35,
  );

  // 5. Signatures (3-column bottom block on Page 1)
  doc.setDrawColor(148, 163, 184);
  doc.line(18, 260, 68, 260);
  doc.line(80, 260, 130, 260);
  doc.line(142, 260, 192, 260);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Customer Signature & Date', 43, 266, { align: 'center' });
  doc.text('Field Technician Signature', 105, 266, { align: 'center' });
  doc.text('Authorized Authority', 167, 266, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `SpeedNet Rupsha · Official Completed Connection Form · ${customer.workOrderId}`,
    105,
    286,
    { align: 'center' },
  );

  doc.save(`SpeedNet-Completed-Connection-${customer.workOrderId}.pdf`);
}

