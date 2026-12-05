import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, BookOpen, Clock3, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api, message } from '../services/api';
import { QueryState } from '../components/common/QueryState';
import { useSession } from '../context/Session';

export const load = (path, params) => api.get(path, { params }).then(response => response.data);

export function Catalog() {
  const [filters, setFilters] = useState({ q: '', categoryId: '', difficulty: '', page: 0 });
  const [keyword, setKeyword] = useState('');
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => load('/categories') });
  const courses = useQuery({
    queryKey: ['catalog', filters],
    queryFn: () => load('/courses', Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))),
  });
  function update(key, value) {
    setFilters(previous => ({ ...previous, page: 0, [key]: value }));
  }
  return <section>
    <header className="section-heading"><p className="eyebrow">Learning library</p><h1>Course catalog</h1>
      <p>Find training by topic, skill level, or course name.</p></header>
    <form className="filters panel" onSubmit={event => { event.preventDefault(); update('q', keyword.trim()); }}>
      <label className="search-field">Search courses<input value={keyword} onChange={event => setKeyword(event.target.value)} placeholder="Search by keyword" /></label>
      <label>Category<select value={filters.categoryId} onChange={event => update('categoryId', event.target.value)}>
        <option value="">All categories</option>
        {categories.data?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select></label>
      <label>Difficulty<select value={filters.difficulty} onChange={event => update('difficulty', event.target.value)}>
        <option value="">All levels</option><option>BEGINNER</option><option>INTERMEDIATE</option><option>ADVANCED</option>
      </select></label>
      <button className="button primary"><Search size={17} /> Search</button>
    </form>
    <QueryState query={courses}>{page => <>
      {page.content.length ? <div className="card-grid">{page.content.map(course => <CourseCard key={course.id} course={course} />)}</div>
        : <p className="panel">No courses found. Try another search or filter.</p>}
      {page.totalPages > 1 && <nav className="pagination" aria-label="Catalog pages">
        <button className="button" disabled={page.first} onClick={() => update('page', filters.page - 1)}>Previous</button>
        <span>Page {page.number + 1} of {page.totalPages}</span>
        <button className="button" disabled={page.last} onClick={() => update('page', filters.page + 1)}>Next</button>
      </nav>}
    </>}</QueryState>
  </section>;
}

function CourseCard({ course }) {
  return <article className="course-card panel">
    <div className="course-icon"><BookOpen size={25} /></div>
    <span className="tag">{course.difficulty.toLowerCase()}</span>
    <h2><Link to={`/courses/${course.id}`}>{course.title}</Link></h2>
    <p>{course.shortDescription}</p>
    <footer><span><Clock3 size={16} /> {course.duration} min</span>
      <Link to={`/courses/${course.id}`} aria-label={`View ${course.title}`}><ArrowUpRight size={20} /></Link></footer>
  </article>;
}

export function CourseDetail() {
  const { id } = useParams();
  const { user } = useSession();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const course = useQuery({ queryKey: ['course', id], queryFn: () => load(`/courses/${id}`) });
  const access = useQuery({
    queryKey: ['enrollments'],
    enabled: user?.role === 'EMPLOYEE',
    queryFn: () => load('/enrollments/me'),
  });
  const enrollment = access.data?.find(item => item.courseId === Number(id) && item.status !== 'CANCELLED');
  const enroll = useMutation({
    mutationFn: () => api.post('/enrollments', { courseId: Number(id) }),
    onSuccess: ({ data }) => {
      cache.invalidateQueries({ queryKey: ['enrollments'] });
      toast.success('You are enrolled');
      navigate(`/employee/learning/${data.id}`);
    },
    onError: error => toast.error(message(error, error.response?.status === 409 ? 'You are already enrolled or the course is full.' : undefined)),
  });
  return <QueryState query={course}>{item => <section>
    <Link className="back" to="/courses">← Course catalog</Link>
    <article className="panel course-detail">
      <p className="eyebrow">{item.difficulty.toLowerCase()} · {item.duration} min</p>
      <h1>{item.title}</h1><p>{item.shortDescription}</p><p className="muted">Instructor · {item.instructorName}</p>
      {!user ? <Link className="button primary" to="/login">Sign in to enroll</Link> :
        user.role === 'EMPLOYEE' && (enrollment ? <Link className="button primary" to={`/employee/learning/${enrollment.id}`}>Open course</Link> :
          <button className="button primary" disabled={enroll.isPending || access.isPending} onClick={() => enroll.mutate()}>Enroll in course</button>)}
    </article>
    <section className="panel prose"><h2>About this course</h2><p>{item.description}</p></section>
  </section>}</QueryState>;
}
