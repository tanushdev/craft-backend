import { Router, Response } from 'express';
import { Employee, SiteAssignment, Company, LedgerTransaction } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
import { runInTransaction } from '../utils/transaction';
import mongoose from 'mongoose';

const router = Router();

// Get next unique employee ID
async function generateUniqueId(companyId: string, personType: string): Promise<string> {
  const company = await Company.findById(companyId);
  if (!company) throw new Error('Company not found');

  const companyCode = company.code;
  const personTypeCode = personType === 'STAFF' ? 'STF' : 'LBR';

  const prefix = `${companyCode}-${personTypeCode}-`;
  const latestEmp = await Employee.findOne({
    companyId: new mongoose.Types.ObjectId(companyId),
    uniqueId: new RegExp(`^${prefix}`)
  }).sort({ uniqueId: -1 });

  let sequence = 1;
  if (latestEmp) {
    const parts = latestEmp.uniqueId.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) {
      sequence = lastNum + 1;
    }
  }

  const paddedSequence = String(sequence).padStart(4, '0');
  return `${companyCode}-${personTypeCode}-${paddedSequence}`;
}

// 1. Onboard Employee/Labour
router.post('/onboard', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const {
      personType,
      name,
      designation,
      department,
      mobile,
      email,
      joiningDate,
      currentProjectId,
      currentSiteId,
      reportingManager,
      bankDetails,
      photoUrl,
      idProofDocs,
      emergencyContact,
      notes,
      location
    } = req.body;

    const companyId = req.user?.companyId;
    if (!companyId) {
      return res.status(400).json({ error: 'Company scope missing from session' });
    }

    const uniqueId = await generateUniqueId(companyId, personType);

    const employee = await runInTransaction(async (session) => {
      const emp = new Employee({
        companyId,
        uniqueId,
        personType,
        name,
        designation,
        department,
        mobile,
        email,
        joiningDate: new Date(joiningDate),
        currentProjectId: currentProjectId ? new mongoose.Types.ObjectId(currentProjectId) : undefined,
        currentSiteId: currentSiteId ? new mongoose.Types.ObjectId(currentSiteId) : undefined,
        reportingManager,
        bankDetails,
        photoUrl: photoUrl || '/uploads/placeholder.jpg',
        idProofDocs: idProofDocs || [],
        emergencyContact,
        notes,
        status: 'ACTIVE',
        location
      });

      await emp.save({ session });

      if (currentProjectId && currentSiteId) {
        const assignment = new SiteAssignment({
          employeeId: emp._id,
          projectId: new mongoose.Types.ObjectId(currentProjectId),
          siteId: new mongoose.Types.ObjectId(currentSiteId),
          startDate: new Date(joiningDate),
          assignedBy: new mongoose.Types.ObjectId(req.user?.userId || ''),
          status: 'ACTIVE'
        });
        await assignment.save({ session });
      }

      return emp;
    });

    return res.status(201).json(employee);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 2. Get Employee List
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.user?.companyId;
    const { search, personType, projectId, siteId } = req.query;

    const query: any = { companyId: new mongoose.Types.ObjectId(companyId) };

    if (personType) {
      query.personType = personType;
    }
    if (projectId) {
      query.currentProjectId = new mongoose.Types.ObjectId(projectId as string);
    }
    if (siteId) {
      query.currentSiteId = new mongoose.Types.ObjectId(siteId as string);
    }
    if (search) {
      query.$or = [
        { name: new RegExp(search as string, 'i') },
        { uniqueId: new RegExp(search as string, 'i') },
        { designation: new RegExp(search as string, 'i') }
      ];
    }

    const employees = await Employee.find(query)
      .populate('currentProjectId', 'name code')
      .populate('currentSiteId', 'name code')
      .sort({ createdAt: -1 });

    return res.json(employees);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 3. Move Site Assignment (History)
router.post('/:id/assign-site', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = req.params.id;
    const { projectId, siteId, startDate } = req.body;
    const companyId = req.user?.companyId;

    const employee = await Employee.findOne({ _id: employeeId, companyId });
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const result = await runInTransaction(async (session) => {
      await SiteAssignment.updateMany(
        { employeeId: employee._id, status: 'ACTIVE' },
        { $set: { status: 'COMPLETED', endDate: new Date() } },
        { session }
      );

      const newAssignment = new SiteAssignment({
        employeeId: employee._id,
        projectId: new mongoose.Types.ObjectId(projectId),
        siteId: new mongoose.Types.ObjectId(siteId),
        startDate: new Date(startDate || Date.now()),
        assignedBy: new mongoose.Types.ObjectId(req.user?.userId || ''),
        status: 'ACTIVE'
      });
      await newAssignment.save({ session });

      employee.currentProjectId = new mongoose.Types.ObjectId(projectId);
      employee.currentSiteId = new mongoose.Types.ObjectId(siteId);
      await employee.save({ session });

      return employee;
    });

    return res.json({ message: 'Site assignment updated successfully', employee: result });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 4. Get Site Assignment History
router.get('/:id/assignment-history', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = req.params.id;
    const companyId = req.user?.companyId;

    const employee = await Employee.findOne({ _id: employeeId, companyId });
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const history = await SiteAssignment.find({ employeeId: employee._id })
      .populate('projectId', 'name code')
      .populate('siteId', 'name code')
      .populate('assignedBy', 'name')
      .sort({ startDate: -1 });

    return res.json(history);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 5. Employee 360° Financial Profile
router.get('/:id/financial-profile', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const employeeId = req.params.id;
    const companyId = req.user?.companyId;

    const employee = await Employee.findOne({ _id: employeeId, companyId })
      .populate('currentProjectId', 'name code')
      .populate('currentSiteId', 'name code');

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const transactions = await LedgerTransaction.find({
      employeeId: employee._id,
      companyId: new mongoose.Types.ObjectId(companyId)
    }).sort({ date: 1 });

    let totalDisbursed = 0;
    let totalExpensesApproved = 0;
    let totalReturned = 0;
    let totalReimbursed = 0;

    const categoryBreakdown: { [key: string]: number } = {};

    const ledger = transactions.map((tx) => {
      if (tx.transactionType === 'DISBURSED') {
        totalDisbursed += tx.amount;
      } else if (tx.transactionType === 'EXPENSE') {
        totalExpensesApproved += tx.amount;
        categoryBreakdown[tx.category] = (categoryBreakdown[tx.category] || 0) + tx.amount;
      } else if (tx.transactionType === 'RETURN') {
        totalReturned += tx.amount;
      } else if (tx.transactionType === 'REIMBURSEMENT') {
        totalReimbursed += tx.amount;
      }

      return {
        _id: tx._id,
        date: tx.date,
        transactionType: tx.transactionType,
        description: tx.description,
        debit: tx.debit,
        credit: tx.credit,
        runningBalance: tx.runningBalance,
        category: tx.category
      };
    });

    const outstandingAdvance = totalDisbursed + totalReimbursed - totalExpensesApproved - totalReturned;
    const reimbursementDue = outstandingAdvance < 0 ? Math.abs(outstandingAdvance) : 0;
    const actualOutstanding = outstandingAdvance > 0 ? outstandingAdvance : 0;

    const summary = {
      totalDisbursed,
      totalExpensesApproved,
      totalReturned,
      totalReimbursed,
      outstandingAdvance: actualOutstanding,
      reimbursementDue,
      totalCostToCompany: totalExpensesApproved
    };

    return res.json({
      employee,
      summary,
      categoryBreakdown,
      ledger: ledger.reverse()
    });

  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
