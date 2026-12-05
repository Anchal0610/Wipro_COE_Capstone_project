import { useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { QueryState } from '../../components/common/QueryState';
import { api, message } from '../../services/api';
import { load } from '../Catalog';

export function Admin() {
  return <section>
    <header className="section-heading"><p className="eyebrow">Administration</p><h1>Learning operations</h1></header>
    <nav className="tabs" aria-label="Administration">
      <NavLink to="/admin" end>Courses</NavLink><NavLink to="/admin/users">Users</NavLink><NavLink to="/admin/enrollments">Enrollments</NavLink>
    </nav>
    <Routes>
      <Route index element={<ManageCourses />} />
      <Route path="courses/new" element={<CourseEditor />} />
      <Route path="courses/:id" element={<EditCourse />} />
      <Route path="users" element={<ManageUsers />} />
      <Route path="enrollments" element={<ManageEnrollments />} />
    </Routes>
  </section>;
}

function ManageCourses() {
  const [page, setPage] = useState(0);
  const courses = useQuery({ queryKey: ['manage-courses', page], queryFn: () => load('/courses', { manage: true, page }) });
  return <>
    <div className="split"><h2>Manage courses</h2><Link className="button primary" to="courses/new">New course</Link></div>
    <QueryState query={courses}>{result => <>
      <div className="panel table-wrap"><table><thead><tr><th>Course</th><th>Status</th><th>Capacity</th><th>Actions</th></tr></thead>
        <tbody>{result.content.map(course => <tr key={course.id}><td>{course.title}</td><td><span className="tag">{course.status.toLowerCase()}</span></td>
          <td>{course.capacity}</td><td><Link to={`courses/${course.id}`}>Edit</Link></td></tr>)}</tbody></table>
        {!result.content.length && <p>No courses yet. Create one to get started.</p>}
      </div>
      {result.totalPages > 1 && <div className="pagination"><button className="button" disabled={result.first} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {result.number + 1} of {result.totalPages}</span><button className="button" disabled={result.last} onClick={() => setPage(page + 1)}>Next</button></div>}
    </>}</QueryState>
  </>;
}

function EditCourse() {
  const { id } = useParams();
  const course = useQuery({ queryKey: ['course', id], queryFn: () => load(`/courses/${id}`) });
  return <QueryState query={course}>{item => <><CourseEditor course={item} /><ContentEditor course={item} /></>}</QueryState>;
}

function CourseEditor({ course }) {
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => load('/categories') });
  const navigate = useNavigate();
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ action, input }) => {
      if (action === 'delete') return api.delete(`/courses/${course.id}`);
      if (action) return api.patch(`/courses/${course.id}/${action}`);
      return course ? api.put(`/courses/${course.id}`, input) : api.post('/courses', input);
    },
    onSuccess: ({ data }, { action }) => {
      cache.invalidateQueries({ queryKey: ['manage-courses'] });
      cache.invalidateQueries({ queryKey: ['catalog'] });
      if (action === 'delete') {
        toast.success('Draft deleted');
        navigate('/admin');
      } else {
        cache.setQueryData(['course', String(data.id)], data);
        toast.success('Course saved');
        if (!course) navigate(`/admin/courses/${data.id}`);
      }
    },
    onError: error => toast.error(message(error)),
  });
  function save(event) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    for (const key of ['duration', 'capacity', 'categoryId']) input[key] = input[key] ? Number(input[key]) : null;
    mutation.mutate({ input });
  }
  return <div className="panel editor">
    <div className="split"><h2>{course ? 'Edit course' : 'New course'}</h2>{course && <span className="tag">{course.status.toLowerCase()}</span>}</div>
    <form className="editor-form" onSubmit={save}>
      <label>Title<input name="title" required maxLength="200" defaultValue={course?.title}/></label>
      <label>Instructor<input name="instructorName" required maxLength="120" defaultValue={course?.instructorName}/></label>
      <label className="wide">Short description<input name="shortDescription" required maxLength="280" defaultValue={course?.shortDescription}/></label>
      <label className="wide">Course description<textarea name="description" required maxLength="12000" rows="4" defaultValue={course?.description}/></label>
      <label>Category<select key={categories.data?.length ?? 0} name="categoryId" defaultValue={course?.categoryId ?? ''}><option value="">Uncategorized</option>
        {categories.data?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label>Difficulty<select name="difficulty" defaultValue={course?.difficulty || 'BEGINNER'}><option>BEGINNER</option><option>INTERMEDIATE</option><option>ADVANCED</option></select></label>
      <label>Duration (minutes)<input name="duration" type="number" min="1" max="30000" required defaultValue={course?.duration || 60}/></label>
      <label>Capacity<input name="capacity" type="number" min="1" max="100000" required defaultValue={course?.capacity || 30}/></label>
      <div className="actions wide">
        <button className="button primary" disabled={mutation.isPending}>Save course</button>
        {course && <button type="button" className="button" disabled={mutation.isPending}
          onClick={() => mutation.mutate({ action: course.status === 'PUBLISHED' ? 'archive' : 'publish' })}>
          {course.status === 'PUBLISHED' ? 'Archive' : 'Publish'}
        </button>}
        {course?.status === 'DRAFT' && <button type="button" className="button" disabled={mutation.isPending}
          onClick={() => { if (window.confirm('Delete this draft course?')) mutation.mutate({ action: 'delete' }); }}>Delete draft</button>}
      </div>
    </form>
  </div>;
}

function ContentEditor({ course }) {
  const cache = useQueryClient();
  const key = ['modules', course.id];
  const modules = useQuery({ queryKey: key, queryFn: () => load(`/courses/${course.id}/modules`) });
  const add = useMutation({
    mutationFn: ({ path, body }) => api.post(path, body),
    onSuccess: () => { cache.invalidateQueries({ queryKey: key }); toast.success('Content added'); },
    onError: error => toast.error(message(error)),
  });
  function submit(event, path, additions = {}) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = { ...Object.fromEntries(new FormData(form)), ...additions };
    body.position = Number(body.position);
    add.mutate({ path, body }, { onSuccess: () => form.reset() });
  }
  return <article className="panel editor"><h2>Course content</h2>
    <form className="editor-form" onSubmit={event => submit(event, `/courses/${course.id}/modules`)}>
      <label>Module title<input name="title" maxLength="160" required /></label>
      <label>Position<input name="position" type="number" min="1" defaultValue="1" required /></label>
      <button className="button" disabled={add.isPending}>Add module</button>
    </form>
    <QueryState query={modules}>{items => items.map(module => <details key={module.id}>
      <summary>{module.title} · {module.lessons.length} lessons</summary>
      <ul>{module.lessons.map(lesson => <li key={lesson.id}>{lesson.title}</li>)}</ul>
      <form className="editor-form" onSubmit={event => submit(event, `/modules/${module.id}/lessons`, { type: 'TEXT' })}>
        <label>Lesson title<input name="title" maxLength="160" required /></label>
        <label>Position<input name="position" type="number" min="1" defaultValue="1" required /></label>
        <label className="wide">Lesson content<textarea name="content" maxLength="20000" rows="3" required /></label>
        <button className="button" disabled={add.isPending}>Add lesson</button>
      </form>
    </details>)}</QueryState>
  </article>;
}

function ManageUsers() {
  const cache = useQueryClient();
  const [page, setPage] = useState(0);
  const users = useQuery({ queryKey: ['users', page], queryFn: () => load('/users', { page }) });
  const update = useMutation({
    mutationFn: user => api.patch(`/users/${user.id}/status`, { active: !user.active }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['users'] }),
    onError: error => toast.error(message(error)),
  });
  return <QueryState query={users}>{data => <>
    <div className="panel table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th></tr></thead>
      <tbody>{data.content.map(user => <tr key={user.id}><td>{user.firstName} {user.lastName}</td><td>{user.email}</td><td>{user.role}</td>
        <td><button className="button" disabled={update.isPending} onClick={() => update.mutate(user)}>{user.active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div>
    {data.totalPages > 1 && <div className="pagination"><button disabled={data.first} className="button" onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {data.number + 1} of {data.totalPages}</span><button disabled={data.last} className="button" onClick={() => setPage(page + 1)}>Next</button></div>}
  </>}</QueryState>;
}

function ManageEnrollments() {
  const [page, setPage] = useState(0);
  const rows = useQuery({ queryKey: ['admin-enrollments', page], queryFn: () => load('/enrollments', { page }) });
  return <QueryState query={rows}>{items => <>
    <div className="panel table-wrap"><table><thead><tr><th>ID</th><th>Employee</th><th>Course</th><th>Status</th><th>Progress</th></tr></thead>
      <tbody>{items.map(item => <tr key={item.id}><td>{item.id}</td><td>{item.userId}</td><td>{item.courseId}</td><td>{item.status}</td><td>{item.progress}%</td></tr>)}</tbody></table>
      {!items.length && <p>No enrollments on this page.</p>}</div>
    {(page > 0 || items.length === 30) && <div className="pagination"><button className="button" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page + 1}</span><button className="button" disabled={items.length < 30} onClick={() => setPage(page + 1)}>Next</button></div>}
  </>}</QueryState>;
}
