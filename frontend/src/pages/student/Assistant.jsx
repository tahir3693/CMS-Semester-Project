import ChatAssistant from '../../components/ChatAssistant'
import PageHeader from '../../components/PageHeader'

const SUGGESTIONS = [
  'What is my attendance in each course?',
  'How many classes can I still miss in each course?',
  'What are my latest results?',
  'What is my hostel application status?',
]

export default function Assistant() {
  return (
    <div className="space-y-6">
      <PageHeader title="Assistant" />
      <ChatAssistant suggestions={SUGGESTIONS} />
    </div>
  )
}
