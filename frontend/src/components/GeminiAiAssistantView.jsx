import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  HelpCircle,
  RotateCcw,
} from 'lucide-react';
import { api } from '../services/api';

const ADMIN_PROMPT_SUGGESTIONS = [
  'Is my current location at risk of flooding?',
  'Why is this area classified as HIGH risk?',
  'Which nearby sectors have CRITICAL risk alerts?',
  'What happens if rainfall surges to 65 mm/h?',
  'Which arterial roads are potentially affected?',
  'What emergency safety precautions should I take?',
  'Summarize recent citizen community flood reports.',
  'Explain the 3D City Digital Twin simulation.',
];

const USER_PROMPT_SUGGESTIONS = [
  'Is my current location at risk of flooding?',
  'Which nearby sectors have active flood warnings?',
  'Which roads or underpasses should I avoid right now?',
  'What emergency safety precautions should I take?',
  'How do I verify my mobile number for SMS alerts?',
  'Summarize verified citizen flood reports nearby.',
];

export default function GeminiAiAssistantView({
  selectedLocation = null,
  mode = 'user',
}) {
  const isAdminMode = mode === 'admin';
  const suggestions = isAdminMode ? ADMIN_PROMPT_SUGGESTIONS : USER_PROMPT_SUGGESTIONS;

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: isAdminMode
        ? 'Greetings Administrator. I am your Gemini-powered Urban Flood Intelligence & Analytics Assistant connected to live hydrological sensors, predictive risk engines, Open-Meteo feeds, and 3D digital twin telemetry.'
        : 'Hello. I am your Urban Flood Safety Assistant. Ask me about local flood risk advisories, safe evacuation precautions, affected roads, or how to report flooding in your neighborhood.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSendMessage = async (textToSend) => {
    const query = textToSend || inputText;
    if (!query.trim()) return;

    const userMsg = {
      role: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsTyping(true);

    try {
      const res = await api.askAiAssistant(query, selectedLocation?.id);
      const botMsg = {
        role: 'assistant',
        text: res.response,
        timestamp: new Date().toLocaleTimeString(),
        meta: {
          freshness: res.data_freshness,
          threatsCount: res.active_threats_count,
        },
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Telemetry Notice: ${err.message || 'Unable to connect to intelligence reasoning pipeline.'}`,
          timestamp: new Date().toLocaleTimeString(),
          isError: true,
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div
      className="glass-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: 'calc(100vh - 185px)',
        minHeight: '560px',
        border: '1px solid var(--glass-accent-border)',
        overflow: 'hidden',
      }}
    >
      {/* Assistant Header */}
      <div
        style={{
          background: 'var(--glass-bg-strong)',
          borderBottom: '1px solid var(--border-subtle)',
          padding: '14px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'var(--accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-contrast)',
            }}
          >
            <Bot size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.02rem', fontWeight: '800', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {isAdminMode ? 'AI & ANALYTICS COMMAND ASSISTANT' : 'AI FLOOD SAFETY ASSISTANT'}
              <span style={{ fontSize: '0.68rem', background: 'var(--accent-soft)', color: 'var(--accent-text)', padding: '2px 8px', borderRadius: '6px', border: '1px solid var(--accent-primary)', fontWeight: '700' }}>
                {isAdminMode ? 'ADMIN TELEMETRY REASONING' : 'PUBLIC SAFETY MODE'}
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Context: {selectedLocation ? selectedLocation.name : 'Metropolitan Urban Grid (Citywide)'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMessages([messages[0]])}
          className="glass-btn-secondary"
          style={{ padding: '6px 12px', fontSize: '0.72rem', whiteSpace: 'nowrap' }}
        >
          <RotateCcw size={12} /> Clear Chat
        </button>
      </div>

      {/* Chat Messages Feed */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {messages.map((msg, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
            }}
          >
            <div
              style={{
                maxWidth: '78%',
                background: msg.role === 'user' ? 'var(--accent-primary)' : 'var(--glass-bg-subtle)',
                border: msg.role === 'user' ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                color: msg.role === 'user' ? 'var(--accent-contrast)' : 'var(--text-primary)',
                padding: '13px 16px',
                borderRadius: msg.role === 'user' ? '16px 16px 2px 16px' : '16px 16px 16px 2px',
                fontSize: '0.84rem',
                lineHeight: '1.5',
                whiteSpace: 'pre-line',
                fontWeight: msg.role === 'user' ? '600' : '400',
              }}
            >
              {msg.text}
            </div>

            <div className="tabular-nums" style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', gap: '8px' }}>
              <span>{msg.timestamp}</span>
              {msg.meta?.freshness && <span style={{ color: 'var(--accent-text)' }}>• {msg.meta.freshness}</span>}
            </div>
          </div>
        ))}

        {isTyping && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-text)', fontSize: '0.78rem', background: 'var(--glass-bg-subtle)', padding: '10px 16px', borderRadius: '12px', width: 'fit-content' }}>
            <Sparkles size={14} className="animate-spin" />
            Analyzing telemetry, spatial risk models, and weather feeds...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Questions */}
      <div style={{ padding: '8px 20px', background: 'var(--glass-bg-subtle)', borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: '8px', overflowX: 'auto', whiteSpace: 'nowrap' }}>
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <HelpCircle size={12} style={{ color: 'var(--accent-text)' }} /> Suggested:
        </span>
        {suggestions.map((sug, i) => (
          <button
            key={i}
            type="button"
            onClick={() => handleSendMessage(sug)}
            style={{
              background: 'var(--accent-soft)',
              border: '1px solid var(--glass-accent-border)',
              color: 'var(--text-primary)',
              padding: '4px 10px',
              borderRadius: '8px',
              fontSize: '0.72rem',
              fontWeight: '600',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {sug}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        style={{ padding: '14px 20px', background: 'var(--glass-bg-strong)', borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: '12px' }}
      >
        <input
          type="text"
          placeholder="Ask anything regarding flood risks, weather surges, escape routes, or simulations..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isTyping}
          className="glass-input"
          style={{ flex: 1, padding: '11px 14px' }}
        />
        <button
          type="submit"
          disabled={isTyping || !inputText.trim()}
          className="glass-btn-primary"
          style={{ padding: '0 20px', whiteSpace: 'nowrap' }}
        >
          <Send size={16} /> Send
        </button>
      </form>
    </div>
  );
}
