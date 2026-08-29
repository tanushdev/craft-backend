import mongoose, { Schema, Document, Model } from 'mongoose';

// Types / Interfaces
export interface ICompany extends Document {
  name: string;
  code: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: Date;
  updatedAt: Date;
}

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  companyId: mongoose.Types.ObjectId;
  role: 'SUPER_ADMIN' | 'DIRECTOR' | 'ACCOUNTS' | 'PROJECT_MANAGER' | 'SITE_MANAGER' | 'STAFF' | 'LABOUR';
  permissions: string[];
  status: 'ACTIVE' | 'INACTIVE';
}

export interface IEmployee extends Document {
  companyId: mongoose.Types.ObjectId;
  uniqueId: string;
  personType: 'STAFF' | 'LABOUR' | 'CONTRACTOR' | 'TEMPORARY';
  name: string;
  designation: string;
  department: string;
  mobile: string;
  email?: string;
  joiningDate: Date;
  status: 'ACTIVE' | 'INACTIVE' | 'TERMINATED';
  currentProjectId?: mongoose.Types.ObjectId;
  currentSiteId?: mongoose.Types.ObjectId;
  reportingManager?: string;
  bankDetails: {
    bankName: string;
    accountNo: string;
    ifscCode: string;
  };
  photoUrl: string;
  idProofDocs: { name: string; fileUrl: string }[];
  emergencyContact?: {
    name: string;
    relationship: string;
    mobile: string;
  };
  notes?: string;
  location?: string;
}

export interface ISiteAssignment extends Document {
  employeeId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  siteId: mongoose.Types.ObjectId;
  startDate: Date;
  endDate?: Date;
  assignedBy: mongoose.Types.ObjectId;
  status: 'ACTIVE' | 'COMPLETED';
}

export interface IProject extends Document {
  companyId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ISite extends Document {
  projectId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface IBudget extends Document {
  projectId: mongoose.Types.ObjectId;
  companyId: mongoose.Types.ObjectId;
  totalAmount: number; // in paise
  status: 'DRAFT' | 'APPROVED' | 'REVISED';
}

export interface IBudgetItem extends Document {
  budgetId: mongoose.Types.ObjectId;
  sr: number;
  heading: string;
  description: string;
  uom: string;
  qty: number;
  rate: number; // in paise
  originalAmount: number; // in paise
  revisedAmount: number; // in paise
}

export interface IBudgetRevision extends Document {
  budgetId: mongoose.Types.ObjectId;
  reason: string;
  requestedBy: mongoose.Types.ObjectId;
  approvedBy?: mongoose.Types.ObjectId;
  status: 'DRAFT' | 'APPROVED' | 'REJECTED';
  items: {
    budgetItemId: mongoose.Types.ObjectId;
    amountChange: number; // in paise
  }[];
  createdAt: Date;
}

export interface IFundRequest extends Document {
  companyId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  siteId: mongoose.Types.ObjectId;
  requestedForEmployeeId: mongoose.Types.ObjectId;
  requestedByUserId: mongoose.Types.ObjectId;
  amount: number; // in paise
  category: string;
  budgetItemId: mongoose.Types.ObjectId;
  description: string;
  status: 'PENDING' | 'APPROVED' | 'DISBURSED' | 'PARTIALLY_DISBURSED' | 'REJECTED' | 'SETTLED' | 'CANCELLED';
  approvalChain: {
    step: number;
    role: string;
    userId?: mongoose.Types.ObjectId;
    status: string;
    comment?: string;
    timestamp: Date;
  }[];
  currentStep: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDisbursement extends Document {
  fundRequestId: mongoose.Types.ObjectId;
  companyId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  siteId: mongoose.Types.ObjectId;
  paidToEmployeeId: mongoose.Types.ObjectId;
  amount: number; // in paise
  paymentMode: 'CASH' | 'BANK_TRANSFER' | 'UPI';
  transactionRef?: string;
  paidByUserId: mongoose.Types.ObjectId;
  disbursedAt: Date;
}

export interface IExpense extends Document {
  companyId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  siteId: mongoose.Types.ObjectId;
  submittedByEmployeeId: mongoose.Types.ObjectId;
  totalAmount: number; // in paise
  category: string;
  description: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  attachments: string[];
  lineItems: {
    budgetItemId: mongoose.Types.ObjectId;
    amount: number; // in paise
    description: string;
    allocatedToEmployeeId: mongoose.Types.ObjectId;
  }[];
  createdAt: Date;
}

export interface ISettlement extends Document {
  companyId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  type: 'RETURN' | 'REIMBURSEMENT';
  amount: number; // in paise
  paymentMode: string;
  transactionRef?: string;
  notes?: string;
  settledAt: Date;
  approvedByUserId: mongoose.Types.ObjectId;
}

export interface ILedgerTransaction extends Document {
  companyId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  siteId: mongoose.Types.ObjectId;
  transactionType: 'DISBURSED' | 'EXPENSE' | 'RETURN' | 'REIMBURSEMENT';
  amount: number; // in paise
  debit: number; // in paise (money given to/spent by employee)
  credit: number; // in paise (money returned or settled by employee)
  runningBalance: number; // in paise
  budgetItemId?: mongoose.Types.ObjectId;
  category: string;
  description: string;
  relatedRequestId?: mongoose.Types.ObjectId;
  relatedExpenseId?: mongoose.Types.ObjectId;
  relatedSettlementId?: mongoose.Types.ObjectId;
  date: Date;
  createdBy: mongoose.Types.ObjectId;
}

export interface IProjectDaybook extends Document {
  companyId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  siteId: mongoose.Types.ObjectId;
  date: Date;
  transactionType: string;
  referenceId: mongoose.Types.ObjectId;
  amount: number; // in paise
  details: string;
}

export interface IAuditLog extends Document {
  companyId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  action: string;
  resource: string;
  resourceId?: mongoose.Types.ObjectId;
  beforeValue?: any;
  afterValue?: any;
  timestamp: Date;
}

export interface IVendor extends Document {
  companyId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  contactDetails?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

// Mongoose Schemas
const CompanySchema = new Schema<ICompany>({
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' }
}, { timestamps: true });

const UserSchema = new Schema<IUser>({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  role: { type: String, enum: ['SUPER_ADMIN', 'DIRECTOR', 'ACCOUNTS', 'PROJECT_MANAGER', 'SITE_MANAGER', 'STAFF', 'LABOUR'], required: true },
  permissions: [{ type: String }],
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' }
}, { timestamps: true });

const EmployeeSchema = new Schema<IEmployee>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  uniqueId: { type: String, required: true, unique: true },
  personType: { type: String, enum: ['STAFF', 'LABOUR', 'CONTRACTOR', 'TEMPORARY'], required: true },
  name: { type: String, required: true },
  designation: { type: String, required: true },
  department: { type: String, required: true },
  mobile: { type: String, required: true },
  email: { type: String },
  joiningDate: { type: Date, required: true },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE', 'TERMINATED'], default: 'ACTIVE' },
  currentProjectId: { type: Schema.Types.ObjectId, ref: 'Project' },
  currentSiteId: { type: Schema.Types.ObjectId, ref: 'Site' },
  reportingManager: { type: String },
  bankDetails: {
    bankName: { type: String, required: true },
    accountNo: { type: String, required: true },
    ifscCode: { type: String, required: true }
  },
  photoUrl: { type: String, required: true },
  idProofDocs: [{ name: String, fileUrl: String }],
  emergencyContact: {
    name: String,
    relationship: String,
    mobile: String
  },
  notes: { type: String },
  location: { type: String }
}, { timestamps: true });

const SiteAssignmentSchema = new Schema<ISiteAssignment>({
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date },
  assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['ACTIVE', 'COMPLETED'], default: 'ACTIVE' }
}, { timestamps: true });

const ProjectSchema = new Schema<IProject>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true },
  code: { type: String, required: true },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' }
}, { timestamps: true });

const SiteSchema = new Schema<ISite>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  name: { type: String, required: true },
  code: { type: String, required: true },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' }
}, { timestamps: true });

const BudgetSchema = new Schema<IBudget>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  totalAmount: { type: Number, required: true },
  status: { type: String, enum: ['DRAFT', 'APPROVED', 'REVISED'], default: 'DRAFT' }
}, { timestamps: true });

const BudgetItemSchema = new Schema<IBudgetItem>({
  budgetId: { type: Schema.Types.ObjectId, ref: 'Budget', required: true },
  sr: { type: Number, required: true },
  heading: { type: String, required: true },
  description: { type: String, required: true },
  uom: { type: String, required: true },
  qty: { type: Number, required: true },
  rate: { type: Number, required: true },
  originalAmount: { type: Number, required: true },
  revisedAmount: { type: Number, required: true }
}, { timestamps: true });

const BudgetRevisionSchema = new Schema<IBudgetRevision>({
  budgetId: { type: Schema.Types.ObjectId, ref: 'Budget', required: true },
  reason: { type: String, required: true },
  requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['DRAFT', 'APPROVED', 'REJECTED'], default: 'DRAFT' },
  items: [{
    budgetItemId: { type: Schema.Types.ObjectId, ref: 'BudgetItem', required: true },
    amountChange: { type: Number, required: true }
  }]
}, { timestamps: true });

const FundRequestSchema = new Schema<IFundRequest>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
  requestedForEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  requestedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true },
  category: { type: String, required: true },
  budgetItemId: { type: Schema.Types.ObjectId, ref: 'BudgetItem', required: true },
  description: { type: String, required: true },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'DISBURSED', 'PARTIALLY_DISBURSED', 'REJECTED', 'SETTLED', 'CANCELLED'], default: 'PENDING' },
  approvalChain: [{
    step: { type: Number, required: true },
    role: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    status: { type: String, required: true },
    comment: String,
    timestamp: { type: Date, default: Date.now }
  }],
  currentStep: { type: Number, default: 1 }
}, { timestamps: true });

const DisbursementSchema = new Schema<IDisbursement>({
  fundRequestId: { type: Schema.Types.ObjectId, ref: 'FundRequest', required: true },
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
  paidToEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  amount: { type: Number, required: true },
  paymentMode: { type: String, enum: ['CASH', 'BANK_TRANSFER', 'UPI'], required: true },
  transactionRef: String,
  paidByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  disbursedAt: { type: Date, default: Date.now }
}, { timestamps: true });

const ExpenseSchema = new Schema<IExpense>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
  submittedByEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  totalAmount: { type: Number, required: true },
  category: { type: String, required: true },
  description: { type: String, required: true },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  attachments: [{ type: String }],
  lineItems: [{
    budgetItemId: { type: Schema.Types.ObjectId, ref: 'BudgetItem', required: true },
    amount: { type: Number, required: true },
    description: { type: String, required: true },
    allocatedToEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true }
  }]
}, { timestamps: true });

const SettlementSchema = new Schema<ISettlement>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  type: { type: String, enum: ['RETURN', 'REIMBURSEMENT'], required: true },
  amount: { type: Number, required: true },
  paymentMode: { type: String, required: true },
  transactionRef: String,
  notes: String,
  settledAt: { type: Date, default: Date.now },
  approvedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

const LedgerTransactionSchema = new Schema<ILedgerTransaction>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
  transactionType: { type: String, enum: ['DISBURSED', 'EXPENSE', 'RETURN', 'REIMBURSEMENT'], required: true },
  amount: { type: Number, required: true },
  debit: { type: Number, default: 0 },
  credit: { type: Number, default: 0 },
  runningBalance: { type: Number, required: true },
  budgetItemId: { type: Schema.Types.ObjectId, ref: 'BudgetItem' },
  category: { type: String, required: true },
  description: { type: String, required: true },
  relatedRequestId: { type: Schema.Types.ObjectId, ref: 'FundRequest' },
  relatedExpenseId: { type: Schema.Types.ObjectId, ref: 'Expense' },
  relatedSettlementId: { type: Schema.Types.ObjectId, ref: 'Settlement' },
  date: { type: Date, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

const ProjectDaybookSchema = new Schema<IProjectDaybook>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
  date: { type: Date, required: true },
  transactionType: { type: String, required: true },
  referenceId: { type: Schema.Types.ObjectId, required: true },
  amount: { type: Number, required: true },
  details: { type: String, required: true }
}, { timestamps: true });

const AuditLogSchema = new Schema<IAuditLog>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true },
  resource: { type: String, required: true },
  resourceId: { type: Schema.Types.ObjectId },
  beforeValue: Schema.Types.Mixed,
  afterValue: Schema.Types.Mixed,
  timestamp: { type: Date, default: Date.now }
});

const VendorSchema = new Schema<IVendor>({
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true },
  code: { type: String, required: true },
  contactDetails: String,
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' }
}, { timestamps: true });


// Export Mongoose Models
export const Company: Model<ICompany> = mongoose.models.Company || mongoose.model<ICompany>('Company', CompanySchema);
export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
export const Employee: Model<IEmployee> = mongoose.models.Employee || mongoose.model<IEmployee>('Employee', EmployeeSchema);
export const SiteAssignment: Model<ISiteAssignment> = mongoose.models.SiteAssignment || mongoose.model<ISiteAssignment>('SiteAssignment', SiteAssignmentSchema);
export const Project: Model<IProject> = mongoose.models.Project || mongoose.model<IProject>('Project', ProjectSchema);
export const Site: Model<ISite> = mongoose.models.Site || mongoose.model<ISite>('Site', SiteSchema);
export const Budget: Model<IBudget> = mongoose.models.Budget || mongoose.model<IBudget>('Budget', BudgetSchema);
export const BudgetItem: Model<IBudgetItem> = mongoose.models.BudgetItem || mongoose.model<IBudgetItem>('BudgetItem', BudgetItemSchema);
export const BudgetRevision: Model<IBudgetRevision> = mongoose.models.BudgetRevision || mongoose.model<IBudgetRevision>('BudgetRevision', BudgetRevisionSchema);
export const FundRequest: Model<IFundRequest> = mongoose.models.FundRequest || mongoose.model<IFundRequest>('FundRequest', FundRequestSchema);
export const Disbursement: Model<IDisbursement> = mongoose.models.Disbursement || mongoose.model<IDisbursement>('Disbursement', DisbursementSchema);
export const Expense: Model<IExpense> = mongoose.models.Expense || mongoose.model<IExpense>('Expense', ExpenseSchema);
export const Settlement: Model<ISettlement> = mongoose.models.Settlement || mongoose.model<ISettlement>('Settlement', SettlementSchema);
export const LedgerTransaction: Model<ILedgerTransaction> = mongoose.models.LedgerTransaction || mongoose.model<ILedgerTransaction>('LedgerTransaction', LedgerTransactionSchema);
export const ProjectDaybook: Model<IProjectDaybook> = mongoose.models.ProjectDaybook || mongoose.model<IProjectDaybook>('ProjectDaybook', ProjectDaybookSchema);
export const AuditLog: Model<IAuditLog> = mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
export const Vendor: Model<IVendor> = mongoose.models.Vendor || mongoose.model<IVendor>('Vendor', VendorSchema);
