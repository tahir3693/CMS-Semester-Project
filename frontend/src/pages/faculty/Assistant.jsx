import ChatAssistant from '../../components/ChatAssistant'
import PageHeader from '../../components/PageHeader'
import { suggestionsFor } from '../../config/assistantSuggestions'

const SUGGESTIONS = suggestionsFor('faculty')

export default function Assistant() {
  return (
    <div className="space-y-6">
      <PageHeader title="Assistant" />
      <ChatAssistant suggestions={SUGGESTIONS} />
    </div>
  )
}
