import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  ShieldAlert,
  HelpCircle,
  Clock,
  Compass,
  AlertTriangle,
  RotateCcw,
  ChevronRight
} from 'lucide-react';
import { api } from '../services/api';

const PROMPT_SUGGESTIONS = [
  'Is my current location at risk of flooding?',
  'Why is this area classified as HIGH risk?',
  'Which nearby sectors have CRITICAL risk alerts?',
  'What happens if rainfall surges to 65 mm/h?',
  'Which arterial roads are potentially affected?',
  'What emergency safety precautions should I take?',
  'Summarize recent citizen community flood reports.',
  'Explain the 3D City Digital Twin simulation.',
];

export default function GeminiAiAssistantView({
  selectedLocation = null,
}) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Greetings. I am your Gemini-powered Urban Flood Intelligence Assistant. I am directly connected to your local hydrological sensors, predictive risk engines, Open-Meteo feeds, and 3D digital twin telemetry. How can I assist your situational awareness today?',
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
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 180px)', minHeight: '620px', background: 'rgba(6, 11, 19, 0.95)', border: '1px solid rgba(0, 245, 255, 0.3)', borderRadius: '16px', overflow: 'hidden' }}>
      
      {/* Assistant Header */}
      <div style={{ background: 'linear-gradient(90deg, rgba(15, 23, 42, 0.98), rgba(6, 11, 19, 0.98))', borderBottom: '1px solid rgba(0, 245, 255, 0.25)', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'linear-gradient(135deg, #00f5ff, #0284c7)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#060b13' }}>
            <Bot size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.05rem', fontWeight: '800', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
              GEMINI AI FLOOD ASSISTANT
              <span style={{ fontSize: '0.68rem', background: 'rgba(0, 245, 255, 0.2)', color: '#00f5ff', padding: '2px 8px', borderRadius: '12px', border: '1px solid #00f5ff' }}>
                LIVE TELEMETRY REASONING
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
              Context: {selectedLocation ? selectedLocation.name : 'Metropolitan Urban Grid (Citywide)'}
            </div>
          </div>
        </div>

        <button
          onClick={() => setMessages([messages[0]])}
          style={{ background: 'rgba(255, 255, 255, 0.06)', border: '1px solid rgba(255, 255, 255, 0.15)', color: '#94a3b8', padding: '6px 12px', borderRadius: '6px', fontSize: '0.72rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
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
                maxWidth: '75%',
                background: msg.role === 'user' ? 'linear-gradient(135deg, #0284c7, #0369a1)' : 'rgba(15, 23, 42, 0.85)',
                border: msg.role === 'user' ? '1px solid rgba(0, 245, 255, 0.4)' : '1px solid rgba(255, 255, 255, 0.12)',
                color: '#fff',
                padding: '14px 18px',
                borderRadius: msg.role === 'user' ? '16px 16px 2px 16px' : '16px 16px 16px 2px',
                fontSize: '0.84rem',
                lineHeight: '1.5',
                whiteSpace: 'pre-line',
                boxShadow: msg.role === 'user' ? '0 0 15px rgba(2, 132, 199, 0.25)' : 'none',
              }}
            >
              {msg.text}
            </div>

            <div style={{ fontSize: '0.65rem', color: '#64748b', marginTop: '4px', display: 'flex', gap: '8px' }}>
              <span>{msg.timestamp}</span>
              {msg.meta?.freshness && <span style={{ color: '#00f5ff' }}>• {msg.meta.freshness}</span>}
            </div>
          </div>
        ))}

        {isTyping && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#00f5ff', fontSize: '0.78rem', background: 'rgba(15, 23, 42, 0.7)', padding: '10px 16px', borderRadius: '12px', width: 'fit-content' }}>
            <Sparkles size={14} className="animate-spin" />
            Analyzing telemetry, spatial risk models, and weather feeds...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Questions */}
      <div style={{ padding: '8px 20px', background: 'rgba(15, 23, 42, 0.6)', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', gap: '8px', overflowX: 'auto', whiteSpace: 'nowrap' }}>
        <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <HelpCircle size={12} color="#00f5ff" /> Suggested:
        </span>
        {PROMPT_SUGGESTIONS.map((sug, i) => (
          <button
            key={i}
            onClick={() => handleSendMessage(sug)}
            style={{
              background: 'rgba(0, 245, 255, 0.08)',
              border: '1px solid rgba(0, 245, 255, 0.25)',
              color: '#cbd5e1',
              padding: '4px 10px',
              borderRadius: '12px',
              fontSize: '0.72rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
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
        style={{ padding: '16px 20px', background: 'rgba(6, 11, 19, 0.98)', borderTop: '1px solid rgba(0, 245, 255, 0.2)', display: 'flex', gap: '12px' }}
      >
        <input
          type="text"
          placeholder="Ask anything regarding flood risks, weather surges, escape routes, or simulations..."
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isTyping}
          style={{
            flex: 1,
            background: 'rgba(15, 23, 42, 0.9)',
            border: '1px solid rgba(0, 245, 255, 0.35)',
            borderRadius: '10px',
            padding: '12px 16px',
            color: '#fff',
            fontSize: '0.84rem',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={isTyping || !inputText.trim()}
          style={{
            background: 'linear-gradient(135deg, #00f5ff, #0284c7)',
            color: '#060b13',
            border: 'none',
            borderRadius: '10px',
            padding: '0 20px',
            fontWeight: '800',
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Send size={16} /> Send
        </button>
      </form>

    </div>
  );
}
