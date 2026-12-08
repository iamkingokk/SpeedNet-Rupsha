import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCostLedgerMetrics,
  calculateCustomerOverviewMetrics,
  calculateExpenseAuditFlow,
  calculateExpenseSummary,
  calculateFiberMeters,
  calculateLiveFundBalances,
  calculateLoanSummary,
  calculateProductDistributionCosts,
  calculateRegistrationBill,
  filterExpensesByPeriod,
  formatExpenseFundingLabel,
  formatUnitPrice,
  hasPreAssignedMaterials,
} from './calculations';
import type {
  BusinessLoan,
  Customer,
  ExpenseEntry,
  FundDeposit,
  MaterialCatalog,
  ProductDistribution,
  ServiceChargeTransfer,
} from '../types/isp';

const testCatalog: MaterialCatalog = {
  fiberOptions: [
    { id: 'fiber-2c', name: '2-Core Drop Fiber', ratePerMeter: 12 },
    { id: 'fiber-4c', name: '4-Core Optical Fiber', ratePerMeter: 18 },
  ],
  tjOptions: [
    { id: 'none', name: 'None', unitPrice: 0 },
    { id: 'tj-2c', name: '2-Core TJ Box', unitPrice: 180 },
    { id: 'tj-4c', name: '4-Core TJ Box', unitPrice: 260 },
  ],
  patchCordOptions: [
    { id: 'none', name: 'None', unitPrice: 0 },
    { id: 'pc-sc-upc', name: 'SC-UPC Patch Cord', unitPrice: 120 },
  ],
};

test('calculateRegistrationBill computes monthly total and grand total accurately', () => {
  const bill = calculateRegistrationBill(525, 2, 1200);
  assert.equal(bill.packageTotal, 1050);
  assert.equal(bill.serviceCharge, 1200);
  assert.equal(bill.grandTotal, 2250);

  const waived = calculateRegistrationBill(630, 1, 0);
  assert.equal(waived.grandTotal, 630);
});

test('calculateFiberMeters prefers start/end delta when valid and falls back to direct meters', () => {
  assert.equal(calculateFiberMeters(50, 1415, 1475), 60);
  assert.equal(calculateFiberMeters(85, null, null), 85);
  assert.equal(calculateFiberMeters(45, 1500, 1400), 45);
});

test('hasPreAssignedMaterials detects whether registration form included Fiber, TJ, or Patch Cord', () => {
  assert.equal(hasPreAssignedMaterials(null), false);
  assert.equal(
    hasPreAssignedMaterials({
      fiberTypeId: 'fiber-2c',
      fiberMeters: 0,
      tjTypeId: 'none',
      tjQty: 0,
      patchCordTypeId: 'none',
      patchCordQty: 0,
    }),
    false,
  );
  assert.equal(
    hasPreAssignedMaterials({
      fiberTypeId: 'fiber-2c',
      fiberMeters: 65,
      tjTypeId: 'none',
      tjQty: 0,
      patchCordTypeId: 'none',
      patchCordQty: 0,
    }),
    true,
  );
});

test('calculateProductDistributionCosts calculates profit and loss accurately', () => {
  // Profit case: 60m * 12 = 720, TJ 180, Patch 120 => total 1020, service 1200 => +180 profit
  const profitCase = calculateProductDistributionCosts(
    {
      fiberTypeId: 'fiber-2c',
      fiberMeters: 60,
      tjTypeId: 'tj-2c',
      tjQty: 1,
      patchCordTypeId: 'pc-sc-upc',
      patchCordQty: 1,
      serviceChargeCollected: 1200,
    },
    testCatalog,
  );
  assert.equal(profitCase.cableCost, 720);
  assert.equal(profitCase.accessoriesCost, 300);
  assert.equal(profitCase.totalMaterialCost, 1020);
  assert.equal(profitCase.netProfitLoss, 180);
  assert.equal(profitCase.isProfit, true);

  // Loss case: 120m * 12 = 1440, TJ 260, Patch 120 => total 1820, service 1200 => -620 loss
  const lossCase = calculateProductDistributionCosts(
    {
      fiberTypeId: 'fiber-2c',
      fiberMeters: 120,
      tjTypeId: 'tj-4c',
      tjQty: 1,
      patchCordTypeId: 'pc-sc-upc',
      patchCordQty: 1,
      serviceChargeCollected: 1200,
    },
    testCatalog,
  );
  assert.equal(lossCase.totalMaterialCost, 1820);
  assert.equal(lossCase.netProfitLoss, -620);
  assert.equal(lossCase.isProfit, false);
});

test('calculateCostLedgerMetrics aggregates deficit, surplus, and recovery ratio', () => {
  const dists: ProductDistribution[] = [
    {
      id: 'd1',
      customerId: 'c1',
      workOrderId: 'WO-1001',
      customerName: 'A',
      customerPhone: '017',
      customerAddress: 'Addr',
      packageName: 'Super 50 Mbps',
      fiberTypeId: 'fiber-2c',
      fiberTypeName: '2-Core Drop Fiber',
      fiberRatePerMeter: 12,
      fiberMeters: 50,
      patchCordTypeId: 'pc-sc-upc',
      patchCordName: 'SC-UPC',
      patchCordQty: 1,
      patchCordUnitCost: 120,
      tjTypeId: 'tj-2c',
      tjName: '2-Core TJ',
      tjQty: 1,
      tjUnitCost: 180,
      cableCost: 600,
      accessoriesCost: 300,
      totalMaterialCost: 900,
      serviceChargeCollected: 1200,
      netProfitLoss: 300,
      distributedAt: '2026-11-26',
      source: 'auto',
    },
    {
      id: 'd2',
      customerId: 'c2',
      workOrderId: 'WO-1002',
      customerName: 'B',
      customerPhone: '018',
      customerAddress: 'Addr 2',
      packageName: 'Hyper 80 Mbps',
      fiberTypeId: 'fiber-2c',
      fiberTypeName: '2-Core Drop Fiber',
      fiberRatePerMeter: 12,
      fiberMeters: 100,
      patchCordTypeId: 'pc-sc-upc',
      patchCordName: 'SC-UPC',
      patchCordQty: 1,
      patchCordUnitCost: 120,
      tjTypeId: 'tj-2c',
      tjName: '2-Core TJ',
      tjQty: 1,
      tjUnitCost: 180,
      cableCost: 1200,
      accessoriesCost: 300,
      totalMaterialCost: 1500,
      serviceChargeCollected: 1200,
      netProfitLoss: -300,
      distributedAt: '2026-11-26',
      source: 'manual',
    },
  ];
  const metrics = calculateCostLedgerMetrics(dists);
  assert.equal(metrics.totalFiberUsed, 150);
  assert.equal(metrics.grossMaterialCost, 2400);
  assert.equal(metrics.serviceFeeCollected, 2400);
  assert.equal(metrics.unrecoveredDeficit, 300);
  assert.equal(metrics.netBalance, 0);
  assert.equal(metrics.recoveryRatio, 100);
  assert.equal(metrics.settledCount, 1);
  assert.equal(metrics.deficitCount, 1);
});

test('filterExpensesByPeriod and calculateExpenseSummary handle Daily, Monthly, Yearly and exclude Pending/Rejected from disbursed totals', () => {
  const expenses: ExpenseEntry[] = [
    {
      id: 'e1',
      date: '2026-11-26',
      type: 'Daily',
      category: 'Technician Fuel',
      description: 'Bike fuel',
      amount: 450,
      status: 'Distributed',
      fundingSource: 'Service Charge Pool',
      paymentMethod: 'Cash',
    },
    {
      id: 'e2',
      date: '2026-11-10',
      type: 'Product',
      category: 'Fiber Cable Roll',
      description: '1km roll',
      amount: 9500,
      status: 'Distributed',
      fundingSource: 'Business Cash',
      paymentMethod: 'Bank Transfer',
    },
    {
      id: 'e3',
      date: '2026-06-15',
      type: 'Daily',
      category: 'Office Rent',
      description: 'June rent',
      amount: 8000,
      status: 'Distributed',
      fundingSource: 'Business Cash',
      paymentMethod: 'Bank Transfer',
    },
    {
      id: 'e4',
      date: '2026-11-26',
      type: 'Daily',
      category: 'Technician Fuel',
      description: 'Pending staff request',
      amount: 600,
      status: 'Pending',
      fundingSource: null,
      paymentMethod: 'Cash',
    },
    {
      id: 'e5',
      date: '2026-11-26',
      type: 'Product',
      category: 'Patch Cord',
      description: 'Rejected duplicate request',
      amount: 300,
      status: 'Rejected',
      fundingSource: null,
      paymentMethod: 'bKash',
    },
  ];

  assert.equal(filterExpensesByPeriod(expenses, 'Daily', '2026-11-26').length, 3);
  assert.equal(filterExpensesByPeriod(expenses, 'Monthly', '2026-11-26').length, 4);
  assert.equal(filterExpensesByPeriod(expenses, 'Yearly', '2026-11-26').length, 5);

  const summary = calculateExpenseSummary(expenses);
  assert.equal(summary.totalAmount, 17950);
  assert.equal(summary.productTotal, 9500);
  assert.equal(summary.dailyTotal, 8450);
  assert.equal(summary.serviceChargeFunded, 450);
  assert.equal(summary.distributedCount, 3);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.pendingAmount, 600);
});

test('calculateLoanSummary tracks loan taken, principal cleared, custom monthly extra paid, and remaining', () => {
  const loans: BusinessLoan[] = [
    {
      id: 'l1',
      lenderName: 'BRAC Bank SME',
      purpose: 'OLT & Fiber Expansion',
      principalAmount: 200000,
      monthlyExtraAmount: 1000,
      startDate: '2026-01-10',
      repayments: [
        {
          id: 'r1',
          date: '2026-02-10',
          principalPaid: 25000,
          extraPaid: 1000,
          paymentMethod: 'Bank Transfer',
        },
        {
          id: 'r2',
          date: '2026-03-10',
          principalPaid: 25000,
          extraPaid: 1000,
          paymentMethod: 'Bank Transfer',
        },
      ],
    },
  ];
  const summary = calculateLoanSummary(loans);
  assert.equal(summary.totalLoanTaken, 200000);
  assert.equal(summary.totalPrincipalPaid, 50000);
  assert.equal(summary.totalExtraPaid, 2000);
  assert.equal(summary.totalMonthlyExtraCommitment, 1000);
  assert.equal(summary.remainingPrincipal, 150000);
  assert.equal(summary.repaymentPercent, 25);
});

test('calculateExpenseAuditFlow reconciles service charge inflow against daily expense outflows', () => {
  const customers: Customer[] = [
    {
      id: 'c1',
      workOrderId: 'WO-1001',
      fullName: 'Rahim',
      whatsappNumber: '01711111111',
      address: 'Rupsha',
      packageId: 'super-50',
      packageName: 'Super 50 Mbps',
      speedMbps: 50,
      monthlyBill: 525,
      billingMonths: 1,
      connectionDate: '2026-11-26',
      applicationDate: '2026-11-25',
      serviceCharge: 1200,
      status: 'Completed',
      completedAt: '2026-11-26',
    },
  ];
  const distributions: ProductDistribution[] = [
    {
      id: 'd1',
      customerId: 'c1',
      workOrderId: 'WO-1001',
      customerName: 'Rahim',
      customerPhone: '01711111111',
      customerAddress: 'Rupsha',
      packageName: 'Super 50 Mbps',
      fiberTypeId: 'fiber-2c',
      fiberTypeName: '2-Core Drop Fiber',
      fiberRatePerMeter: 12,
      fiberMeters: 50,
      patchCordTypeId: 'none',
      patchCordName: 'None',
      patchCordQty: 0,
      patchCordUnitCost: 0,
      tjTypeId: 'none',
      tjName: 'None',
      tjQty: 0,
      tjUnitCost: 0,
      cableCost: 600,
      accessoriesCost: 0,
      totalMaterialCost: 600,
      serviceChargeCollected: 1200,
      netProfitLoss: 600,
      distributedAt: '2026-11-26',
      source: 'manual',
    },
  ];
  const expenses: ExpenseEntry[] = [
    {
      id: 'e1',
      date: '2026-11-26',
      type: 'Daily',
      category: 'Technician Transport',
      description: 'Field visit',
      amount: 350,
      status: 'Distributed',
      fundingSource: 'Service Charge Pool',
      paymentMethod: 'Cash',
    },
    {
      id: 'e-prod-sc',
      date: '2026-11-26',
      type: 'Product',
      category: 'Patch Cord & Connectors',
      description: 'SC-UPC cords from SC pool',
      amount: 200,
      status: 'Distributed',
      fundingSource: 'Service Charge Pool',
      paymentMethod: 'Cash',
    },
    {
      id: 'e-prod-cash',
      date: '2026-11-26',
      type: 'Product',
      category: 'Fiber Cable Roll',
      description: '2km drop roll from Business Cash',
      amount: 14000,
      status: 'Distributed',
      fundingSource: 'Business Cash',
      paymentMethod: 'Bank Transfer',
    },
    {
      id: 'e-pending',
      date: '2026-11-26',
      type: 'Daily',
      category: 'Staff Snacks & Tea',
      description: 'Awaiting funding source approval',
      amount: 400,
      status: 'Pending',
      fundingSource: null,
      paymentMethod: 'Cash',
    },
  ];
  const transfers: ServiceChargeTransfer[] = [
    {
      id: 't1',
      date: '2026-11-26',
      amount: 250,
      destination: 'Daily Expense',
      category: 'Staff Snacks & Tea',
      description: 'Provided from service charge cash',
    },
  ];

  const audit = calculateExpenseAuditFlow(
    customers,
    distributions,
    expenses,
    transfers,
    'Monthly',
    '2026-11-26',
  );
  assert.equal(audit.totalServiceChargeReceived, 1200);
  assert.equal(audit.providedToDailyExpense, 600);
  assert.equal(audit.providedToProductExpense, 200);
  assert.equal(audit.totalProductExpensesAllSources, 14200);
  assert.equal(audit.remainingServiceChargeBalance, 400);
  assert.equal(audit.pendingExpensesCount, 1);
  assert.equal(audit.pendingExpensesTotal, 400);
  assert.equal(audit.hasProvidedToDaily, true);
  // Ledger includes inflow (1) + SC daily (1) + SC product (1) + Business Cash product (1) + transfer (1) = 5
  assert.equal(audit.ledger.length, 5);
  const productLogsTotal = audit.ledger
    .filter((row) => row.sourceType === 'Product Expense')
    .reduce((sum, row) => sum + row.amount, 0);
  assert.equal(productLogsTotal, 14200);
  // Chronological statement: last item has final SC Pool running balance 400
  assert.equal(audit.ledger[audit.ledger.length - 1].runningBalance, 400);
  // Service Charge Statement excludes Business Cash expenses (only 4 SC movements)
  assert.equal(audit.serviceChargeStatement.length, 4);
  assert.equal(audit.closingServiceChargeBalance, 400);

  const overview = calculateCustomerOverviewMetrics(customers, '2026-11-26');
  assert.equal(overview.completedCount, 1);
  assert.equal(overview.todaysCompleted, 1);
  assert.equal(overview.fulfillmentPercent, 100);
});

test('calculateExpenseAuditFlow produces step-by-step chronological statement (1500 -> -1250 = 250 -> -50 = 200) and carries forward opening balance', () => {
  const customers: Customer[] = [
    {
      id: 'c-stmt',
      workOrderId: 'WO-2001',
      fullName: 'Karim',
      whatsappNumber: '01722222222',
      address: 'Rupsha',
      packageId: 'super-50',
      packageName: 'Super 50 Mbps',
      speedMbps: 50,
      monthlyBill: 525,
      billingMonths: 1,
      connectionDate: '2026-11-20',
      applicationDate: '2026-11-19',
      serviceCharge: 1500,
      status: 'Completed',
      completedAt: '2026-11-20',
    },
  ];
  const expenses: ExpenseEntry[] = [
    {
      id: 'exp-1',
      date: '2026-11-21',
      type: 'Daily',
      category: 'Technician Fuel',
      description: 'Fuel & maintenance',
      amount: 1250,
      status: 'Distributed',
      fundingSource: 'Service Charge Pool',
      paymentMethod: 'Cash',
    },
    {
      id: 'exp-2',
      date: '2026-11-22',
      type: 'Daily',
      category: 'Staff Snacks & Tea',
      description: 'Tea & snacks',
      amount: 50,
      status: 'Distributed',
      fundingSource: 'Service Charge Pool',
      paymentMethod: 'Cash',
    },
  ];

  // Full chronological statement
  const allAudit = calculateExpenseAuditFlow(customers, [], expenses, [], 'All', '');
  assert.equal(allAudit.serviceChargeStatement.length, 3);
  assert.equal(allAudit.serviceChargeStatement[0].amount, 1500);
  assert.equal(allAudit.serviceChargeStatement[0].previousBalance, 0);
  assert.equal(allAudit.serviceChargeStatement[0].runningBalance, 1500);

  assert.equal(allAudit.serviceChargeStatement[1].amount, 1250);
  assert.equal(allAudit.serviceChargeStatement[1].previousBalance, 1500);
  assert.equal(allAudit.serviceChargeStatement[1].runningBalance, 250);

  assert.equal(allAudit.serviceChargeStatement[2].amount, 50);
  assert.equal(allAudit.serviceChargeStatement[2].previousBalance, 250);
  assert.equal(allAudit.serviceChargeStatement[2].runningBalance, 200);
  assert.equal(allAudit.closingServiceChargeBalance, 200);

  // Daily filter on 2026-11-22 should carry forward Opening Balance 250 -> -50 = 200
  const dayAudit = calculateExpenseAuditFlow(
    customers,
    [],
    expenses,
    [],
    'Daily',
    '2026-11-22',
  );
  assert.equal(dayAudit.openingServiceChargeBalance, 250);
  assert.equal(dayAudit.serviceChargeStatement.length, 1);
  assert.equal(dayAudit.serviceChargeStatement[0].previousBalance, 250);
  assert.equal(dayAudit.serviceChargeStatement[0].runningBalance, 200);
  assert.equal(dayAudit.closingServiceChargeBalance, 200);
});

test('calculateExpenseAuditFlow tracks Office Fund, Employee Pocket Due breakdown, Person name, and Fund From labels', () => {
  const expenses: ExpenseEntry[] = [
    {
      id: 'exp-pocket-1',
      date: '2026-11-25',
      type: 'Daily',
      category: 'Technician Fuel',
      description: 'Urgent field fuel paid from pocket',
      amount: 800,
      status: 'Distributed',
      fundingSource: 'Employee Pocket',
      paymentMethod: 'Cash',
      submittedBy: 'Tanvir Ahmed',
      fundedByEmployeeId: 'emp-tanvir',
      fundedByName: 'Tanvir Ahmed',
    },
    {
      id: 'exp-pocket-2',
      date: '2026-11-26',
      type: 'Product',
      category: 'Patch Cord & Connectors',
      description: 'Emergency SC-UPC cords',
      amount: 450,
      status: 'Distributed',
      fundingSource: 'Employee Pocket',
      paymentMethod: 'bKash',
      submittedBy: 'Sajib Sheikh',
      fundedByEmployeeId: 'emp-tanvir',
      fundedByName: 'Tanvir Ahmed',
    },
    {
      id: 'exp-office-1',
      date: '2026-11-26',
      type: 'Daily',
      category: 'Office Electricity & Utility',
      description: 'Monthly office electric bill',
      amount: 3200,
      status: 'Distributed',
      fundingSource: 'Office Fund',
      paymentMethod: 'Bank Transfer',
      submittedBy: 'Abu Bakkar',
    },
    {
      id: 'exp-legacy-cash',
      date: '2026-11-26',
      type: 'Product',
      category: 'TJ Box & Splitter',
      description: 'Legacy Business Cash stock purchase',
      amount: 1800,
      status: 'Distributed',
      fundingSource: 'Business Cash',
      paymentMethod: 'Cash',
      submittedBy: 'Rakibul Islam',
    },
  ];

  const audit = calculateExpenseAuditFlow(
    [],
    [],
    expenses,
    [],
    'Monthly',
    '2026-11-26',
  );

  // Office Fund includes both explicit 'Office Fund' and legacy 'Business Cash'
  assert.equal(audit.totalFromOfficeFund, 5000);
  assert.equal(audit.totalFromEmployeePocket, 1250);
  assert.equal(audit.totalFromLoanFund, 0);
  assert.equal(audit.employeePocketBreakdown.length, 1);
  assert.equal(audit.employeePocketBreakdown[0].name, 'Tanvir Ahmed');
  assert.equal(audit.employeePocketBreakdown[0].total, 1250);
  assert.equal(audit.employeePocketBreakdown[0].count, 2);

  const pocketRow = audit.ledger.find((r) => r.id === 'out-exp-exp-pocket-2');
  assert.ok(pocketRow);
  assert.equal(pocketRow.personName, 'Tanvir Ahmed');
  assert.equal(pocketRow.fundedByName, 'Tanvir Ahmed');
  assert.equal(pocketRow.fundFromLabel, 'Employee Pocket — Tanvir Ahmed (Due)');
  assert.equal(pocketRow.subtitle.includes('Staff: Sajib Sheikh'), true);

  const officeRow = audit.ledger.find((r) => r.id === 'out-exp-exp-office-1');
  assert.ok(officeRow);
  assert.equal(officeRow.personName, 'Abu Bakkar');
  assert.equal(officeRow.fundFromLabel, 'Office Fund');

  const legacyRow = audit.ledger.find((r) => r.id === 'out-exp-exp-legacy-cash');
  assert.ok(legacyRow);
  assert.equal(legacyRow.personName, 'Rakibul Islam');
  assert.equal(legacyRow.fundFromLabel, 'Office Fund');
});

test('calculateLoanSummary tracks Employee Pocket Due totals separately alongside Business Loans', () => {
  const loans: BusinessLoan[] = [
    {
      id: 'loan-bank-1',
      loanType: 'Business Loan',
      lenderName: 'BRAC Bank SME',
      purpose: 'OLT Expansion',
      principalAmount: 100000,
      monthlyExtraAmount: 1000,
      startDate: '2026-01-10',
      repayments: [
        {
          id: 'r1',
          date: '2026-02-10',
          principalPaid: 20000,
          extraPaid: 1000,
          paymentMethod: 'Bank Transfer',
        },
      ],
    },
    {
      id: 'loan-pocket-emp-1',
      loanType: 'Employee Pocket Due',
      employeeId: 'emp-tanvir',
      lenderName: 'Tanvir Ahmed',
      purpose: 'Employee Pocket Expense Due (কর্মচারীর পকেট থেকে খরচ — টাকা পাবে)',
      principalAmount: 1250,
      monthlyExtraAmount: 0,
      startDate: '2026-11-25',
      repayments: [
        {
          id: 'r2',
          date: '2026-11-26',
          principalPaid: 500,
          extraPaid: 0,
          paymentMethod: 'Cash',
        },
      ],
      pocketAdvances: [
        {
          id: 'adv-1',
          expenseId: 'exp-pocket-1',
          date: '2026-11-25',
          category: 'Technician Fuel',
          description: 'Urgent field fuel',
          amount: 800,
        },
        {
          id: 'adv-2',
          expenseId: 'exp-pocket-2',
          date: '2026-11-26',
          category: 'Patch Cord & Connectors',
          description: 'Emergency SC-UPC cords',
          amount: 450,
        },
      ],
    },
  ];

  const summary = calculateLoanSummary(loans);
  assert.equal(summary.totalLoanTaken, 101250);
  assert.equal(summary.totalPrincipalPaid, 20500);
  assert.equal(summary.remainingPrincipal, 80750);
  assert.equal(summary.totalEmployeePocketDue, 1250);
  assert.equal(summary.employeePocketPaid, 500);
  assert.equal(summary.employeePocketRemaining, 750);
});

test('calculateLiveFundBalances & calculateExpenseAuditFlow track Office Fund, Loan Fund, and SC Pool deposits, deductions, and carry-forward statements', () => {
  const fundDeposits: FundDeposit[] = [
    {
      id: 'fd-office-1',
      date: '2026-10-20',
      fundType: 'Office Fund',
      amount: 20000,
      addedBy: 'Abu Bakkar',
      paymentMethod: 'Bank Transfer',
      description: 'October office fund allocation',
    },
    {
      id: 'fd-office-2',
      date: '2026-11-10',
      fundType: 'Office Fund',
      amount: 10000,
      addedBy: 'Abu Bakkar',
      paymentMethod: 'Cash',
      description: 'November top-up',
    },
    {
      id: 'fd-loan-1',
      date: '2026-10-15',
      fundType: 'Loan Fund',
      amount: 15000,
      addedBy: 'Abu Bakkar',
      paymentMethod: 'Bank Transfer',
      description: 'BRAC Bank SME loan disbursement',
    },
    {
      id: 'fd-sc-1',
      date: '2026-11-01',
      fundType: 'Service Charge Pool',
      amount: 1500,
      addedBy: 'Abu Bakkar',
      paymentMethod: 'Cash',
      description: 'Opening service charge pool balance',
    },
  ];

  const expenses: ExpenseEntry[] = [
    {
      id: 'e-oct-office',
      date: '2026-10-25',
      type: 'Daily',
      category: 'Office Rent',
      description: 'October office rent',
      amount: 8000,
      status: 'Distributed',
      fundingSource: 'Office Fund',
      paymentMethod: 'Bank Transfer',
      submittedBy: 'Abu Bakkar',
    },
    {
      id: 'e-nov-office',
      date: '2026-11-15',
      type: 'Product',
      category: 'Fiber Cable Roll',
      description: 'November fiber purchase',
      amount: 7000,
      status: 'Distributed',
      fundingSource: 'Business Cash', // legacy maps to Office Fund
      paymentMethod: 'Cash',
      submittedBy: 'Rakibul Islam',
    },
    {
      id: 'e-nov-loan',
      date: '2026-11-12',
      type: 'Product',
      category: 'OLT / Switch / Router',
      description: 'Distribution switch',
      amount: 15000,
      status: 'Distributed',
      fundingSource: 'Loan Fund',
      paymentMethod: 'Bank Transfer',
      submittedBy: 'Abu Bakkar',
    },
    {
      id: 'e-nov-sc',
      date: '2026-11-18',
      type: 'Daily',
      category: 'Technician Fuel',
      description: 'Field fuel',
      amount: 500,
      status: 'Distributed',
      fundingSource: 'Service Charge Pool',
      paymentMethod: 'Cash',
      submittedBy: 'Tanvir Ahmed',
    },
  ];

  const live = calculateLiveFundBalances([], [], expenses, [], fundDeposits);
  assert.equal(live.serviceCharge.totalAdded, 1500);
  assert.equal(live.serviceCharge.totalDeducted, 500);
  assert.equal(live.serviceCharge.balance, 1000);

  assert.equal(live.officeFund.totalAdded, 30000);
  assert.equal(live.officeFund.totalDeducted, 15000);
  assert.equal(live.officeFund.balance, 15000);

  // Loan Fund fully depleted to 0 (should hide from dropdowns)
  assert.equal(live.loanFund.totalAdded, 15000);
  assert.equal(live.loanFund.totalDeducted, 15000);
  assert.equal(live.loanFund.balance, 0);
  assert.equal(live.totalAvailableLiquidity, 16000);

  // Monthly Nov 2026 statement should carry forward October Office Fund balance (20000 - 8000 = 12000)
  const novAudit = calculateExpenseAuditFlow(
    [],
    [],
    expenses,
    [],
    'Monthly',
    '2026-11-26',
    '',
    '',
    fundDeposits,
  );
  assert.equal(novAudit.openingOfficeFundBalance, 12000);
  assert.equal(novAudit.totalOfficeFundAdded, 10000);
  assert.equal(novAudit.totalFromOfficeFund, 7000);
  assert.equal(novAudit.closingOfficeFundBalance, 15000);
  assert.equal(novAudit.officeFundStatement.length, 2);
  assert.equal(novAudit.officeFundStatement[0].previousBalance, 12000);
  assert.equal(novAudit.officeFundStatement[0].runningBalance, 22000);
  assert.equal(novAudit.officeFundStatement[1].previousBalance, 22000);
  assert.equal(novAudit.officeFundStatement[1].runningBalance, 15000);

  // Monthly Nov 2026 Loan Fund statement should carry forward 15000 -> -15000 = 0
  assert.equal(novAudit.openingLoanFundBalance, 15000);
  assert.equal(novAudit.totalLoanFundAdded, 0);
  assert.equal(novAudit.totalFromLoanFund, 15000);
  assert.equal(novAudit.closingLoanFundBalance, 0);
  assert.equal(novAudit.loanFundStatement.length, 1);
  assert.equal(novAudit.loanFundStatement[0].previousBalance, 15000);
  assert.equal(novAudit.loanFundStatement[0].runningBalance, 0);
});

test('Business Loan linked fund deposits update Loan Fund remaining balance and show source loan in statement', () => {
  const fundDeposits: FundDeposit[] = [
    {
      id: 'fund-loan-1',
      date: '2026-11-10',
      fundType: 'Loan Fund',
      amount: 50000,
      addedBy: 'Abu Bakkar',
      paymentMethod: 'Bank Transfer',
      reference: 'LOAN-401',
      description: 'Business Loan Added — BRAC Bank SME Finance',
      linkedLoanId: 'loan-401',
      sourceLoanName: 'BRAC Bank SME Finance',
    },
    {
      id: 'fund-loan-2',
      date: '2026-11-20',
      fundType: 'Loan Fund',
      amount: 20000,
      addedBy: 'Abu Bakkar',
      paymentMethod: 'bKash',
      description: 'Capital transfer from M. Karim',
      linkedLoanId: 'loan-402',
      sourceLoanName: 'Local Business Partner (M. Karim)',
    },
  ];
  const expenses: ExpenseEntry[] = [
    {
      id: 'exp-ln-1',
      date: '2026-11-15',
      type: 'Product',
      category: 'OLT / Switch / Router',
      description: 'Core OLT purchase',
      amount: 32000,
      status: 'Distributed',
      fundingSource: 'Loan Fund',
      paymentMethod: 'Bank Transfer',
      submittedBy: 'Rakibul Islam',
    },
  ];

  const live = calculateLiveFundBalances([], [], expenses, [], fundDeposits);
  assert.equal(live.loanFund.totalAdded, 70000);
  assert.equal(live.loanFund.totalDeducted, 32000);
  assert.equal(live.loanFund.balance, 38000);

  const audit = calculateExpenseAuditFlow(
    [],
    [],
    expenses,
    [],
    'All',
    '',
    '',
    '',
    fundDeposits,
  );
  assert.equal(audit.loanFundStatement.length, 3);
  assert.equal(audit.loanFundStatement[0].runningBalance, 50000);
  assert.match(audit.loanFundStatement[0].subtitle, /From Business Loan: BRAC Bank SME Finance/);
  assert.equal(audit.loanFundStatement[1].runningBalance, 18000);
  assert.equal(audit.loanFundStatement[2].runningBalance, 38000);
  assert.match(audit.loanFundStatement[2].subtitle, /From Business Loan: Local Business Partner \(M\. Karim\)/);
  assert.equal(audit.closingLoanFundBalance, 38000);
});

test('Split payment expense deducts accurately across Service Charge Pool, Office Fund, and Employee Pocket in balances and audit statements', () => {
  const fundDeposits: FundDeposit[] = [
    {
      id: 'dep-sc-1',
      date: '2026-11-01',
      fundType: 'Service Charge Pool',
      amount: 1000,
      addedBy: 'Admin',
      paymentMethod: 'Cash',
      description: 'Opening SC Pool',
    },
    {
      id: 'dep-of-1',
      date: '2026-11-01',
      fundType: 'Office Fund',
      amount: 5000,
      addedBy: 'Admin',
      paymentMethod: 'Cash',
      description: 'Opening Office Fund',
    },
  ];

  const splitExpense: ExpenseEntry = {
    id: 'exp-split-1',
    requestId: 'EXP-261300',
    date: '2026-11-12',
    type: 'Daily',
    category: 'Technician Fuel & Transport',
    description: 'Emergency fiber repair team transport',
    amount: 1000,
    status: 'Distributed',
    fundingSource: 'Service Charge Pool',
    fundingSplits: [
      { source: 'Service Charge Pool', amount: 600, paymentMethod: 'Cash' },
      { source: 'Office Fund', amount: 300, paymentMethod: 'bKash' },
      {
        source: 'Employee Pocket',
        amount: 100,
        paymentMethod: 'Cash',
        fundedByEmployeeId: 'emp-2',
        fundedByName: 'Rakibul Islam',
      },
    ],
    paymentMethod: 'Cash',
    submittedBy: 'Rakibul Islam',
  };

  assert.equal(
    formatExpenseFundingLabel(splitExpense),
    'Split: Service Charge Pool ৳ 600 + Office Fund ৳ 300 + Pocket (Rakibul Islam) ৳ 100',
  );

  const live = calculateLiveFundBalances([], [], [splitExpense], [], fundDeposits);
  assert.equal(live.serviceCharge.totalDeducted, 600);
  assert.equal(live.serviceCharge.balance, 400);
  assert.equal(live.officeFund.totalDeducted, 300);
  assert.equal(live.officeFund.balance, 4700);

  const summary = calculateExpenseSummary([splitExpense]);
  assert.equal(summary.totalAmount, 1000);
  assert.equal(summary.serviceChargeFunded, 600);

  const audit = calculateExpenseAuditFlow(
    [],
    [],
    [splitExpense],
    [],
    'All',
    '',
    '',
    '',
    fundDeposits,
  );
  assert.equal(audit.providedToDailyExpense, 600);
  assert.equal(audit.totalFromOfficeFund, 300);
  assert.equal(audit.totalFromEmployeePocket, 100);
  assert.equal(audit.closingServiceChargeBalance, 400);
  assert.equal(audit.closingOfficeFundBalance, 4700);
  assert.equal(audit.serviceChargeStatement.length, 2);
  assert.equal(audit.serviceChargeStatement[1].runningBalance, 400);
  assert.equal(audit.officeFundStatement.length, 2);
  assert.equal(audit.officeFundStatement[1].runningBalance, 4700);
  assert.equal(audit.employeePocketBreakdown.length, 1);
  assert.equal(audit.employeePocketBreakdown[0].total, 100);
});

test('formatUnitPrice preserves decimal product prices like 14.70 and calculateProductDistributionCosts multiplies accurately', () => {
  assert.equal(formatUnitPrice(14.7), '৳ 14.70');
  assert.equal(formatUnitPrice(14.75), '৳ 14.75');
  assert.equal(formatUnitPrice(12), '৳ 12');

  const decimalCatalog: MaterialCatalog = {
    fiberOptions: [{ id: 'fiber-dec', name: '2-Core Drop Fiber', ratePerMeter: 14.7 }],
    tjOptions: [{ id: 'none', name: 'None', unitPrice: 0 }],
    patchCordOptions: [{ id: 'none', name: 'None', unitPrice: 0 }],
  };
  const calc = calculateProductDistributionCosts(
    {
      fiberTypeId: 'fiber-dec',
      fiberMeters: 10,
      tjTypeId: 'none',
      tjQty: 0,
      patchCordTypeId: 'none',
      patchCordQty: 0,
      serviceChargeCollected: 500,
    },
    decimalCatalog,
  );
  assert.equal(calc.cableCost, 147);
  assert.equal(calc.netProfitLoss, 353);
});




