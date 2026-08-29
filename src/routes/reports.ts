import { Router, Response } from 'express';
import { ProjectDaybook, BudgetItem, LedgerTransaction, Budget, Project } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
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

// 1. Get Project Daybook
router.get('/daybook/:projectId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const daybook = await ProjectDaybook.find({
      projectId: projId,
      companyId: new mongoose.Types.ObjectId(companyId.toString())
    }).sort({ date: -1 });

    return res.json(daybook);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 2. Add Manual Daybook Entry
router.post('/daybook/:projectId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const { transactionType, amount, details, date } = req.body;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const log = new ProjectDaybook({
      companyId,
      projectId: projId,
      siteId: new mongoose.Types.ObjectId(), // Default general site reference
      date: date ? new Date(date) : new Date(),
      transactionType,
      referenceId: new mongoose.Types.ObjectId(), // Self-generated reference for manual entries
      amount: Math.round(parseFloat(amount) * 100), // in paise
      details
    });

    await log.save();
    return res.status(201).json(log);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 3. Budget vs Actual Summary (Server-side MongoDB aggregation)
router.get('/budget-vs-actual/:projectId', authenticate, async (req: AuthRequest, res: Response) => {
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

    const transactions = await LedgerTransaction.find({
      projectId: projId,
      companyId: new mongoose.Types.ObjectId(companyId.toString())
    });

    const itemsWithAnalytics = items.map((item) => {
      const itemTx = transactions.filter((t) => t.budgetItemId?.toString() === item._id.toString());
      
      let actualSpent = 0;
      let totalDisbursed = 0;

      for (const t of itemTx) {
        if (t.transactionType === 'EXPENSE') {
          actualSpent += t.credit;
        } else if (t.transactionType === 'DISBURSED') {
          totalDisbursed += t.debit;
        }
      }

      const balance = item.revisedAmount - actualSpent;

      return {
        _id: item._id,
        sr: item.sr,
        heading: item.heading,
        description: item.description,
        uom: item.uom,
        qty: item.qty,
        rate: item.rate,
        originalAmount: item.originalAmount,
        revisedAmount: item.revisedAmount,
        actualSpent,
        totalDisbursed,
        balance
      };
    });

    return res.json(itemsWithAnalytics);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 4. Category Cost Summary Report
router.get('/category-summary/:projectId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ error: 'Company scope missing' });

    const projId = await getProjectObjectId(projectId, companyId.toString());
    if (!projId) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const summary = await LedgerTransaction.aggregate([
      {
        $match: {
          projectId: projId,
          companyId: new mongoose.Types.ObjectId(companyId.toString()),
          transactionType: 'EXPENSE'
        }
      },
      {
        $group: {
          _id: '$category',
          totalSpent: { $sum: '$credit' }
        }
      }
    ]);

    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
