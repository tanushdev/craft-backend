import { Router, Response } from 'express';
import { Project, Site } from '../models';
import { authenticate, AuthRequest } from '../middleware/auth';
import mongoose from 'mongoose';

const router = Router();

// 1. Get Project list
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const companyId = req.user?.companyId;
    const projects = await Project.find({ companyId: new mongoose.Types.ObjectId(companyId) }).sort({ name: 1 });
    return res.json(projects);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 2. Get Sites for a project
router.get('/:projectId/sites', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const sites = await Site.find({ projectId: new mongoose.Types.ObjectId(projectId) }).sort({ name: 1 });
    return res.json(sites);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 3. Create Project
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { name, code } = req.body;
    const companyId = req.user?.companyId;

    const project = new Project({
      companyId: new mongoose.Types.ObjectId(companyId),
      name,
      code,
      status: 'ACTIVE'
    });

    await project.save();
    return res.status(201).json(project);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 4. Create Site
router.post('/:projectId/sites', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;
    const { name, code } = req.body;

    const site = new Site({
      projectId: new mongoose.Types.ObjectId(projectId),
      name,
      code,
      status: 'ACTIVE'
    });

    await site.save();
    return res.status(201).json(site);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
