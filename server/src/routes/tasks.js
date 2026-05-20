import { Router } from 'express';
import { body, param } from 'express-validator';
import prisma from '../lib/prisma.js';
import { authenticate, requireProjectMember } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

async function validateAssignee(projectId, assigneeId) {
  if (!assigneeId) return true;
  const member = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId: assigneeId, projectId } },
  });
  return !!member;
}

router.get(
  '/project/:projectId',
  [param('projectId').isString().notEmpty()],
  handleValidation,
  requireProjectMember,
  async (req, res) => {
    const tasks = await prisma.task.findMany({
      where: { projectId: req.projectId },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ tasks });
  }
);

router.post(
  '/',
  [
    body('projectId').isString().notEmpty(),
    body('title').trim().isLength({ min: 2, max: 200 }),
    body('description').optional().trim().isLength({ max: 1000 }),
    body('status').optional().isIn(['TODO', 'IN_PROGRESS', 'DONE']),
    body('assigneeId').optional().isString(),
    body('dueDate').optional().isISO8601(),
  ],
  handleValidation,
  requireProjectMember,
  async (req, res) => {
    const { title, description, status, assigneeId, dueDate } = req.body;

    if (assigneeId && !(await validateAssignee(req.projectId, assigneeId))) {
      return res.status(400).json({ error: 'Assignee must be a project member' });
    }

    const task = await prisma.task.create({
      data: {
        title,
        description: description || null,
        status: status || 'TODO',
        dueDate: dueDate ? new Date(dueDate) : null,
        projectId: req.projectId,
        assigneeId: assigneeId || null,
        createdById: req.userId,
      },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    res.status(201).json({ task });
  }
);

router.get(
  '/:taskId',
  [param('taskId').isString().notEmpty()],
  handleValidation,
  async (req, res) => {
    const task = await prisma.task.findUnique({
      where: { id: req.params.taskId },
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
      },
    });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const membership = await prisma.projectMember.findUnique({
      where: { userId_projectId: { userId: req.userId, projectId: task.projectId } },
    });
    if (!membership) return res.status(403).json({ error: 'Not a member of this project' });

    res.json({ task });
  }
);

router.patch(
  '/:taskId',
  [
    param('taskId').isString().notEmpty(),
    body('title').optional().trim().isLength({ min: 2, max: 200 }),
    body('description').optional().trim().isLength({ max: 1000 }),
    body('status').optional().isIn(['TODO', 'IN_PROGRESS', 'DONE']),
    body('assigneeId').optional({ nullable: true }).isString(),
    body('dueDate').optional({ nullable: true }).isISO8601(),
  ],
  handleValidation,
  async (req, res) => {
    const task = await prisma.task.findUnique({ where: { id: req.params.taskId } });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const membership = await prisma.projectMember.findUnique({
      where: { userId_projectId: { userId: req.userId, projectId: task.projectId } },
    });
    if (!membership) return res.status(403).json({ error: 'Not a member of this project' });

    const { title, description, status, assigneeId, dueDate } = req.body;

    if (assigneeId !== undefined && assigneeId !== null) {
      if (!(await validateAssignee(task.projectId, assigneeId))) {
        return res.status(400).json({ error: 'Assignee must be a project member' });
      }
    }

    const data = {};
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description || null;
    if (status !== undefined) data.status = status;
    if (assigneeId !== undefined) data.assigneeId = assigneeId;
    if (dueDate !== undefined) data.dueDate = dueDate ? new Date(dueDate) : null;

    const updated = await prisma.task.update({
      where: { id: task.id },
      data,
      include: {
        assignee: { select: { id: true, name: true, email: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    res.json({ task: updated });
  }
);

router.delete(
  '/:taskId',
  [param('taskId').isString().notEmpty()],
  handleValidation,
  async (req, res) => {
    const task = await prisma.task.findUnique({ where: { id: req.params.taskId } });
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const membership = await prisma.projectMember.findUnique({
      where: { userId_projectId: { userId: req.userId, projectId: task.projectId } },
    });
    if (!membership) return res.status(403).json({ error: 'Not a member of this project' });

    if (membership.role !== 'ADMIN' && task.createdById !== req.userId) {
      return res.status(403).json({ error: 'Only admins or task creators can delete tasks' });
    }

    await prisma.task.delete({ where: { id: task.id } });
    res.json({ message: 'Task deleted' });
  }
);

export default router;
