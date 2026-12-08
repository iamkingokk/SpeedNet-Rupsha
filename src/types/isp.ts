export type ConnectionStatus = 'Pending' | 'Processing' | 'Completed' | 'Cancelled';

export type MainModule = 'portal' | 'registration' | 'expense-entry' | 'users';

export type UserSection =
  | 'overview'
  | 'schedule'
  | 'status'
  | 'completed-connections'
  | 'add-product'
  | 'product-ledger'
  | 'cost-ledger'
  | 'fund-management'
  | 'expense-approval'
  | 'expenses-ledger'
  | 'business-loan'
  | 'audit-report'
  | 'expense-category'
  | 'employee-management'
  | 'role-management'
  | 'discord-webhooks';

export type CrudAction = 'view' | 'add' | 'edit' | 'delete';

export interface ModuleCrudPermission {
  view: boolean;
  add: boolean;
  edit: boolean;
  delete: boolean;
}

export type SystemModuleKey =
  | 'customerOverview'
  | 'connectionSchedule'
  | 'statusManager'
  | 'completedConnections'
  | 'addProduct'
  | 'productLedger'
  | 'costLedger'
  | 'fundManagement'
  | 'expenseApproval'
  | 'expenseReport'
  | 'businessLoan'
  | 'expenseAudit'
  | 'expenseCategory'
  | 'employeeManagement'
  | 'roleManagement'
  | 'googleSheetsSync'
  | 'discordWebhooks';

export interface ExpenseCategoryCatalog {
  daily: string[];
  product: string[];
}

export type RoleModulePermissions = Record<SystemModuleKey, ModuleCrudPermission>;

export interface PortalRole {
  id: string;
  name: string;
  description: string;
  isSystem?: boolean;
  createdAt: string; // YYYY-MM-DD
  permissions: RoleModulePermissions;
}

export interface PortalEmployee {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  designation: string;
  roleId: string;
  role: string;
  permissionMode?: 'role' | 'custom';
  customPermissions?: RoleModulePermissions;
  status: 'Active' | 'Inactive';
  createdAt: string; // YYYY-MM-DD
}

export interface AppsScriptDbConfig {
  webAppUrl: string | null;
  secretKey?: string | null;
  spreadsheetUrl?: string | null;
  spreadsheetTitle?: string | null;
  autoSync: boolean;
  lastSyncedAt: string | null;
}

export type DiscordEventKey =
  | 'newConnection'
  | 'connectionCompleted'
  | 'expenseRequest'
  | 'expenseApproved';

export interface DiscordChannelConfig {
  url: string;
  enabled: boolean;
  lastSentAt: string | null;
  lastStatus: 'ok' | 'error' | null;
  lastError: string | null;
}

export interface DiscordWebhookConfig {
  newConnection: DiscordChannelConfig;
  connectionCompleted: DiscordChannelConfig;
  expenseRequest: DiscordChannelConfig;
  expenseApproved: DiscordChannelConfig;
}

export interface DiscordDeliveryLog {
  id: string;
  eventKey: DiscordEventKey;
  timestamp: string; // ISO instant timestamp
  title: string;
  status: 'sent' | 'failed';
  detail?: string;
}

export interface InternetPackage {
  id: string;
  code: string;
  name: string;
  speedLabel: string;
  speedMbps: number;
  monthlyPrice: number;
  descriptionBn: string;
  popular?: boolean;
  accentColor: string;
}

export interface FiberOption {
  id: string;
  name: string;
  ratePerMeter: number;
}

export interface AccessoryOption {
  id: string;
  name: string;
  unitPrice: number;
}

export interface MaterialCatalog {
  fiberOptions: FiberOption[];
  tjOptions: AccessoryOption[];
  patchCordOptions: AccessoryOption[];
}

export interface PreAssignedMaterials {
  fiberTypeId: string;
  fiberMeters: number;
  startReading?: number | null;
  endReading?: number | null;
  tjTypeId: string;
  tjQty: number;
  patchCordTypeId: string;
  patchCordQty: number;
}

export interface Customer {
  id: string;
  workOrderId: string;
  fullName: string;
  whatsappNumber: string;
  alternateNumber?: string;
  address: string;
  packageId: string;
  packageName: string;
  speedMbps: number;
  monthlyBill: number;
  billingMonths: 1 | 2 | 3;
  connectionDate: string; // YYYY-MM-DD or ''
  applicationDate: string; // YYYY-MM-DD
  serviceCharge: number;
  reference?: string;
  status: ConnectionStatus;
  preAssignedMaterials?: PreAssignedMaterials | null;
  completedAt?: string | null;
}

export interface ProductDistribution {
  id: string;
  customerId: string;
  workOrderId: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  packageName: string;
  fiberTypeId: string;
  fiberTypeName: string;
  fiberRatePerMeter: number;
  fiberMeters: number;
  startReading?: number | null;
  endReading?: number | null;
  patchCordTypeId: string;
  patchCordName: string;
  patchCordQty: number;
  patchCordUnitCost: number;
  tjTypeId: string;
  tjName: string;
  tjQty: number;
  tjUnitCost: number;
  cableCost: number;
  accessoriesCost: number;
  totalMaterialCost: number;
  serviceChargeCollected: number;
  netProfitLoss: number;
  distributedAt: string; // YYYY-MM-DD
  source: 'auto' | 'manual';
  notes?: string;
}

export type ExpenseType = 'Product' | 'Daily';
export type ExpensePeriod = 'Daily' | 'Monthly' | 'Yearly' | 'All';
export type FundingSource =
  | 'Service Charge Pool'
  | 'Office Fund'
  | 'Business Cash'
  | 'Employee Pocket'
  | 'Loan Fund';
export type ExpenseStatus = 'Pending' | 'Distributed' | 'Rejected';

export interface FundingSplit {
  source: FundingSource;
  amount: number;
  paymentMethod?: 'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer';
  fundedByEmployeeId?: string;
  fundedByName?: string;
  linkedLoanId?: string;
}

export interface ExpenseEntry {
  id: string;
  requestId?: string;
  date: string; // YYYY-MM-DD
  type: ExpenseType;
  category: string;
  description: string;
  amount: number;
  status: ExpenseStatus;
  fundingSource: FundingSource | null;
  fundingSplits?: FundingSplit[]; // Set when disbursed across multiple funds
  fundedByEmployeeId?: string; // Set when fundingSource === 'Employee Pocket'
  fundedByName?: string; // Person name who paid from pocket
  linkedLoanId?: string; // Linked Employee Pocket Due entry in Business Loans
  paymentMethod: 'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer';
  submittedBy?: string;
  phone?: string;
  reference?: string;
  distributedAt?: string | null;
}

export interface LoanRepayment {
  id: string;
  date: string; // YYYY-MM-DD
  principalPaid: number;
  extraPaid: number; // Custom monthly fixed extra amount paid aside from principal
  paymentMethod: 'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer';
  note?: string;
}

export interface EmployeePocketAdvance {
  id: string;
  expenseId: string;
  date: string; // YYYY-MM-DD
  category: string;
  description: string;
  amount: number;
}

export interface BusinessLoan {
  id: string;
  loanType?: 'Business Loan' | 'Employee Pocket Due';
  employeeId?: string;
  lenderName: string;
  purpose: string;
  principalAmount: number;
  monthlyExtraAmount: number; // Fixed custom monthly payable amount aside from principal (e.g. 1000 BDT/month)
  startDate: string; // YYYY-MM-DD
  notes?: string;
  repayments: LoanRepayment[];
  pocketAdvances?: EmployeePocketAdvance[];
}

export type FundAccountType =
  | 'Service Charge Pool'
  | 'Office Fund'
  | 'Loan Fund';

export interface FundDeposit {
  id: string;
  date: string; // YYYY-MM-DD
  fundType: FundAccountType;
  amount: number;
  addedBy: string;
  paymentMethod: 'Cash' | 'bKash' | 'Nagad' | 'Bank Transfer';
  reference?: string;
  description: string;
  linkedLoanId?: string;
  sourceLoanName?: string;
}

export interface ServiceChargeTransfer {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  destination: 'Daily Expense' | 'Product Stock';
  category: string;
  description: string;
  note?: string;
}

export interface AuditFlowItem {
  id: string;
  date: string;
  direction: 'inflow' | 'outflow';
  sourceType:
    | 'Service Charge'
    | 'Fund Deposit'
    | 'Daily Expense'
    | 'Product Expense'
    | 'Direct Transfer';
  fundingSource?: FundingSource | 'Service Charge Pool';
  fundFromLabel?: string;
  personName?: string;
  fundedByName?: string;
  title: string;
  subtitle: string;
  amount: number;
  previousBalance?: number;
  runningBalance: number;
}

export interface DeletedTombstones {
  customers: string[];
  employees: string[];
  expenses: string[];
  distributions: string[];
  loans: string[];
  fundDeposits: string[];
  transfers: string[];
}

