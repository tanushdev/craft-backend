import { Router, Response } from 'express';
import { Expense, Settlement, LedgerTransaction, ProjectDaybook, Employee, FundRequest } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
import { runInTransaction } from '../utils/transaction';
import mongoose from 'mongoose';

const router = Router();

// 1. Submit Expense
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const {
      projectId,
      siteId,
      submittedByEmployeeId,
      totalAmount,
      category,
      description,
      attachments,
      lineItems
    } = req.body;

    const companyId = req.user?.companyId;
    const totalAmountInPaise = Math.round(parseFloat(totalAmount) * 100);

    const expense = await runInTransaction(async (session) => {
      const exp = new Expense({
        companyId,
        projectId: new mongoose.Types.ObjectId(projectId),
        siteId: new mongoose.Types.ObjectId(siteId),
        submittedByEmployeeId: new mongoose.Types.ObjectId(submittedByEmployeeId),
        totalAmount: totalAmountInPaise,
        category,
        description,
        status: 'PENDING',
        attachments: attachments || [],
        lineItems: lineItems.map((item: any) => ({
          budgetItemId: new mongoose.Types.ObjectId(item.budgetItemId),
          amount: Math.round(parseFloat(item.amount) * 100),
          description: item.description,
          allocatedToEmployeeId: new mongoose.Types.ObjectId(item.allocatedToEmployeeId)
        }))
      });

      await exp.save({ session });
      return exp;
    });

    return res.status(201).json(expense);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 2. Get Expenses list
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.user?.companyId;
    const { status, projectId } = req.query;

    const query: any = { companyId: new mongoose.Types.ObjectId(companyId) };
    if (status) query.status = status;
    if (projectId) query.projectId = new mongoose.Types.ObjectId(projectId as string);

    const expenses = await Expense.find(query)
      .populate('submittedByEmployeeId', 'name uniqueId designation')
      .populate('projectId', 'name code')
      .populate('siteId', 'name code')
      .populate('lineItems.allocatedToEmployeeId', 'name uniqueId')
      .sort({ createdAt: -1 });

    return res.json(expenses);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 3. Approve Expense (Settlement flow)
router.post('/:id/approve', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const expenseId = req.params.id;
    const companyId = req.user?.companyId;

    const expense = await Expense.findOne({ _id: expenseId, companyId });
    if (!expense) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    if (expense.status !== 'PENDING') {
      return res.status(400).json({ error: 'Expense is already processed' });
    }

    const updatedExpense = await runInTransaction(async (session) => {
      expense.status = 'APPROVED';
      await expense.save({ session });

      for (const item of expense.lineItems) {
        const allocatedEmployeeId = item.allocatedToEmployeeId;

        // Query within the session if active
        const lastTx = await LedgerTransaction.findOne(
          { employeeId: allocatedEmployeeId },
          null,
          session ? { session } : {}
        ).sort({ date: -1 });
        const currentBalance = lastTx ? lastTx.runningBalance : 0;

        const ledgerTx = new LedgerTransaction({
          companyId,
          employeeId: allocatedEmployeeId,
          projectId: expense.projectId,
          siteId: expense.siteId,
          transactionType: 'EXPENSE',
          amount: item.amount,
          debit: 0,
          credit: item.amount,
          runningBalance: currentBalance - item.amount,
          budgetItemId: item.budgetItemId,
          category: expense.category,
          description: `Expense Settled: ${item.description}`,
          relatedExpenseId: expense._id,
          date: new Date(),
          createdBy: new mongoose.Types.ObjectId(req.user?.userId)
        });
        await ledgerTx.save({ session });
      }

      const submitter = await Employee.findById(expense.submittedByEmployeeId, null, session ? { session } : {});
      const daybook = new ProjectDaybook({
        companyId,
        projectId: expense.projectId,
        siteId: expense.siteId,
        date: new Date(),
        transactionType: 'EXPENSE',
        referenceId: expense._id,
        amount: expense.totalAmount,
        details: `Approved expense of ₹${(expense.totalAmount / 100).toFixed(2)} submitted by ${submitter?.name}`
      });
      await daybook.save({ session });

      return expense;
    });

    return res.json(updatedExpense);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 4. Create Settlement (Return or Reimbursement)
router.post('/settlement', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { employeeId, type, amount, paymentMode, transactionRef, notes } = req.body;
    const companyId = req.user?.companyId;

    const employee = await Employee.findOne({ _id: employeeId, companyId });
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const amountInPaise = Math.round(parseFloat(amount) * 100);

    const settlement = await runInTransaction(async (session) => {
      const sett = new Settlement({
        companyId,
        employeeId: employee._id,
        type,
        amount: amountInPaise,
        paymentMode,
        transactionRef,
        notes,
        approvedByUserId: new mongoose.Types.ObjectId(req.user?.userId)
      });
      await sett.save({ session });

      const lastTx = await LedgerTransaction.findOne(
        { employeeId: employee._id },
        null,
        session ? { session } : {}
      ).sort({ date: -1 });
      const currentBalance = lastTx ? lastTx.runningBalance : 0;

      let newBalance = currentBalance;
      let debit = 0;
      let credit = 0;

      if (type === 'RETURN') {
        credit = amountInPaise;
        newBalance = currentBalance - amountInPaise;
      } else {
        debit = amountInPaise;
        newBalance = currentBalance + amountInPaise;
      }

      const ledgerTx = new LedgerTransaction({
        companyId,
        employeeId: employee._id,
        projectId: employee.currentProjectId || new mongoose.Types.ObjectId(),
        siteId: employee.currentSiteId || new mongoose.Types.ObjectId(),
        transactionType: type === 'RETURN' ? 'RETURN' : 'REIMBURSEMENT',
        amount: amountInPaise,
        debit,
        credit,
        runningBalance: newBalance,
        category: 'SETTLEMENT',
        description: `Settlement: ${type} - ${notes || ''}`,
        relatedSettlementId: sett._id,
        date: new Date(),
        createdBy: new mongoose.Types.ObjectId(req.user?.userId)
      });
      await ledgerTx.save({ session });

      const daybook = new ProjectDaybook({
        companyId,
        projectId: employee.currentProjectId || new mongoose.Types.ObjectId(),
        siteId: employee.currentSiteId || new mongoose.Types.ObjectId(),
        date: new Date(),
        transactionType: 'SETTLEMENT',
        referenceId: sett._id,
        amount: amountInPaise,
        details: `${type} settlement of ₹${(amountInPaise / 100).toFixed(2)} with ${employee.name}`
      });
      await daybook.save({ session });

      return sett;
    });

    return res.status(201).json(settlement);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
