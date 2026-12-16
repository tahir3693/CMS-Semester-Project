import ResourceState from './ResourceState'
import useApiResource from '../hooks/useApiResource'

/**
 * Course dropdown fed by /faculty/me/courses. Controlled: `value` is the
 * selected course id (string) and `onChange` receives the new id string.
 */
export default function CourseSelect({ value, onChange, label = 'Course' }) {
  const courses = useApiResource('/faculty/me/courses')

  return (
    <ResourceState loading={courses.loading} error={courses.error} onRetry={courses.reload}>
      <label className="block text-sm text-gray-700">
        {label}
        <select
          className="mt-1 block w-full rounded border px-2 py-1"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select a course</option>
          {(courses.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} - {c.title}
            </option>
          ))}
        </select>
      </label>
    </ResourceState>
  )
}
