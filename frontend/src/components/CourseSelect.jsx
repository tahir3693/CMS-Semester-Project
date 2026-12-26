import ResourceState from './ResourceState'
import Select from './ui/Select'
import useApiResource from '../hooks/useApiResource'

/**
 * Course dropdown fed by /faculty/me/courses. Controlled: `value` is the
 * selected course id (string) and `onChange` receives the new id string.
 */
export default function CourseSelect({ value, onChange, label = 'Course' }) {
  const courses = useApiResource('/faculty/me/courses')

  return (
    <ResourceState loading={courses.loading} error={courses.error} onRetry={courses.reload}>
      <Select label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select a course</option>
        {(courses.data ?? []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.code} - {c.title}
          </option>
        ))}
      </Select>
    </ResourceState>
  )
}

