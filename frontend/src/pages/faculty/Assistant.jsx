import ChatAssistant from '../../components/ChatAssistant'
const SUGGESTIONS = [
  'Which students in my courses are at risk?',
  'Which students have low attendance?',
  'Which students have low marks?',
]
export default function Assistant() {
  return <ChatAssistant suggestions={SUGGESTIONS} />
}
