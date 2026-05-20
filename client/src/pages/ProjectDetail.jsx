import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';

function statusBadge(status) {
  const map = {
    TODO: 'badge-todo',
    IN_PROGRESS: 'badge-progress',
    DONE: 'badge-done',
  };
  const labels = { TODO: 'To Do', IN_PROGRESS: 'In Progress', DONE: 'Done' };
  return <span className={`badge ${map[status]}`}>{labels[status]}</span>;
}

function isOverdue(task) {
  if (!task.dueDate || task.status === 'DONE') return false;
  return new Date(task.dueDate) < new Date();
}

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('tasks');
  const [taskModal, setTaskModal] = useState(false);
  const [memberModal, setMemberModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    status: 'TODO',
    assigneeId: '',
    dueDate: '',
  });
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('MEMBER');
  const [saving, setSaving] = useState(false);

  const load = () => {
    api
      .getProject(id)
      .then(({ project }) => setProject(project))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    load();
  }, [id]);

  const isAdmin = project?.myRole === 'ADMIN';

  const openTaskModal = (task = null) => {
    if (task) {
      setEditingTask(task);
      setTaskForm({
        title: task.title,
        description: task.description || '',
        status: task.status,
        assigneeId: task.assigneeId || '',
        dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '',
      });
    } else {
      setEditingTask(null);
      setTaskForm({
        title: '',
        description: '',
        status: 'TODO',
        assigneeId: '',
        dueDate: '',
      });
    }
    setTaskModal(true);
  };

  const handleTaskSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = {
        title: taskForm.title,
        description: taskForm.description || undefined,
        status: taskForm.status,
        assigneeId: taskForm.assigneeId || null,
        dueDate: taskForm.dueDate ? new Date(taskForm.dueDate).toISOString() : null,
      };
      if (editingTask) {
        await api.updateTask(editingTask.id, body);
      } else {
        await api.createTask({ ...body, projectId: id });
      }
      setTaskModal(false);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!confirm('Delete this task?')) return;
    try {
      await api.deleteTask(taskId);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.addMember(id, { email: memberEmail, role: memberRole });
      setMemberModal(false);
      setMemberEmail('');
      setMemberRole('MEMBER');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (memberId, role) => {
    try {
      await api.updateMember(id, memberId, { role });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!confirm('Remove this member?')) return;
    try {
      await api.removeMember(id, memberId);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteProject = async () => {
    if (!confirm('Delete this project and all its tasks?')) return;
    try {
      await api.deleteProject(id);
      navigate('/projects');
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <p>Loading project...</p>;
  if (!project) return <div className="error-banner">{error || 'Project not found'}</div>;

  return (
    <>
      <div className="page-header">
        <div>
          <Link to="/projects" style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            ← Projects
          </Link>
          <h1 style={{ marginTop: '0.35rem' }}>{project.name}</h1>
          {project.description && (
            <p style={{ color: 'var(--text-muted)', marginTop: '0.25rem' }}>{project.description}</p>
          )}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span className={`badge ${isAdmin ? 'badge-admin' : 'badge-member'}`}>
            {project.myRole}
          </span>
          {isAdmin && (
            <button type="button" className="btn-danger" onClick={handleDeleteProject}>
              Delete project
            </button>
          )}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="tabs">
        <button
          type="button"
          className={`tab ${tab === 'tasks' ? 'active' : ''}`}
          onClick={() => setTab('tasks')}
        >
          Tasks ({project.tasks?.length ?? 0})
        </button>
        <button
          type="button"
          className={`tab ${tab === 'team' ? 'active' : ''}`}
          onClick={() => setTab('team')}
        >
          Team ({project.members?.length ?? 0})
        </button>
      </div>

      {tab === 'tasks' && (
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.1rem' }}>Tasks</h2>
            <button type="button" className="btn-primary" onClick={() => openTaskModal()}>
              Add task
            </button>
          </div>
          {!project.tasks?.length ? (
            <p className="empty-state">No tasks yet</p>
          ) : (
            <ul className="task-list">
              {project.tasks.map((t) => (
                <li key={t.id} className="task-item">
                  <div>
                    <h4>{t.title}</h4>
                    {t.description && (
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                        {t.description}
                      </p>
                    )}
                    <div className="task-meta">
                      {t.assignee ? `Assigned to ${t.assignee.name}` : 'Unassigned'}
                      {t.dueDate &&
                        ` · Due ${new Date(t.dueDate).toLocaleDateString()}`}
                      {isOverdue(t) && (
                        <>
                          {' '}
                          <span className="badge badge-overdue">Overdue</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>
                    {statusBadge(t.status)}
                    <button type="button" className="btn-secondary" onClick={() => openTaskModal(t)}>
                      Edit
                    </button>
                    <button type="button" className="btn-danger" onClick={() => handleDeleteTask(t.id)}>
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'team' && (
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.1rem' }}>Team members</h2>
            {isAdmin && (
              <button type="button" className="btn-primary" onClick={() => setMemberModal(true)}>
                Add member
              </button>
            )}
          </div>
          <ul className="members-list">
            {project.members.map((m) => (
              <li key={m.id} className="member-row">
                <div>
                  <strong>{m.user.name}</strong>
                  <div className="task-meta">{m.user.email}</div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {isAdmin ? (
                    <select
                      value={m.role}
                      onChange={(e) => handleRoleChange(m.id, e.target.value)}
                      style={{ width: 'auto' }}
                    >
                      <option value="ADMIN">Admin</option>
                      <option value="MEMBER">Member</option>
                    </select>
                  ) : (
                    <span className={`badge ${m.role === 'ADMIN' ? 'badge-admin' : 'badge-member'}`}>
                      {m.role}
                    </span>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => handleRemoveMember(m.id)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {taskModal && (
        <div className="modal-overlay" onClick={() => setTaskModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editingTask ? 'Edit task' : 'New task'}</h2>
            <form onSubmit={handleTaskSubmit}>
              <div className="form-group">
                <label>Title</label>
                <input
                  value={taskForm.title}
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows={3}
                  value={taskForm.description}
                  onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Status</label>
                <select
                  value={taskForm.status}
                  onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}
                >
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                </select>
              </div>
              <div className="form-group">
                <label>Assignee</label>
                <select
                  value={taskForm.assigneeId}
                  onChange={(e) => setTaskForm({ ...taskForm, assigneeId: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {project.members.map((m) => (
                    <option key={m.user.id} value={m.user.id}>
                      {m.user.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Due date</label>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setTaskModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingTask ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {memberModal && (
        <div className="modal-overlay" onClick={() => setMemberModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add team member</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              User must already have an account. Enter their signup email.
            </p>
            <form onSubmit={handleAddMember}>
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Role</label>
                <select value={memberRole} onChange={(e) => setMemberRole(e.target.value)}>
                  <option value="MEMBER">Member</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setMemberModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Adding...' : 'Add member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
