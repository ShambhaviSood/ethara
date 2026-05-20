import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const now = new Date();

  const memberships = await prisma.projectMember.findMany({
    where: { userId: req.userId },
    select: { projectId: true },
  });
  const projectIds = memberships.map((m) => m.projectId);

  if (projectIds.length === 0) {
    return res.json({
      summary: { total: 0, todo: 0, inProgress: 0, done: 0, overdue: 0 },
      myTasks: [],
      overdueTasks: [],
      recentProjects: [],
    });
  }

  const [statusGroups, myTasks, overdueTasks, recentProjects] = await Promise.all([
    prisma.task.groupBy({
      by: ['status'],
      where: { projectId: { in: projectIds } },
      _count: { status: true },
    }),
    prisma.task.findMany({
      where: {
        projectId: { in: projectIds },
        assigneeId: req.userId,
        status: { not: 'DONE' },
      },
      include: {
        project: { select: { id: true, name: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
      take: 10,
    }),
    prisma.task.findMany({
      where: {
        projectId: { in: projectIds },
        status: { not: 'DONE' },
        dueDate: { lt: now },
      },
      include: {
        project: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true, email: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 20,
    }),
    prisma.project.findMany({
      where: { id: { in: projectIds } },
      include: {
        _count: { select: { tasks: true, members: true } },
        members: {
          where: { userId: req.userId },
          select: { role: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 5,
    }),
  ]);

  const counts = { TODO: 0, IN_PROGRESS: 0, DONE: 0 };
  statusGroups.forEach((g) => {
    counts[g.status] = g._count.status;
  });

  const total = counts.TODO + counts.IN_PROGRESS + counts.DONE;

  res.json({
    summary: {
      total,
      todo: counts.TODO,
      inProgress: counts.IN_PROGRESS,
      done: counts.DONE,
      overdue: overdueTasks.length,
    },
    myTasks,
    overdueTasks,
    recentProjects: recentProjects.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      myRole: p.members[0]?.role,
      taskCount: p._count.tasks,
      memberCount: p._count.members,
      updatedAt: p.updatedAt,
    })),
  });
});

export default router;
