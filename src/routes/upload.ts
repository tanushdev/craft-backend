import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// Ensure upload directory exists inside backend
const uploadDir = path.join(process.cwd(), 'public/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer Storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// 1. Upload File Route (accepts profile photo or ID documents)
router.post('/', authenticate, upload.single('file'), (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Return the public URL path
    const fileUrl = `/uploads/${req.file.filename}`;
    return res.status(201).json({ fileUrl });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// 2. Base64 Webcam Photo Upload Route
router.post('/webcam', authenticate, (req: AuthRequest, res: Response) => {
  try {
    const { image } = req.body; // base64 string
    if (!image) {
      return res.status(400).json({ error: 'No image data provided' });
    }

    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');
    const filename = `webcam-${Date.now()}-${Math.round(Math.random() * 1e9)}.jpg`;
    const filepath = path.join(uploadDir, filename);

    fs.writeFileSync(filepath, base64Data, { encoding: 'base64' });

    const fileUrl = `/uploads/${filename}`;
    return res.status(201).json({ fileUrl });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

export default router;
