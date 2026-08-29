import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { connectDB } from './utils/db';

// Import Route Handlers
import authRouter from './routes/auth';
import employeesRouter from './routes/employees';
import projectsRouter from './routes/projects';
import budgetsRouter from './routes/budgets';
import requestsRouter from './routes/requests';
import expensesRouter from './routes/expenses';
import reportsRouter from './routes/reports';
import uploadRouter from './routes/upload';
import vendorsRouter from './routes/vendors';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Static directory for uploaded files/photos inside backend
const uploadDir = path.join(process.cwd(), 'public/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

// Routes
app.use('/api/auth', authRouter);
app.use('/api/employees', employeesRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/budgets', budgetsRouter);
app.use('/api/requests', requestsRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/vendors', vendorsRouter);

// Base route
app.get('/', (req, res) => {
  res.send('Construction Site Operations workforce and financial system API is running...');
});

// Start DB and Express Server
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Backend Server is running on port ${PORT}`);
  });
});
