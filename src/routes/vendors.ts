import { Router, Response } from 'express';
import { Vendor } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
import mongoose from 'mongoose';

const router = Router();

// Get list of vendors
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.user?.companyId;
    const vendors = await Vendor.find({ companyId: new mongoose.Types.ObjectId(companyId) }).sort({ name: 1 });
    return res.json(vendors);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Create vendor
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { name, code, contactDetails } = req.body;
    const companyId = req.user?.companyId;

    const vendor = new Vendor({
      companyId: new mongoose.Types.ObjectId(companyId),
      name,
      code,
      contactDetails,
      status: 'ACTIVE'
    });

    await vendor.save();
    return res.status(201).json(vendor);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
