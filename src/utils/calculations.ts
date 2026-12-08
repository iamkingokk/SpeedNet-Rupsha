import type {
  AuditFlowItem,
  BusinessLoan,
  Customer,
  ExpenseEntry,
  ExpensePeriod,
  FundDeposit,
  FundingSource,
  FundingSplit,
  MaterialCatalog,
  PreAssignedMaterials,
  ProductDistribution,
  ServiceChargeTransfer,
} from '../types/isp';

export function formatBdt(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${safe < 0 ? '-' : ''}৳ ${formatted}`;
}

export function formatUnitPrice(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 1e-6;
  return formatBdt(safe, hasDecimals);
}

export function formatSignedBdt(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  if (safe > 0) return `+৳ ${formatted}`;
  if (safe < 0) return `-৳ ${formatted}`;
  return `৳ ${formatted}`;
}

export function calculateRegistrationBill(
  monthlyBill: number,
  billingMonths: number,
  serviceCharge: number,
): { packageTotal: number; serviceCharge: number; grandTotal: number } {
  const safeMonthly = Math.max(0, Number(monthlyBill) || 0);
  const safeMonths = Math.max(1, Number(billingMonths) || 1);
  const safeService = Math.max(0, Number(serviceCharge) || 0);
  const packageTotal = safeMonthly * safeMonths;
  return {
    packageTotal,
    serviceCharge: safeService,
    grandTotal: packageTotal + safeService,
  };
}

export function hasPreAssignedMaterials(
  materials?: PreAssignedMaterials | null,
): boolean {
  if (!materials) return false;
  return (
    (materials.fiberMeters || 0) > 0 ||
    (materials.tjTypeId !== 'none' && (materials.tjQty || 0) > 0) ||
    (materials.patchCordTypeId !== 'none' && (materials.patchCordQty || 0) > 0)
  );
}

export function calculateFiberMeters(
  directMeters: number,
  startReading?: number | null,
  endReading?: number | null,
): number {
  const hasStart = startReading !== undefined && startReading !== null && !Number.isNaN(startReading);
  const hasEnd = endReading !== undefined && endReading !== null && !Number.isNaN(endReading);
  if (hasStart && hasEnd && endReading > startReading) {
    return Math.round((endReading - startReading) * 100) / 100;
  }
  return Math.max(0, Number(directMeters) || 0);
}

export interface DistributionCostInput {
  fiberTypeId: string;
  fiberMeters: number;
  tjTypeId: string;
  tjQty: number;
  patchCordTypeId: string;
  patchCordQty: number;
  serviceChargeCollected: number;
}

export interface DistributionCostResult {
  fiberTypeName: string;
  fiberRatePerMeter: number;
  cableCost: number;
  tjName: string;
  tjUnitCost: number;
  tjCost: number;
  patchCordName: string;
  patchCordUnitCost: number;
  patchCordCost: number;
  accessoriesCost: number;
  totalMaterialCost: number;
  serviceChargeCollected: number;
  netProfitLoss: number;
  isProfit: boolean;
}

export function calculateProductDistributionCosts(
  input: DistributionCostInput,
  catalog: MaterialCatalog,
): DistributionCostResult {
  const fiberOpt =
    catalog.fiberOptions.find((f) => f.id === input.fiberTypeId) ??
    catalog.fiberOptions[0] ?? {
      id: 'none',
      name: 'None',
      ratePerMeter: 0,
    };
  const tjOpt =
    catalog.tjOptions.find((t) => t.id === input.tjTypeId) ??
    catalog.tjOptions[0] ?? {
      id: 'none',
      name: 'None',
      unitPrice: 0,
    };
  const patchOpt =
    catalog.patchCordOptions.find((p) => p.id === input.patchCordTypeId) ??
    catalog.patchCordOptions[0] ?? {
      id: 'none',
      name: 'None',
      unitPrice: 0,
    };

  const meters = Math.max(0, Number(input.fiberMeters) || 0);
  const tjQty = tjOpt.id === 'none' ? 0 : Math.max(0, Number(input.tjQty) || 0);
  const patchQty =
    patchOpt.id === 'none' ? 0 : Math.max(0, Number(input.patchCordQty) || 0);
  const serviceFee = Math.max(0, Number(input.serviceChargeCollected) || 0);

  const cableCost = Math.round(meters * fiberOpt.ratePerMeter * 100) / 100;
  const tjCost = Math.round(tjQty * tjOpt.unitPrice * 100) / 100;
  const patchCordCost = Math.round(patchQty * patchOpt.unitPrice * 100) / 100;
  const accessoriesCost = Math.round((tjCost + patchCordCost) * 100) / 100;
  const totalMaterialCost = Math.round((cableCost + accessoriesCost) * 100) / 100;
  const netProfitLoss = Math.round((serviceFee - totalMaterialCost) * 100) / 100;

  return {
    fiberTypeName: fiberOpt.name,
    fiberRatePerMeter: fiberOpt.ratePerMeter,
    cableCost,
    tjName: tjOpt.name,
    tjUnitCost: tjOpt.unitPrice,
    tjCost,
    patchCordName: patchOpt.name,
    patchCordUnitCost: patchOpt.unitPrice,
    patchCordCost,
    accessoriesCost,
    totalMaterialCost,
    serviceChargeCollected: serviceFee,
    netProfitLoss,
    isProfit: netProfitLoss >= 0,
  };
}

export function calculateCustomerOverviewMetrics(
  customers: Customer[],
  todayIso: string,
) {
  const totalCustomers = customers.length;
  const pendingCount = customers.filter((c) => c.status === 'Pending').length;
  const processingCount = customers.filter((c) => c.status === 'Processing').length;
  const completedCount = customers.filter((c) => c.status === 'Completed').length;
  const cancelledCount = customers.filter((c) => c.status === 'Cancelled').length;

  const totalMonthlyBill = customers
    .filter((c) => c.status !== 'Cancelled')
    .reduce((sum, c) => sum + c.monthlyBill, 0);

  const activeMonthlyBill = customers
    .filter((c) => c.status === 'Completed')
    .reduce((sum, c) => sum + c.monthlyBill, 0);

  const todaysCompleted = customers.filter(
    (c) =>
      c.status === 'Completed' &&
      (c.completedAt === todayIso || c.connectionDate === todayIso),
  ).length;

  const activePipelineTotal = pendingCount + processingCount + completedCount;
  const fulfillmentPercent =
    activePipelineTotal > 0
      ? Math.round((completedCount / activePipelineTotal) * 100)
      : 0;

  return {
    totalCustomers,
    pendingCount,
    processingCount,
    completedCount,
    cancelledCount,
    totalMonthlyBill,
    activeMonthlyBill,
    todaysCompleted,
    fulfillmentPercent,
  };
}

export function calculateCostLedgerMetrics(distributions: ProductDistribution[]) {
  const totalFiberUsed = distributions.reduce((s, d) => s + d.fiberMeters, 0);
  const grossMaterialCost = distributions.reduce(
    (s, d) => s + d.totalMaterialCost,
    0,
  );
  const serviceFeeCollected = distributions.reduce(
    (s, d) => s + d.serviceChargeCollected,
    0,
  );
  const unrecoveredDeficit = distributions.reduce(
    (s, d) => (d.netProfitLoss < 0 ? s + Math.abs(d.netProfitLoss) : s),
    0,
  );
  const totalProfitSurplus = distributions.reduce(
    (s, d) => (d.netProfitLoss > 0 ? s + d.netProfitLoss : s),
    0,
  );
  const netBalance =
    Math.round((serviceFeeCollected - grossMaterialCost) * 100) / 100;
  const recoveryRatio =
    grossMaterialCost > 0
      ? Math.round((serviceFeeCollected / grossMaterialCost) * 1000) / 10
      : serviceFeeCollected > 0
        ? 100
        : 0;
  const settledCount = distributions.filter((d) => d.netProfitLoss >= 0).length;
  const deficitCount = distributions.filter((d) => d.netProfitLoss < 0).length;

  return {
    totalFiberUsed: Math.round(totalFiberUsed * 100) / 100,
    grossMaterialCost: Math.round(grossMaterialCost * 100) / 100,
    serviceFeeCollected: Math.round(serviceFeeCollected * 100) / 100,
    unrecoveredDeficit: Math.round(unrecoveredDeficit * 100) / 100,
    totalProfitSurplus: Math.round(totalProfitSurplus * 100) / 100,
    netBalance,
    recoveryRatio,
    settledCount,
    deficitCount,
    totalCount: distributions.length,
  };
}

export function matchesPeriod(
  dateStr: string,
  period: ExpensePeriod,
  referenceDate: string,
  fromDate = '',
  toDate = '',
): boolean {
  if (fromDate || toDate) {
    if (!dateStr) return false;
    if (fromDate && dateStr < fromDate) return false;
    if (toDate && dateStr > toDate) return false;
    return true;
  }
  if (period === 'All') return true;
  if (!dateStr || !referenceDate) return false;
  if (period === 'Daily') {
    return dateStr === referenceDate;
  }
  if (period === 'Monthly') {
    return dateStr.slice(0, 7) === referenceDate.slice(0, 7);
  }
  if (period === 'Yearly') {
    return dateStr.slice(0, 4) === referenceDate.slice(0, 4);
  }
  return true;
}

export function filterExpensesByPeriod(
  expenses: ExpenseEntry[],
  period: ExpensePeriod,
  referenceDate: string,
): ExpenseEntry[] {
  return expenses.filter((e) => matchesPeriod(e.date, period, referenceDate));
}

export function calculateExpenseSummary(expenses: ExpenseEntry[]) {
  const distributed = expenses.filter(
    (e) => (e.status ?? 'Distributed') === 'Distributed',
  );
  const pending = expenses.filter((e) => e.status === 'Pending');

  const totalAmount = distributed.reduce((s, e) => s + e.amount, 0);
  const productTotal = distributed
    .filter((e) => e.type === 'Product')
    .reduce((s, e) => s + e.amount, 0);
  const dailyTotal = distributed
    .filter((e) => e.type === 'Daily')
    .reduce((s, e) => s + e.amount, 0);
  const serviceChargeFunded = distributed.reduce((sum, e) => {
    const scPart = getExpenseFundingSplits(e)
      .filter((sp) => sp.source === 'Service Charge Pool')
      .reduce((partSum, sp) => partSum + sp.amount, 0);
    return sum + scPart;
  }, 0);
  const pendingAmount = pending.reduce((s, e) => s + e.amount, 0);

  const categoryMap = new Map<
    string,
    { category: string; type: 'Product' | 'Daily'; total: number; count: number }
  >();
  for (const e of distributed) {
    const key = `${e.type}::${e.category}`;
    const existing = categoryMap.get(key);
    if (existing) {
      existing.total += e.amount;
      existing.count += 1;
    } else {
      categoryMap.set(key, {
        category: e.category,
        type: e.type,
        total: e.amount,
        count: 1,
      });
    }
  }

  const byCategory = Array.from(categoryMap.values()).sort(
    (a, b) => b.total - a.total,
  );

  return {
    totalAmount: Math.round(totalAmount * 100) / 100,
    productTotal: Math.round(productTotal * 100) / 100,
    dailyTotal: Math.round(dailyTotal * 100) / 100,
    serviceChargeFunded: Math.round(serviceChargeFunded * 100) / 100,
    distributedCount: distributed.length,
    pendingCount: pending.length,
    pendingAmount: Math.round(pendingAmount * 100) / 100,
    byCategory,
  };
}

export function formatFundingSourceLabel(
  fundingSource?: ExpenseEntry['fundingSource'] | null,
  fundedByName?: string,
): string {
  if (!fundingSource) return 'Unassigned';
  if (fundingSource === 'Business Cash' || fundingSource === 'Office Fund') {
    return 'Office Fund';
  }
  if (fundingSource === 'Employee Pocket') {
    return fundedByName
      ? `Employee Pocket — ${fundedByName} (Due)`
      : 'Employee Pocket (Due)';
  }
  return fundingSource;
}

export function isOfficeFundSource(
  fundingSource?: ExpenseEntry['fundingSource'] | null,
): boolean {
  return fundingSource === 'Office Fund' || fundingSource === 'Business Cash';
}

export function normalizeFundingSource(
  fundingSource?: FundingSource | null,
): FundingSource {
  if (!fundingSource || fundingSource === 'Business Cash') return 'Office Fund';
  return fundingSource;
}

export function getExpenseFundingSplits(exp: ExpenseEntry): FundingSplit[] {
  if (Array.isArray(exp.fundingSplits) && exp.fundingSplits.length > 0) {
    const valid = exp.fundingSplits
      .filter((sp) => Number.isFinite(sp.amount) && sp.amount > 0)
      .map((sp) => ({
        ...sp,
        source: normalizeFundingSource(sp.source),
        paymentMethod: sp.paymentMethod ?? exp.paymentMethod,
      }));
    if (valid.length > 0) return valid;
  }
  const normalized = normalizeFundingSource(exp.fundingSource);
  return [
    {
      source: normalized,
      amount: exp.amount,
      paymentMethod: exp.paymentMethod,
      fundedByEmployeeId: exp.fundedByEmployeeId,
      fundedByName: exp.fundedByName,
      linkedLoanId: exp.linkedLoanId,
    },
  ];
}

export function formatExpenseFundingLabel(
  exp: Pick<ExpenseEntry, 'fundingSource' | 'fundedByName' | 'fundingSplits'>,
): string {
  if (Array.isArray(exp.fundingSplits) && exp.fundingSplits.length > 1) {
    const parts = exp.fundingSplits
      .filter((sp) => Number.isFinite(sp.amount) && sp.amount > 0)
      .map((sp) => {
        const label =
          sp.source === 'Employee Pocket'
            ? sp.fundedByName
              ? `Pocket (${sp.fundedByName})`
              : 'Employee Pocket'
            : formatFundingSourceLabel(sp.source);
        return `${label} ${formatBdt(sp.amount)}`;
      });
    if (parts.length > 1) {
      return `Split: ${parts.join(' + ')}`;
    }
  }
  return formatFundingSourceLabel(exp.fundingSource, exp.fundedByName);
}

export function calculateLoanSummary(loans: BusinessLoan[]) {
  let totalLoanTaken = 0;
  let totalPrincipalPaid = 0;
  let totalExtraPaid = 0;
  let totalMonthlyExtraCommitment = 0;
  let totalEmployeePocketDue = 0;
  let employeePocketPaid = 0;
  let employeePocketRemaining = 0;

  for (const loan of loans) {
    totalLoanTaken += loan.principalAmount;
    const paidForThisLoan = loan.repayments.reduce(
      (sum, r) => sum + r.principalPaid,
      0,
    );
    if (loan.principalAmount > paidForThisLoan) {
      totalMonthlyExtraCommitment += loan.monthlyExtraAmount || 0;
    }
    for (const r of loan.repayments) {
      totalPrincipalPaid += r.principalPaid;
      totalExtraPaid += r.extraPaid;
    }
    if (loan.loanType === 'Employee Pocket Due') {
      totalEmployeePocketDue += loan.principalAmount;
      employeePocketPaid += paidForThisLoan;
      employeePocketRemaining += Math.max(0, loan.principalAmount - paidForThisLoan);
    }
  }

  const remainingPrincipal = Math.max(
    0,
    Math.round((totalLoanTaken - totalPrincipalPaid) * 100) / 100,
  );

  return {
    totalLoanTaken: Math.round(totalLoanTaken * 100) / 100,
    totalPrincipalPaid: Math.round(totalPrincipalPaid * 100) / 100,
    totalExtraPaid: Math.round(totalExtraPaid * 100) / 100,
    totalMonthlyExtraCommitment:
      Math.round(totalMonthlyExtraCommitment * 100) / 100,
    remainingPrincipal,
    totalEmployeePocketDue: Math.round(totalEmployeePocketDue * 100) / 100,
    employeePocketPaid: Math.round(employeePocketPaid * 100) / 100,
    employeePocketRemaining: Math.round(employeePocketRemaining * 100) / 100,
    repaymentPercent:
      totalLoanTaken > 0
        ? Math.min(100, Math.round((totalPrincipalPaid / totalLoanTaken) * 100))
        : 0,
  };
}

export interface FundBalanceSnapshot {
  totalAdded: number;
  totalDeducted: number;
  balance: number;
}

export interface LiveFundBalances {
  serviceCharge: FundBalanceSnapshot;
  officeFund: FundBalanceSnapshot;
  loanFund: FundBalanceSnapshot;
  totalAvailableLiquidity: number;
}

export function calculateLiveFundBalances(
  customers: Customer[],
  distributions: ProductDistribution[],
  expenses: ExpenseEntry[],
  transfers: ServiceChargeTransfer[],
  fundDeposits: FundDeposit[] = [],
): LiveFundBalances {
  const distributedCustomerIds = new Set(distributions.map((d) => d.customerId));

  let scAdded = 0;
  let scDeducted = 0;
  let officeAdded = 0;
  let officeDeducted = 0;
  let loanAdded = 0;
  let loanDeducted = 0;

  for (const dist of distributions) {
    if (dist.serviceChargeCollected > 0) scAdded += dist.serviceChargeCollected;
  }
  for (const cust of customers) {
    if (
      cust.status === 'Completed' &&
      !distributedCustomerIds.has(cust.id) &&
      cust.serviceCharge > 0
    ) {
      scAdded += cust.serviceCharge;
    }
  }
  for (const dep of fundDeposits) {
    if (dep.amount <= 0) continue;
    if (dep.fundType === 'Service Charge Pool') scAdded += dep.amount;
    else if (dep.fundType === 'Office Fund') officeAdded += dep.amount;
    else if (dep.fundType === 'Loan Fund') loanAdded += dep.amount;
  }

  for (const exp of expenses) {
    if ((exp.status ?? 'Distributed') !== 'Distributed') continue;
    for (const split of getExpenseFundingSplits(exp)) {
      if (split.source === 'Service Charge Pool') scDeducted += split.amount;
      else if (isOfficeFundSource(split.source)) officeDeducted += split.amount;
      else if (split.source === 'Loan Fund') loanDeducted += split.amount;
    }
  }

  for (const tr of transfers) {
    scDeducted += tr.amount;
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const scBal = round2(scAdded - scDeducted);
  const officeBal = round2(officeAdded - officeDeducted);
  const loanBal = round2(loanAdded - loanDeducted);

  return {
    serviceCharge: {
      totalAdded: round2(scAdded),
      totalDeducted: round2(scDeducted),
      balance: scBal,
    },
    officeFund: {
      totalAdded: round2(officeAdded),
      totalDeducted: round2(officeDeducted),
      balance: officeBal,
    },
    loanFund: {
      totalAdded: round2(loanAdded),
      totalDeducted: round2(loanDeducted),
      balance: loanBal,
    },
    totalAvailableLiquidity: round2(
      Math.max(0, scBal) + Math.max(0, officeBal) + Math.max(0, loanBal),
    ),
  };
}

function buildRunningStatement(
  items: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'>[],
  openingBalance: number,
): AuditFlowItem[] {
  const sorted = [...items].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.direction !== b.direction) return a.direction === 'inflow' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
  let running = openingBalance;
  return sorted.map((item) => {
    const previousBalance = running;
    running =
      item.direction === 'inflow'
        ? Math.round((running + item.amount) * 100) / 100
        : Math.round((running - item.amount) * 100) / 100;
    return {
      ...item,
      previousBalance,
      runningBalance: running,
    };
  });
}

export function calculateExpenseAuditFlow(
  customers: Customer[],
  distributions: ProductDistribution[],
  expenses: ExpenseEntry[],
  transfers: ServiceChargeTransfer[],
  period: ExpensePeriod = 'All',
  referenceDate = '',
  fromDate = '',
  toDate = '',
  fundDeposits: FundDeposit[] = [],
) {
  const distributedCustomerIds = new Set(distributions.map((d) => d.customerId));

  // Determine period start boundary for carry-forward opening balance
  let periodStartDate = '';
  if (fromDate) {
    periodStartDate = fromDate;
  } else if (period === 'Daily' && referenceDate) {
    periodStartDate = referenceDate;
  } else if (period === 'Monthly' && referenceDate) {
    periodStartDate = `${referenceDate.slice(0, 7)}-01`;
  } else if (period === 'Yearly' && referenceDate) {
    periodStartDate = `${referenceDate.slice(0, 4)}-01-01`;
  }

  let openingScInflow = 0;
  let openingScOutflow = 0;
  let openingOfficeInflow = 0;
  let openingOfficeOutflow = 0;
  let openingLoanInflow = 0;
  let openingLoanOutflow = 0;

  const scInflowItems: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'>[] = [];
  const officeDepositItems: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'>[] = [];
  const loanDepositItems: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'>[] = [];

  for (const dist of distributions) {
    if (dist.serviceChargeCollected > 0) {
      if (periodStartDate && dist.distributedAt && dist.distributedAt < periodStartDate) {
        openingScInflow += dist.serviceChargeCollected;
      }
      if (matchesPeriod(dist.distributedAt, period, referenceDate, fromDate, toDate)) {
        scInflowItems.push({
          id: `in-dist-${dist.id}`,
          date: dist.distributedAt,
          direction: 'inflow',
          sourceType: 'Service Charge',
          fundingSource: 'Service Charge Pool',
          fundFromLabel: 'Service Charge Pool',
          personName: dist.customerName,
          title: `Service Charge — ${dist.customerName}`,
          subtitle: `${dist.workOrderId} · ${dist.packageName}`,
          amount: dist.serviceChargeCollected,
        });
      }
    }
  }

  for (const cust of customers) {
    if (
      cust.status === 'Completed' &&
      !distributedCustomerIds.has(cust.id) &&
      cust.serviceCharge > 0
    ) {
      const dt = cust.completedAt || cust.connectionDate || cust.applicationDate;
      if (periodStartDate && dt && dt < periodStartDate) {
        openingScInflow += cust.serviceCharge;
      }
      if (matchesPeriod(dt, period, referenceDate, fromDate, toDate)) {
        scInflowItems.push({
          id: `in-cust-${cust.id}`,
          date: dt,
          direction: 'inflow',
          sourceType: 'Service Charge',
          fundingSource: 'Service Charge Pool',
          fundFromLabel: 'Service Charge Pool',
          personName: cust.fullName,
          title: `Service Charge — ${cust.fullName}`,
          subtitle: `${cust.workOrderId} · ${cust.packageName}`,
          amount: cust.serviceCharge,
        });
      }
    }
  }

  for (const dep of fundDeposits) {
    if (dep.amount <= 0) continue;
    const beforePeriod = Boolean(periodStartDate && dep.date && dep.date < periodStartDate);
    if (beforePeriod) {
      if (dep.fundType === 'Service Charge Pool') openingScInflow += dep.amount;
      else if (dep.fundType === 'Office Fund') openingOfficeInflow += dep.amount;
      else if (dep.fundType === 'Loan Fund') openingLoanInflow += dep.amount;
    }
    if (matchesPeriod(dep.date, period, referenceDate, fromDate, toDate)) {
      const loanSourceTag = dep.sourceLoanName
        ? `From Business Loan: ${dep.sourceLoanName} · `
        : '';
      const depositItem: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'> = {
        id: `in-fund-${dep.id}`,
        date: dep.date,
        direction: 'inflow',
        sourceType: 'Fund Deposit',
        fundingSource: dep.fundType,
        fundFromLabel: dep.fundType,
        personName: dep.addedBy || 'Office Treasury',
        title: `Fund Added (${dep.fundType}) — ${dep.description}`,
        subtitle: `${loanSourceTag}Added via ${dep.paymentMethod}${dep.reference ? ` · Ref: ${dep.reference}` : ''}`,
        amount: dep.amount,
      };
      if (dep.fundType === 'Service Charge Pool') scInflowItems.push(depositItem);
      else if (dep.fundType === 'Office Fund') officeDepositItems.push(depositItem);
      else if (dep.fundType === 'Loan Fund') loanDepositItems.push(depositItem);
    }
  }

  const outflowItems: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'>[] = [];
  const officeOutflowItems: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'>[] = [];
  const loanOutflowItems: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'>[] = [];

  let providedToDailyExpense = 0;
  let providedToProductExpense = 0;
  let totalFromOfficeFund = 0;
  let totalFromEmployeePocket = 0;
  let totalFromLoanFund = 0;
  const employeePocketMap = new Map<string, { name: string; total: number; count: number }>();

  for (const exp of expenses) {
    const isDistributed = (exp.status ?? 'Distributed') === 'Distributed';
    if (!isDistributed) continue;
    const splits = getExpenseFundingSplits(exp);
    const isSplit = splits.length > 1;
    const beforePeriod = Boolean(periodStartDate && exp.date && exp.date < periodStartDate);
    const inPeriod = matchesPeriod(exp.date, period, referenceDate, fromDate, toDate);

    splits.forEach((split, sIdx) => {
      const normalizedSource = normalizeFundingSource(split.source);
      const splitAmount = split.amount;

      if (beforePeriod) {
        if (normalizedSource === 'Service Charge Pool') openingScOutflow += splitAmount;
        else if (normalizedSource === 'Office Fund') openingOfficeOutflow += splitAmount;
        else if (normalizedSource === 'Loan Fund') openingLoanOutflow += splitAmount;
      }

      if (inPeriod) {
        if (normalizedSource === 'Service Charge Pool') {
          if (exp.type === 'Daily') {
            providedToDailyExpense += splitAmount;
          } else {
            providedToProductExpense += splitAmount;
          }
        } else if (normalizedSource === 'Office Fund') {
          totalFromOfficeFund += splitAmount;
        } else if (normalizedSource === 'Employee Pocket') {
          totalFromEmployeePocket += splitAmount;
          const payer = split.fundedByName || exp.fundedByName || exp.submittedBy || 'Employee';
          const existing = employeePocketMap.get(payer);
          if (existing) {
            existing.total += splitAmount;
            existing.count += 1;
          } else {
            employeePocketMap.set(payer, { name: payer, total: splitAmount, count: 1 });
          }
        } else if (normalizedSource === 'Loan Fund') {
          totalFromLoanFund += splitAmount;
        }

        const payerName =
          normalizedSource === 'Employee Pocket'
            ? split.fundedByName || exp.fundedByName || exp.submittedBy || 'Employee'
            : undefined;
        const fundLabel = formatFundingSourceLabel(normalizedSource, payerName);
        const personDisplay =
          normalizedSource === 'Employee Pocket'
            ? payerName || 'Employee'
            : exp.submittedBy || 'Office Staff';
        const methodDisplay = split.paymentMethod || exp.paymentMethod;
        const splitTag = isSplit ? ` · Split of ${formatBdt(exp.amount)} voucher` : '';

        const outItem: Omit<AuditFlowItem, 'runningBalance' | 'previousBalance'> = {
          id: isSplit ? `out-exp-${exp.id}-s${sIdx}` : `out-exp-${exp.id}`,
          date: exp.date,
          direction: 'outflow',
          sourceType: exp.type === 'Daily' ? 'Daily Expense' : 'Product Expense',
          fundingSource: normalizedSource,
          fundFromLabel: fundLabel,
          personName: personDisplay,
          fundedByName: payerName,
          title: `${exp.category} — ${exp.description}`,
          subtitle: `${exp.type} Expense · Fund From: ${fundLabel} (${methodDisplay})${splitTag}${exp.submittedBy && exp.submittedBy !== payerName ? ` · Staff: ${exp.submittedBy}` : ''}`,
          amount: splitAmount,
        };

        outflowItems.push(outItem);
        if (normalizedSource === 'Office Fund') officeOutflowItems.push(outItem);
        else if (normalizedSource === 'Loan Fund') loanOutflowItems.push(outItem);
      }
    });
  }

  for (const tr of transfers) {
    if (periodStartDate && tr.date && tr.date < periodStartDate) {
      openingScOutflow += tr.amount;
    }
    if (matchesPeriod(tr.date, period, referenceDate, fromDate, toDate)) {
      if (tr.destination === 'Daily Expense') {
        providedToDailyExpense += tr.amount;
      } else {
        providedToProductExpense += tr.amount;
      }
      outflowItems.push({
        id: `out-tr-${tr.id}`,
        date: tr.date,
        direction: 'outflow',
        sourceType: 'Direct Transfer',
        fundingSource: 'Service Charge Pool',
        fundFromLabel: 'Service Charge Pool',
        personName: 'Office Treasury',
        title: `Provided to ${tr.destination}: ${tr.category}`,
        subtitle: tr.description,
        amount: tr.amount,
      });
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const openingServiceChargeBalance = round2(openingScInflow - openingScOutflow);
  const openingOfficeFundBalance = round2(openingOfficeInflow - openingOfficeOutflow);
  const openingLoanFundBalance = round2(openingLoanInflow - openingLoanOutflow);

  const totalServiceChargeReceived = scInflowItems.reduce(
    (s, item) => s + item.amount,
    0,
  );
  const totalOfficeFundAdded = officeDepositItems.reduce(
    (s, item) => s + item.amount,
    0,
  );
  const totalLoanFundAdded = loanDepositItems.reduce(
    (s, item) => s + item.amount,
    0,
  );

  const totalProvidedFromServiceCharge =
    providedToDailyExpense + providedToProductExpense;
  const remainingServiceChargeBalance = round2(
    totalServiceChargeReceived - totalProvidedFromServiceCharge,
  );
  const closingServiceChargeBalance = round2(
    openingServiceChargeBalance + remainingServiceChargeBalance,
  );
  const closingOfficeFundBalance = round2(
    openingOfficeFundBalance + totalOfficeFundAdded - totalFromOfficeFund,
  );
  const closingLoanFundBalance = round2(
    openingLoanFundBalance + totalLoanFundAdded - totalFromLoanFund,
  );

  const distributedExpensesInPeriod = expenses.filter(
    (e) =>
      (e.status ?? 'Distributed') === 'Distributed' &&
      matchesPeriod(e.date, period, referenceDate, fromDate, toDate),
  );

  const totalDailyExpensesAllSources = distributedExpensesInPeriod
    .filter((e) => e.type === 'Daily')
    .reduce((s, e) => s + e.amount, 0);

  const totalProductExpensesAllSources = distributedExpensesInPeriod
    .filter((e) => e.type === 'Product')
    .reduce((s, e) => s + e.amount, 0);

  const pendingExpensesInPeriod = expenses.filter(
    (e) =>
      e.status === 'Pending' &&
      matchesPeriod(e.date, period, referenceDate, fromDate, toDate),
  );
  const pendingExpensesCount = pendingExpensesInPeriod.length;
  const pendingExpensesTotal = pendingExpensesInPeriod.reduce(
    (s, e) => s + e.amount,
    0,
  );

  const totalMaterialCostInPeriod = distributions
    .filter((d) =>
      matchesPeriod(d.distributedAt, period, referenceDate, fromDate, toDate),
    )
    .reduce((s, d) => s + d.totalMaterialCost, 0);

  // Per-fund chronological statements (oldest -> newest)
  const scOutflowItems = outflowItems.filter(
    (item) => item.fundingSource === 'Service Charge Pool',
  );
  const serviceChargeStatement = buildRunningStatement(
    [...scInflowItems, ...scOutflowItems],
    openingServiceChargeBalance,
  );
  const officeFundStatement = buildRunningStatement(
    [...officeDepositItems, ...officeOutflowItems],
    openingOfficeFundBalance,
  );
  const loanFundStatement = buildRunningStatement(
    [...loanDepositItems, ...loanOutflowItems],
    openingLoanFundBalance,
  );

  // Combined chronological ledger across all funds (tracks SC running balance on SC rows)
  const combined = [
    ...scInflowItems,
    ...officeDepositItems,
    ...loanDepositItems,
    ...outflowItems,
  ].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.direction !== b.direction) return a.direction === 'inflow' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  let runningSc = openingServiceChargeBalance;
  let runningOffice = openingOfficeFundBalance;
  let runningLoan = openingLoanFundBalance;
  const ledger: AuditFlowItem[] = combined.map((item) => {
    if (item.fundingSource === 'Service Charge Pool') {
      const previousBalance = runningSc;
      runningSc =
        item.direction === 'inflow'
          ? round2(runningSc + item.amount)
          : round2(runningSc - item.amount);
      return { ...item, previousBalance, runningBalance: runningSc };
    }
    if (item.fundingSource === 'Office Fund') {
      const previousBalance = runningOffice;
      runningOffice =
        item.direction === 'inflow'
          ? round2(runningOffice + item.amount)
          : round2(runningOffice - item.amount);
      return { ...item, previousBalance, runningBalance: runningOffice };
    }
    if (item.fundingSource === 'Loan Fund') {
      const previousBalance = runningLoan;
      runningLoan =
        item.direction === 'inflow'
          ? round2(runningLoan + item.amount)
          : round2(runningLoan - item.amount);
      return { ...item, previousBalance, runningBalance: runningLoan };
    }
    return {
      ...item,
      previousBalance: runningSc,
      runningBalance: runningSc,
    };
  });

  const dailyCoveragePercent =
    totalDailyExpensesAllSources > 0
      ? Math.min(
          100,
          Math.round(
            (providedToDailyExpense / totalDailyExpensesAllSources) * 100,
          ),
        )
      : 0;

  return {
    openingServiceChargeBalance,
    totalServiceChargeReceived: round2(totalServiceChargeReceived),
    providedToDailyExpense: round2(providedToDailyExpense),
    providedToProductExpense: round2(providedToProductExpense),
    totalProvidedFromServiceCharge: round2(totalProvidedFromServiceCharge),
    openingOfficeFundBalance,
    totalOfficeFundAdded: round2(totalOfficeFundAdded),
    totalFromOfficeFund: round2(totalFromOfficeFund),
    closingOfficeFundBalance,
    openingLoanFundBalance,
    totalLoanFundAdded: round2(totalLoanFundAdded),
    totalFromLoanFund: round2(totalFromLoanFund),
    closingLoanFundBalance,
    totalFromEmployeePocket: round2(totalFromEmployeePocket),
    employeePocketBreakdown: Array.from(employeePocketMap.values()).sort(
      (a, b) => b.total - a.total,
    ),
    remainingServiceChargeBalance,
    closingServiceChargeBalance,
    totalDailyExpensesAllSources: round2(totalDailyExpensesAllSources),
    totalProductExpensesAllSources: round2(totalProductExpensesAllSources),
    totalMaterialCostInPeriod: round2(totalMaterialCostInPeriod),
    pendingExpensesCount,
    pendingExpensesTotal: round2(pendingExpensesTotal),
    dailyCoveragePercent,
    hasProvidedToDaily: providedToDailyExpense > 0,
    serviceChargeStatement,
    officeFundStatement,
    loanFundStatement,
    ledger,
  };
}
