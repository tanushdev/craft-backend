import { Router, Response } from 'express';
import { Budget, BudgetItem, BudgetRevision, Project, AuditLog } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
import { runInTransaction } from '../utils/transaction';
import mongoose from 'mongoose';

const router = Router();

// Helper to resolve projectId to ObjectId (handles both ObjectId string and Project Code string like 'BINA')
async function getProjectObjectId(projectId: string, companyId: string): Promise<mongoose.Types.ObjectId | null> {
  if (mongoose.Types.ObjectId.isValid(projectId)) {
    return new mongoose.Types.ObjectId(projectId);
  }
  const proj = await Project.findOne({ code: projectId, companyId: new mongoose.Types.ObjectId(companyId) });
  return proj ? (proj._id as mongoose.Types.ObjectId) : null;
}

// 1. Get Project Budget Details
router.get('/:projectId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const budget = await Budget.findOne({ projectId: projId, companyId });
    if (!budget) {
      return res.status(404).json({ error: 'Budget not found for this project' });
    }

    const items = await BudgetItem.find({ budgetId: budget._id }).sort({ sr: 1 });

    return res.json({ budget, items });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 2. Import Budget via Excel/JSON Data
router.post('/import/:projectId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const { items } = req.body;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const project = await Project.findOne({ _id: projId, companyId });
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const result = await runInTransaction(async (session) => {
      let budget = await Budget.findOne({ projectId: project._id, companyId });
      if (budget) {
        await BudgetItem.deleteMany({ budgetId: budget._id }, { session });
      } else {
        budget = new Budget({
          projectId: project._id,
          companyId: new mongoose.Types.ObjectId(companyId.toString()),
          totalAmount: 0,
          status: 'APPROVED'
        });
      }

      let calculatedTotal = 0;
      const itemsToSave = items.map((item: any) => {
        const amt = item.qty * item.rate * 100;
        calculatedTotal += amt;
        return {
          budgetId: budget?._id,
          sr: item.sr,
          heading: item.heading,
          description: item.description,
          uom: item.uom,
          qty: item.qty,
          rate: item.rate * 100,
          originalAmount: amt,
          revisedAmount: amt
        };
      });

      budget.totalAmount = calculatedTotal;
      await budget.save({ session });
      await BudgetItem.insertMany(itemsToSave, { session });

      await AuditLog.create([{
        companyId: new mongoose.Types.ObjectId(companyId.toString()),
        userId: new mongoose.Types.ObjectId(req.user?.userId),
        action: 'BUDGET_IMPORT',
        resource: 'Budget',
        resourceId: budget._id,
        afterValue: { totalAmount: calculatedTotal, itemsCount: itemsToSave.length }
      }], { session });

      return budget;
    });

    return res.status(201).json({ message: 'Budget imported successfully', budget: result });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 3. Request Budget Revision
router.post('/:projectId/revision', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const { reason, items } = req.body;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const budget = await Budget.findOne({ projectId: projId, companyId });
    if (!budget) {
      return res.status(404).json({ error: 'Budget not found' });
    }

    const result = await runInTransaction(async (session) => {
      const revision = new BudgetRevision({
        budgetId: budget._id,
        reason,
        requestedBy: new mongoose.Types.ObjectId(req.user?.userId),
        status: 'APPROVED',
        items: items.map((i: any) => ({
          budgetItemId: new mongoose.Types.ObjectId(i.budgetItemId),
          amountChange: i.amountChange * 100
        }))
      });

      await revision.save({ session });

      for (const revItem of revision.items) {
        const budgetItem = await BudgetItem.findById(revItem.budgetItemId);
        if (budgetItem) {
          budgetItem.revisedAmount += revItem.amountChange;
          await budgetItem.save({ session });
        }
      }

      const totalRevisionAmt = revision.items.reduce((acc, curr) => acc + curr.amountChange, 0);
      budget.totalAmount += totalRevisionAmt;
      budget.status = 'REVISED';
      await budget.save({ session });

      return revision;
    });

    return res.status(201).json({ message: 'Budget revision applied successfully', revision: result });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 4. Initialize Budget Manually
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.body;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    let budget = await Budget.findOne({ projectId: projId, companyId });
    if (budget) {
      return res.status(400).json({ error: 'Budget already initialized for this project' });
    }

    budget = new Budget({
      projectId: projId,
      companyId: new mongoose.Types.ObjectId(companyId.toString()),
      totalAmount: 0,
      status: 'APPROVED'
    });

    await budget.save();
    return res.status(201).json(budget);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 5. Add New Sector / Line Item to Budget
router.post('/:projectId/items', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const { sr, heading, description, uom, qty, rate } = req.body;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const result = await runInTransaction(async (session) => {
      let budget = await Budget.findOne({ projectId: projId, companyId });
      if (!budget) {
        budget = new Budget({
          projectId: projId,
          companyId: new mongoose.Types.ObjectId(companyId.toString()),
          totalAmount: 0,
          status: 'APPROVED'
        });
        await budget.save({ session });
      }

      const itemAmount = Math.round(parseFloat(qty) * parseFloat(rate) * 100);

      const item = new BudgetItem({
        budgetId: budget._id,
        sr: parseInt(sr, 10),
        heading,
        description,
        uom,
        qty: parseFloat(qty),
        rate: Math.round(parseFloat(rate) * 100),
        originalAmount: itemAmount,
        revisedAmount: itemAmount
      });

      await item.save({ session });

      budget.totalAmount += itemAmount;
      await budget.save({ session });

      return { item, budget };
    });

    return res.status(201).json(result);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
