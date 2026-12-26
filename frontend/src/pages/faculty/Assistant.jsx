import ChatAssistant from '../../components/ChatAssistant'
import PageHeader from '../../components/PageHeader'

const SUGGESTIONS = [
  'Which students in my courses are at risk?',
  'Which students have low attendance?',
  'Which students have low marks?',
]

export default function Assistant() {
  return (
    <div className="space-y-6">
      <PageHeader title="Assistant" />
      <ChatAssistant suggestions={SUGGESTIONS} />
    </div>
  )
}
