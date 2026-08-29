import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from './utils/db';
import {
  Company, User, Employee, Project, Site, SiteAssignment,
  Budget, BudgetItem, FundRequest, Disbursement, Expense, Settlement, LedgerTransaction, ProjectDaybook
} from './models';

async function runSeed() {
  console.log('Starting Database Seeding...');
  await connectDB();

  // Clear existing databases for clean seeding
  await Promise.all([
    Company.deleteMany({}),
    User.deleteMany({}),
    Employee.deleteMany({}),
    Project.deleteMany({}),
    Site.deleteMany({}),
    SiteAssignment.deleteMany({}),
    Budget.deleteMany({}),
    BudgetItem.deleteMany({}),
    FundRequest.deleteMany({}),
    Disbursement.deleteMany({}),
    Expense.deleteMany({}),
    Settlement.deleteMany({}),
    LedgerTransaction.deleteMany({}),
    ProjectDaybook.deleteMany({})
  ]);

  console.log('Cleared existing collections.');

  // 1. Create Company
  const company = await Company.create({
    name: 'Craft Engineering Solutions',
    code: 'CES',
    status: 'ACTIVE'
  });
  console.log(`Created Company: ${company.name} [${company.code}]`);

  // 2. Hash default password
  const passwordHash = bcrypt.hashSync('Password123', 10);

  // 3. Create Users
  const userRoles = [
    { name: 'Super Admin', email: 'admin@ces.com', role: 'SUPER_ADMIN', permissions: ['*'] },
    { name: 'Director User', email: 'director@ces.com', role: 'DIRECTOR', permissions: ['budget:create', 'budget:approve', 'request:approve', 'expense:verify', 'report:view', 'audit:view'] },
    { name: 'Accounts User', email: 'accounts@ces.com', role: 'ACCOUNTS', permissions: ['request:approve', 'disburse:create', 'expense:verify', 'settle:create', 'report:view'] },
    { name: 'Project Manager User', email: 'pm@ces.com', role: 'PROJECT_MANAGER', permissions: ['request:create', 'request:approve', 'expense:create', 'report:view'] },
    { name: 'Site Manager User', email: 'sm@ces.com', role: 'SITE_MANAGER', permissions: ['request:create', 'request:approve', 'expense:create'] }
  ];

  const createdUsers: any = {};
  for (const r of userRoles) {
    const user = await User.create({
      name: r.name,
      email: r.email,
      passwordHash,
      companyId: company._id,
      role: r.role,
      permissions: r.permissions,
      status: 'ACTIVE'
    });
    createdUsers[r.role] = user;
    console.log(`Created User: ${user.name} (${user.role})`);
  }

  // 4. Create Project & Site
  const project = await Project.create({
    companyId: company._id,
    name: 'BINA Refinery Project',
    code: 'BINA',
    status: 'ACTIVE'
  });
  console.log(`Created Project: ${project.name} (${project.code})`);

  const site = await Site.create({
    projectId: project._id,
    name: 'Main Site - Unit A',
    code: 'UNIT-A',
    status: 'ACTIVE'
  });
  console.log(`Created Site: ${site.name}`);

  // 5. Create Employees
  const employeeData = [
    {
      name: 'Motilal Mahto',
      uniqueId: 'CES-STF-0144',
      personType: 'STAFF',
      designation: 'Supervisor',
      department: 'Operations',
      mobile: '9876543210',
      email: 'motilal@ces.com',
      joiningDate: new Date('2024-01-15'),
      photoUrl: '/uploads/motilal.jpg',
      bankDetails: { bankName: 'SBI', accountNo: '12345678901', ifscCode: 'SBIN0001234' },
      status: 'ACTIVE',
      location: 'Ranchi'
    },
    {
      name: 'Ramji Kumar',
      uniqueId: 'CES-LBR-1305',
      personType: 'LABOUR',
      designation: 'Rigger',
      department: 'Rigging/Erection',
      mobile: '9876543211',
      joiningDate: new Date('2024-02-10'),
      photoUrl: '/uploads/ramji.jpg',
      bankDetails: { bankName: 'PNB', accountNo: '98765432109', ifscCode: 'PUNB0123456' },
      status: 'ACTIVE',
      location: 'Mumbai'
    }
  ];

  const employees: any = [];
  for (const empInfo of employeeData) {
    const emp = await Employee.create({
      ...empInfo,
      companyId: company._id,
      currentProjectId: project._id,
      currentSiteId: site._id
    });
    employees.push(emp);
    console.log(`Created Employee: ${emp.name} [${emp.uniqueId}]`);

    // Create Site Assignment History
    await SiteAssignment.create({
      employeeId: emp._id,
      projectId: project._id,
      siteId: site._id,
      startDate: emp.joiningDate,
      assignedBy: createdUsers.SUPER_ADMIN._id,
      status: 'ACTIVE'
    });
  }

  const budgetItemsRaw = [
    { sr: 1, heading: 'SALARY', desc: 'STAFF SALARY', uom: 'MAN-MONTH', qty: 400, rate: 30000 },
    { sr: 2, heading: 'SALARY', desc: 'LABOUR WAGES', uom: 'MAN-MONTH', qty: 500, rate: 15000 },
    { sr: 3, heading: 'SALARY', desc: 'ADVANCE SALARY', uom: 'LS', qty: 1, rate: 50000 },
    { sr: 4, heading: 'TRANSPORT', desc: 'BUS', uom: 'NOS', qty: 6, rate: 140000 },
    { sr: 5, heading: 'TRANSPORT', desc: 'CAR', uom: 'NOS', qty: 8, rate: 65000 },
    { sr: 6, heading: 'TRANSPORT', desc: 'LABOUR BUS', uom: 'NOS', qty: 6, rate: 100000 },
    { sr: 7, heading: 'HRA', desc: 'HRA LABOR', uom: 'NOS', qty: 120, rate: 4000 },
    { sr: 8, heading: 'HRA', desc: 'HRA STAFF', uom: 'NOS', qty: 12, rate: 15000 },
    { sr: 9, heading: 'PPE', desc: 'HELMET', uom: 'NOS', qty: 50, rate: 150 },
    { sr: 10, heading: 'PPE', desc: 'SHOE', uom: 'PAIR', qty: 100, rate: 800 },
    { sr: 11, heading: 'PPE', desc: 'COVERALL', uom: 'NOS', qty: 150, rate: 800 },
    { sr: 12, heading: 'MESS', desc: 'STAFF MESS', uom: 'MONTH', qty: 13, rate: 6500 },
    { sr: 13, heading: 'MISC', desc: 'SITE MISC', uom: 'MONTH', qty: 13, rate: 5000 },
    { sr: 14, heading: 'MISC', desc: 'STAFF UTENSILS, OTHERS', uom: 'LS', qty: 1, rate: 100000 },
    { sr: 15, heading: 'MISC', desc: 'TOOLS', uom: 'LS', qty: 1, rate: 100000 }
  ];

  let calculatedTotal = 0;
  for (const raw of budgetItemsRaw) {
    calculatedTotal += raw.qty * raw.rate * 100;
  }

  // 6. Create BINA Project Budget & Items
  const budget = await Budget.create({
    projectId: project._id,
    companyId: company._id,
    totalAmount: calculatedTotal,
    status: 'APPROVED'
  });

  const budgetItems: any = [];
  for (const raw of budgetItemsRaw) {
    const amt = raw.qty * raw.rate * 100; // in paise
    const item = await BudgetItem.create({
      budgetId: budget._id,
      sr: raw.sr,
      heading: raw.heading,
      description: raw.desc,
      uom: raw.uom,
      qty: raw.qty,
      rate: raw.rate * 100,
      originalAmount: amt,
      revisedAmount: amt
    });
    budgetItems.push(item);
  }
  console.log(`Created ${budgetItemsRaw.length} Budget Line Items for BINA Project`);

  // 7. Seed Sample Fund Transactions (Disbursement, Expense, Settlement)
  // Let's create an approved Fund Request for PPE (Shoe) for Motilal Mahto
  const shoeBudgetItem = budgetItems.find((bi: any) => bi.sr === 10); // PPE Shoe
  const salaryBudgetItem = budgetItems.find((bi: any) => bi.sr === 1); // Salary

  // Request 1: PPE shoe budget, requested by Motilal, approved, disbursed, spent, settled
  const fundReq1 = await FundRequest.create({
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    requestedForEmployeeId: employees[0]._id, // Motilal
    requestedByUserId: createdUsers.SITE_MANAGER._id,
    amount: 16000 * 100, // 16,000 INR (20 pairs * 800)
    category: 'PPE',
    budgetItemId: shoeBudgetItem._id,
    description: 'Procurement of 20 pairs of shoes for site labor',
    status: 'SETTLED',
    currentStep: 4,
    approvalChain: [
      { step: 1, role: 'SITE_MANAGER', userId: createdUsers.SITE_MANAGER._id, status: 'APPROVED', comment: 'Immediate site requirement' },
      { step: 2, role: 'PROJECT_MANAGER', userId: createdUsers.PROJECT_MANAGER._id, status: 'APPROVED', comment: 'Recommended' },
      { step: 3, role: 'ACCOUNTS', userId: createdUsers.ACCOUNTS._id, status: 'APPROVED', comment: 'Fund allocated' }
    ]
  });

  // Disbursement for Request 1
  const disb1 = await Disbursement.create({
    fundRequestId: fundReq1._id,
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    paidToEmployeeId: employees[0]._id,
    amount: 16000 * 100,
    paymentMode: 'BANK_TRANSFER',
    transactionRef: 'TXN-90234123',
    paidByUserId: createdUsers.ACCOUNTS._id
  });

  // Ledger for Disbursement 1
  await LedgerTransaction.create({
    companyId: company._id,
    employeeId: employees[0]._id,
    projectId: project._id,
    siteId: site._id,
    transactionType: 'DISBURSED',
    amount: 16000 * 100,
    debit: 16000 * 100,
    credit: 0,
    runningBalance: 16000 * 100,
    budgetItemId: shoeBudgetItem._id,
    category: 'PPE',
    description: 'Disbursement for: Procurement of 20 pairs of shoes for site labor',
    relatedRequestId: fundReq1._id,
    date: new Date(),
    createdBy: createdUsers.ACCOUNTS._id
  });

  // Expense Submission & Settlement for Request 1 (Invoice matches amount)
  const exp1 = await Expense.create({
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    submittedByEmployeeId: employees[0]._id,
    totalAmount: 16000 * 100,
    category: 'PPE',
    description: 'Shoe procurement vendor bill',
    status: 'APPROVED',
    attachments: ['/uploads/invoice-shoe.pdf'],
    lineItems: [{
      budgetItemId: shoeBudgetItem._id,
      amount: 16000 * 100,
      description: 'Vendor payment for 20 pairs of shoes',
      allocatedToEmployeeId: employees[0]._id
    }]
  });

  // Ledger for Expense 1
  await LedgerTransaction.create({
    companyId: company._id,
    employeeId: employees[0]._id,
    projectId: project._id,
    siteId: site._id,
    transactionType: 'EXPENSE',
    amount: 16000 * 100,
    debit: 0,
    credit: 16000 * 100,
    runningBalance: 0, // fully settled
    budgetItemId: shoeBudgetItem._id,
    category: 'PPE',
    description: 'Expense Settlement: Shoe procurement vendor bill',
    relatedExpenseId: exp1._id,
    date: new Date(),
    createdBy: createdUsers.ACCOUNTS._id
  });

  // Project Daybook entries
  await ProjectDaybook.create({
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    date: new Date(),
    transactionType: 'DISBURSEMENT',
    referenceId: disb1._id,
    amount: 16000 * 100,
    details: 'Disbursement to Motilal Mahto for Shoe procurement'
  });

  await ProjectDaybook.create({
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    date: new Date(),
    transactionType: 'EXPENSE',
    referenceId: exp1._id,
    amount: 16000 * 100,
    details: 'Expense verified for Shoe procurement'
  });

  // Request 2: Salary Advance for Ramji Kumar (Outstanding advance of 5000 INR)
  const fundReq2 = await FundRequest.create({
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    requestedForEmployeeId: employees[1]._id, // Ramji
    requestedByUserId: createdUsers.PROJECT_MANAGER._id,
    amount: 5000 * 100,
    category: 'SALARY',
    budgetItemId: salaryBudgetItem._id,
    description: 'Emergency Salary Advance request',
    status: 'DISBURSED',
    currentStep: 4,
    approvalChain: [
      { step: 1, role: 'PROJECT_MANAGER', userId: createdUsers.PROJECT_MANAGER._id, status: 'APPROVED', comment: 'Recommended' },
      { step: 2, role: 'ACCOUNTS', userId: createdUsers.ACCOUNTS._id, status: 'APPROVED', comment: 'Approved' }
    ]
  });

  const disb2 = await Disbursement.create({
    fundRequestId: fundReq2._id,
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    paidToEmployeeId: employees[1]._id,
    amount: 5000 * 100,
    paymentMode: 'UPI',
    transactionRef: 'UPI-302948123',
    paidByUserId: createdUsers.ACCOUNTS._id
  });

  await LedgerTransaction.create({
    companyId: company._id,
    employeeId: employees[1]._id,
    projectId: project._id,
    siteId: site._id,
    transactionType: 'DISBURSED',
    amount: 5000 * 100,
    debit: 5000 * 100,
    credit: 0,
    runningBalance: 5000 * 100, // Outstanding
    budgetItemId: salaryBudgetItem._id,
    category: 'SALARY',
    description: 'Disbursement: Emergency Salary Advance',
    relatedRequestId: fundReq2._id,
    date: new Date(),
    createdBy: createdUsers.ACCOUNTS._id
  });

  await ProjectDaybook.create({
    companyId: company._id,
    projectId: project._id,
    siteId: site._id,
    date: new Date(),
    transactionType: 'DISBURSEMENT',
    referenceId: disb2._id,
    amount: 5000 * 100,
    details: 'Disbursement to Ramji Kumar for Salary Advance'
  });

  console.log('Seeding Completed successfully!');
  mongoose.connection.close();
}

runSeed().catch((err) => {
  console.error('Seed error:', err);
  mongoose.connection.close();
});
