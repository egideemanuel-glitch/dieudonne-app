import { useState, type FormEvent } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { askAiAssistant } from '../../services/platformService';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

const MODES: Array<{ id: 'general' | 'studio' | 'monetization' | 'translate'; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'studio', label: 'Creator Studio' },
  { id: 'monetization', label: 'Monetization' },
  { id: 'translate', label: 'Translate (8+ Langs)' },
];

export function AiAssistantDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, requireAuth } = useAuth();
  const { language, t } = useLanguage();
  const [mode, setMode] = useState<'general' | 'studio' | 'monetization' | 'translate'>('general');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth()) return;
    const text = input.trim();
    if (!text || loading) return;
    setError('');
    setInput('');
    const nextHistory = [...messages, { role: 'user' as const, text }];
    setMessages(nextHistory);
    setLoading(true);
    try {
      const reply = await askAiAssistant({
        message: text,
        language,
        mode,
        history: messages.slice(-6),
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant unavailable right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div className="w-full max-w-md h-full bg-white dark:bg-[#111114] border-l border-[#E6E6E1] dark:border-zinc-800 flex flex-col animate-fade-in">
        <div className="px-5 py-4 border-b border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-sm font-bold">
            <div className="w-8 h-8 rounded-xl bg-[#E5484D]/12 text-[#E5484D] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div>{t('ai.title')}</div>
              <div className="text-[11px] font-normal text-zinc-500">EN · RW · FR · SW · AR · ES · PT · ZH</div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close AI assistant"
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[#E6E6E1] dark:border-zinc-800 flex gap-1.5 overflow-x-auto no-scrollbar">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                mode === m.id
                  ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                  : 'bg-[#F4F4F0] dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {!user ? (
            <div className="p-4 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm text-zinc-600 dark:text-zinc-300">
              Sign in with your DIEUDONNE account to chat with the AI Assistant.
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-2 py-4">
              <p className="text-xs text-zinc-500 mb-3">Quick ideas:</p>
              {[
                'Give me 5 engaging video ideas for creators in Kigali.',
                'Write a Short caption in Kinyarwanda, English, and French.',
                'How can I avoid invalid traffic and qualify for monetization?',
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => setInput(prompt)}
                  className="w-full text-left p-3 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#E5484D] text-white'
                      : 'bg-[#F4F4F0] dark:bg-zinc-900 text-[#111110] dark:text-zinc-100'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="text-xs text-zinc-500 animate-pulse">Thinking...</div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="p-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('ai.placeholder')}
            maxLength={1500}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-sm outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="w-10 h-10 rounded-xl bg-[#E5484D] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
