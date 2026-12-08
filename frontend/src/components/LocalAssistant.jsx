import { useRef, useState } from 'react'
import { apiFetch } from '../api'

const SUGGESTIONS = [
  'PC health summary',
  'Why might my PC be slow?',
  'Which apps use the most memory?',
  'Battery status',
]

function LocalAssistant({ metricsStatus, deviceInfo, isOpen, onClose }) {
  const [input, setInput] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [messages, setMessages] = useState([
    {
      id: 0,
      role: 'assistant',
      text: deviceInfo
        ? `Hi! I can explain this ${deviceInfo.os} ${deviceInfo.os_release} PC's configuration and current health readings. Ask me anything.`
        : 'Hi! Ask me about this PC’s configuration, performance, or health readings.',
    },
  ])
  const messageNumber = useRef(1)

  const sendMessage = async (text = input) => {
    const prompt = text.trim()
    if (!prompt || isSending) return

    const userMessage = { id: messageNumber.current++, role: 'user', text: prompt }
    const conversation = [...messages, userMessage]
    setMessages(conversation)
    setInput('')
    setIsSending(true)

       try {
      const result = await apiFetch('/api/chat', {
        method: 'POST',
        body: {
          messages: conversation
            .filter((message) => message.id !== 0)
            .map(({ role, text: messageText }) => ({ role, text: messageText })),
        },
      })

      setMessages((current) => [
        ...current,
        { id: messageNumber.current++, role: 'assistant', text: result.reply },
      ])
    } catch (error) {
    setMessages((current) => [
        ...current,
        {
          id: messageNumber.current++,
          role: 'assistant',
          text: error instanceof Error ? error.message : 'The assistant request failed.',
        },
      ])
    } finally {
      setIsSending(false)
    }
  }

  return (
    <section
      className="panel assistant-panel assistant-chat-window"
      id="pc-assistant"
      aria-labelledby="assistant-title"
      hidden={!isOpen}
    >
      <header className="panel-header assistant-header">
        <div>
          <p className="panel-kicker">GROQ PC SUPPORT</p>
          <h2 id="assistant-title">Ask about your PC</h2>
          <p className="assistant-subtitle">
            {metricsStatus === 'ready'
              ? 'Live dashboard readings are available for analysis.'
              : 'Live dashboard readings may not be available yet.'}
          </p>
        </div>
        <button className="assistant-close" type="button" onClick={onClose} aria-label="Close chat">
          ×
        </button>
      </header>

      <p className="assistant-privacy">
        Your question, chat history, device profile, and current readings (CPU, memory, storage,
        battery, network, and the names of your top running apps) are sent to Groq when you ask.
        Your API key stays on the backend.
      </p>

      <div className="assistant-suggestions" aria-label="Suggested questions">
        {SUGGESTIONS.map((suggestion) => (
          <button
            className="assistant-suggestion"
            key={suggestion}
            type="button"
            disabled={isSending}
            onClick={() => sendMessage(suggestion)}
          >
            {suggestion}
          </button>
        ))}
      </div>

      <div className="assistant-messages" aria-live="polite" aria-relevant="additions">
        {messages.map((message) => (
          <article className={`chat-message chat-message-${message.role}`} key={message.id}>
            <span className="chat-avatar" aria-hidden="true">
              {message.role === 'assistant' ? 'AI' : 'YOU'}
            </span>
            <div className="chat-bubble">
              <p>{message.text}</p>
            </div>
          </article>
        ))}
        {isSending && <p className="assistant-thinking">Checking your PC with Groq…</p>}
      </div>

      <form
        className="assistant-form"
        onSubmit={(event) => {
          event.preventDefault()
          sendMessage()
        }}
      >
        <label className="visually-hidden" htmlFor="assistant-input">Ask about your PC health</label>
        <input
          id="assistant-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask about your PC configuration..."
          maxLength={500}
        />
        <button type="submit" disabled={!input.trim() || isSending}>
          {isSending ? '…' : 'Ask'}
        </button>
      </form>
      <p className="assistant-disclaimer">
        This assistant provides guidance, not a full hardware diagnostic. It cannot inspect files or
        measure per-app activity, temperature, or drive health.
      </p>
    </section>
  )
}

export default LocalAssistant