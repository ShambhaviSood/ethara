import { Router } from 'express';
import { body, param } from 'express-validator';
import prisma from '../lib/prisma.js';
import { authenticate, requireProjectAdmin, requireProjectMember } from '../middleware/auth.js';
import { handleValidation } from '../middleware/validate.js';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const projects = await prisma.project.findMany({
    where: { members: { some: { userId: req.userId } } },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      _count: { select: { tasks: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const enriched = projects.map((p) => ({
    ...p,
    myRole: p.members.find((m) => m.userId === req.userId)?.role,
  }));

  res.json({ projects: enriched });
});

router.post(
  '/',
  [
    body('name').trim().isLength({ min: 2, max: 120 }),
    body('description').optional().trim().isLength({ max: 500 }),
  ],
  handleValidation,
  async (req, res) => {
    const { name, description } = req.body;

    const project = await prisma.project.create({
      data: {
        name,
        description: description || null,
        members: {
          create: { userId: req.userId, role: 'ADMIN' },
        },
      },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    });

    res.status(201).json({
      project: { ...project, myRole: 'ADMIN' },
    });
  }
);

router.get(
  '/:projectId',
  [param('projectId').isString().notEmpty()],
  handleValidation,
  requireProjectMember,
  async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.projectId },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        tasks: {
          include: {
            assignee: { select: { id: true, name: true, email: true } },
            createdBy: { select: { id: true, name: true } },
          },
          orderBy: { updatedAt: 'desc' },
        },
      },
    });

    res.json({
      project: { ...project, myRole: req.membership.role },
    });
  }
);

router.patch(
  '/:projectId',
  [
    param('projectId').isString().notEmpty(),
    body('name').optional().trim().isLength({ min: 2, max: 120 }),
    body('description').optional().trim().isLength({ max: 500 }),
  ],
  handleValidation,
  requireProjectAdmin,
  async (req, res) => {
    const { name, description } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (description !== undefined) data.description = description || null;

    const project = await prisma.project.update({
      where: { id: req.projectId },
      data,
      include: {
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    });

    res.json({ project: { ...project, myRole: 'ADMIN' } });
  }
);

router.delete(
  '/:projectId',
  [param('projectId').isString().notEmpty()],
  handleValidation,
  requireProjectAdmin,
  async (req, res) => {
    await prisma.project.delete({ where: { id: req.projectId } });
    res.json({ message: 'Project deleted' });
  }
);

router.post(
  '/:projectId/members',
  [
    param('projectId').isString().notEmpty(),
    body('email').isEmail().normalizeEmail(),
    body('role').optional().isIn(['ADMIN', 'MEMBER']),
  ],
  handleValidation,
  requireProjectAdmin,
  async (req, res) => {
    const { email, role = 'MEMBER' } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(404).json({ error: 'User not found. They must sign up first.' });
    }

    const existing = await prisma.projectMember.findUnique({
      where: { userId_projectId: { userId: user.id, projectId: req.projectId } },
    });
    if (existing) {
      return res.status(409).json({ error: 'User is already a project member' });
    }

    const member = await prisma.projectMember.create({
      data: { userId: user.id, projectId: req.projectId, role },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    res.status(201).json({ member });
  }
);

router.patch(
  '/:projectId/members/:memberId',
  [
    param('projectId').isString().notEmpty(),
    param('memberId').isString().notEmpty(),
    body('role').isIn(['ADMIN', 'MEMBER']),
  ],
  handleValidation,
  requireProjectAdmin,
  async (req, res) => {
    const member = await prisma.projectMember.findFirst({
      where: { id: req.params.memberId, projectId: req.projectId },
    });
    if (!member) return res.status(404).json({ error: 'Member not found' });

    if (member.userId === req.userId && req.body.role !== 'ADMIN') {
      const adminCount = await prisma.projectMember.count({
        where: { projectId: req.projectId, role: 'ADMIN' },
      });
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Project must have at least one admin' });
      }
    }

    const updated = await prisma.projectMember.update({
      where: { id: member.id },
      data: { role: req.body.role },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    res.json({ member: updated });
  }
);

router.delete(
  '/:projectId/members/:memberId',
  [param('projectId').isString().notEmpty(), param('memberId').isString().notEmpty()],
  handleValidation,
  requireProjectAdmin,
  async (req, res) => {
    const member = await prisma.projectMember.findFirst({
      where: { id: req.params.memberId, projectId: req.projectId },
    });
    if (!member) return res.status(404).json({ error: 'Member not found' });

    if (member.role === 'ADMIN') {
      const adminCount = await prisma.projectMember.count({
        where: { projectId: req.projectId, role: 'ADMIN' },
      });
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Cannot remove the only admin' });
      }
    }

    await prisma.projectMember.delete({ where: { id: member.id } });
    res.json({ message: 'Member removed' });
  }
);

export default router;
