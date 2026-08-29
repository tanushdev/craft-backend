import { Router, Response } from 'express';
import { FundRequest, Disbursement, BudgetItem, LedgerTransaction, ProjectDaybook, Employee } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
import { runInTransaction } from '../utils/transaction';
import mongoose from 'mongoose';

const router = Router();

// Helper function: Calculate available to commit for a budget item
async function getAvailableToCommit(budgetItemId: string): Promise<number> {
  const item = await BudgetItem.findById(budgetItemId);
  if (!item) return 0;

  const transactions = await LedgerTransaction.find({ budgetItemId: new mongoose.Types.ObjectId(budgetItemId) });

  let actualSpent = 0;
  for (const tx of transactions) {
    if (tx.transactionType === 'EXPENSE') {
      actualSpent += tx.credit;
    }
  }

  const activeRequests = await FundRequest.find({
    budgetItemId: new mongoose.Types.ObjectId(budgetItemId),
    status: { $in: ['PENDING', 'APPROVED', 'PARTIALLY_DISBURSED'] }
  });

  const activeCommitments = activeRequests.reduce((acc, curr) => {
    return acc + curr.amount; 
  }, 0);

  return item.revisedAmount - actualSpent - activeCommitments;
}

// 1. Get List of Fund Requests
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.user?.companyId;
    const { status, projectId } = req.query;

    const query: any = { companyId: new mongoose.Types.ObjectId(companyId) };
    if (status) query.status = status;
    if (projectId) query.projectId = new mongoose.Types.ObjectId(projectId as string);

    const requests = await FundRequest.find(query)
      .populate('requestedForEmployeeId', 'name uniqueId designation')
      .populate('projectId', 'name code')
      .populate('siteId', 'name code')
      .populate('budgetItemId', 'heading description')
      .populate('requestedByUserId', 'name')
      .sort({ createdAt: -1 });

    return res.json(requests);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 2. Create Fund Request
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const {
      projectId,
      siteId,
      requestedForEmployeeId,
      amount,
      category,
      budgetItemId,
      description
    } = req.body;

    const companyId = req.user?.companyId;
    const amountInPaise = Math.round(parseFloat(amount) * 100);

    const available = await getAvailableToCommit(budgetItemId);
    if (amountInPaise > available) {
      return res.status(400).json({
        error: `Insufficient budget. Requested: ₹${amount}, Available to commit: ₹${(available / 100).toFixed(2)}`
      });
    }

    const amountVal = amountInPaise / 100;
    const approvalChain: any[] = [];
    
    if (amountVal <= 10000) {
      approvalChain.push({ step: 1, role: 'SITE_MANAGER', status: 'PENDING', timestamp: new Date() });
    } else if (amountVal <= 50000) {
      approvalChain.push({ step: 1, role: 'SITE_MANAGER', status: 'PENDING', timestamp: new Date() });
      approvalChain.push({ step: 2, role: 'PROJECT_MANAGER', status: 'PENDING', timestamp: new Date() });
    } else if (amountVal <= 200000) {
      approvalChain.push({ step: 1, role: 'PROJECT_MANAGER', status: 'PENDING', timestamp: new Date() });
      approvalChain.push({ step: 2, role: 'ACCOUNTS', status: 'PENDING', timestamp: new Date() });
    } else {
      approvalChain.push({ step: 1, role: 'PROJECT_MANAGER', status: 'PENDING', timestamp: new Date() });
      approvalChain.push({ step: 2, role: 'ACCOUNTS', status: 'PENDING', timestamp: new Date() });
      approvalChain.push({ step: 3, role: 'DIRECTOR', status: 'PENDING', timestamp: new Date() });
    }

    const fundRequest = new FundRequest({
      companyId,
      projectId: new mongoose.Types.ObjectId(projectId),
      siteId: new mongoose.Types.ObjectId(siteId),
      requestedForEmployeeId: new mongoose.Types.ObjectId(requestedForEmployeeId),
      requestedByUserId: new mongoose.Types.ObjectId(req.user?.userId),
      amount: amountInPaise,
      category,
      budgetItemId: new mongoose.Types.ObjectId(budgetItemId),
      description,
      status: 'PENDING',
      approvalChain,
      currentStep: 1
    });

    await fundRequest.save();
    return res.status(201).json(fundRequest);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 3. Approve/Reject Fund Request Step
router.post('/:id/approve', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const requestId = req.params.id;
    const { action, comment } = req.body;
    const companyId = req.user?.companyId;

    const request = await FundRequest.findOne({ _id: requestId, companyId });
    if (!request) {
      return res.status(404).json({ error: 'Fund request not found' });
    }

    if (request.status !== 'PENDING') {
      return res.status(400).json({ error: 'Request is already processed' });
    }

    const activeStepIndex = request.approvalChain.findIndex(
      (c) => c.step === request.currentStep && c.status === 'PENDING'
    );

    if (activeStepIndex === -1) {
      return res.status(400).json({ error: 'No active pending approval step found' });
    }

    const activeStep = request.approvalChain[activeStepIndex];

    if (req.user?.role !== 'SUPER_ADMIN' && req.user?.role !== activeStep.role) {
      return res.status(403).json({ error: `Requires role: ${activeStep.role}` });
    }

    const updatedRequest = await runInTransaction(async (session) => {
      if (action === 'REJECT') {
        activeStep.status = 'REJECTED';
        activeStep.userId = new mongoose.Types.ObjectId(req.user?.userId);
        activeStep.comment = comment;
        activeStep.timestamp = new Date();
        request.status = 'REJECTED';
      } else {
        activeStep.status = 'APPROVED';
        activeStep.userId = new mongoose.Types.ObjectId(req.user?.userId);
        activeStep.comment = comment;
        activeStep.timestamp = new Date();

        if (request.currentStep < request.approvalChain.length) {
          request.currentStep += 1;
        } else {
          request.status = 'APPROVED';
        }
      }

      await request.save({ session });
      return request;
    });

    return res.json(updatedRequest);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 4. Create Disbursement
router.post('/:id/disburse', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const requestId = req.params.id;
    const { amount, paymentMode, transactionRef } = req.body;
    const companyId = req.user?.companyId;

    const request = await FundRequest.findOne({ _id: requestId, companyId });
    if (!request) {
      return res.status(404).json({ error: 'Fund request not found' });
    }

    if (request.status !== 'APPROVED' && request.status !== 'PARTIALLY_DISBURSED') {
      return res.status(400).json({ error: 'Request is not in a disbursable state' });
    }

    const disburseAmountInPaise = Math.round(parseFloat(amount) * 100);

    const previousDisb = await Disbursement.find({ fundRequestId: request._id });
    const totalDisbursedSoFar = previousDisb.reduce((acc, curr) => acc + curr.amount, 0);

    if (totalDisbursedSoFar + disburseAmountInPaise > request.amount) {
      return res.status(400).json({ error: 'Disbursement amount exceeds requested amount' });
    }

    const disbursement = await runInTransaction(async (session) => {
      const disb = new Disbursement({
        fundRequestId: request._id,
        companyId,
        projectId: request.projectId,
        siteId: request.siteId,
        paidToEmployeeId: request.requestedForEmployeeId,
        amount: disburseAmountInPaise,
        paymentMode,
        transactionRef,
        paidByUserId: new mongoose.Types.ObjectId(req.user?.userId)
      });

      await disb.save({ session });

      if (totalDisbursedSoFar + disburseAmountInPaise === request.amount) {
        request.status = 'DISBURSED';
      } else {
        request.status = 'PARTIALLY_DISBURSED';
      }
      await request.save({ session });

      const lastTx = await LedgerTransaction.findOne(
        { employeeId: request.requestedForEmployeeId },
        null,
        session ? { session } : {}
      ).sort({ date: -1 });
      const currentBalance = lastTx ? lastTx.runningBalance : 0;

      const ledgerTx = new LedgerTransaction({
        companyId,
        employeeId: request.requestedForEmployeeId,
        projectId: request.projectId,
        siteId: request.siteId,
        transactionType: 'DISBURSED',
        amount: disburseAmountInPaise,
        debit: disburseAmountInPaise,
        credit: 0,
        runningBalance: currentBalance + disburseAmountInPaise,
        budgetItemId: request.budgetItemId,
        category: request.category,
        description: `Disbursement: ${request.description}`,
        relatedRequestId: request._id,
        date: new Date(),
        createdBy: new mongoose.Types.ObjectId(req.user?.userId)
      });
      await ledgerTx.save({ session });

      const employee = await Employee.findById(request.requestedForEmployeeId, null, session ? { session } : {});
      const daybook = new ProjectDaybook({
        companyId,
        projectId: request.projectId,
        siteId: request.siteId,
        date: new Date(),
        transactionType: 'DISBURSEMENT',
        referenceId: disb._id,
        amount: disburseAmountInPaise,
        details: `Disbursement of ₹${(disburseAmountInPaise / 100).toFixed(2)} to ${employee?.name || 'employee'} for ${request.category}`
      });
      await daybook.save({ session });

      return disb;
    });

    return res.status(201).json(disbursement);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
