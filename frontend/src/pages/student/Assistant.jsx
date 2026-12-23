import ChatAssistant from '../../components/ChatAssistant'
const SUGGESTIONS = [
  'What is my attendance in each course?',
  'How many classes can I still miss in each course?',
  'What are my latest results?',
  'What is my hostel application status?',
]
export default function Assistant() {
  return <ChatAssistant suggestions={SUGGESTIONS} />
}
