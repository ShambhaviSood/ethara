import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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

function formatDate(d) {
  if (!d) return null;
  return new Date(d).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getDashboard()
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p>Loading dashboard...</p>;
  if (error) return <div className="error-banner">{error}</div>;
  if (!data) return null;

  const { summary, myTasks, overdueTasks, recentProjects } = data;

  return (
    <>
      <div className="page-header">
        <h1>Dashboard</h1>
        <Link to="/projects" className="btn-primary" style={{ textDecoration: 'none' }}>
          View projects
        </Link>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="value">{summary.total}</div>
          <div className="label">Total tasks</div>
        </div>
        <div className="stat-card">
          <div className="value">{summary.todo}</div>
          <div className="label">To do</div>
        </div>
        <div className="stat-card">
          <div className="value">{summary.inProgress}</div>
          <div className="label">In progress</div>
        </div>
        <div className="stat-card">
          <div className="value">{summary.done}</div>
          <div className="label">Done</div>
        </div>
        <div className="stat-card overdue">
          <div className="value">{summary.overdue}</div>
          <div className="label">Overdue</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>My open tasks</h2>
          {myTasks.length === 0 ? (
            <p className="empty-state">No tasks assigned to you</p>
          ) : (
            <ul className="task-list">
              {myTasks.map((t) => (
                <li key={t.id} className="task-item">
                  <div>
                    <h4>
                      <Link to={`/projects/${t.project.id}`}>{t.title}</Link>
                    </h4>
                    <div className="task-meta">
                      {t.project.name}
                      {t.dueDate && ` · Due ${formatDate(t.dueDate)}`}
                    </div>
                  </div>
                  {statusBadge(t.status)}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>Overdue tasks</h2>
          {overdueTasks.length === 0 ? (
            <p className="empty-state">No overdue tasks</p>
          ) : (
            <ul className="task-list">
              {overdueTasks.map((t) => (
                <li key={t.id} className="task-item">
                  <div>
                    <h4>
                      <Link to={`/projects/${t.project.id}`}>{t.title}</Link>
                    </h4>
                    <div className="task-meta">
                      {t.project.name}
                      {t.assignee && ` · ${t.assignee.name}`}
                      {t.dueDate && ` · Due ${formatDate(t.dueDate)}`}
                    </div>
                  </div>
                  <span className="badge badge-overdue">Overdue</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>Recent projects</h2>
        {recentProjects.length === 0 ? (
          <p className="empty-state">
            No projects yet. <Link to="/projects">Create your first project</Link>
          </p>
        ) : (
          <div className="project-grid">
            {recentProjects.map((p) => (
              <Link key={p.id} to={`/projects/${p.id}`} className="project-card">
                <h3>{p.name}</h3>
                {p.description && <p>{p.description}</p>}
                <div className="task-meta">
                  {p.taskCount} tasks · {p.memberCount} members ·{' '}
                  <span className={`badge ${p.myRole === 'ADMIN' ? 'badge-admin' : 'badge-member'}`}>
                    {p.myRole}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
