'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import KiwiAnimator, { type KiwiState } from '@/components/KiwiAnimator';
import Transcript, { type TranscriptEntry } from '@/components/Transcript';
import ThoughtBubble, { type Thought } from '@/components/ThoughtBubble';
import RecordButton from '@/components/RecordButton';

// Extend Window for webkitSpeechRecognition
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition: new () => SpeechRecognitionInstance;
  }
}

function getTimestamp(startTime: number): string {
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const min = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const sec = String(elapsed % 60).padStart(2, '0');
  return `${min}:${sec}`;
}

const PANEL_STORAGE_KEY = 'typingbird-panels';

function loadPanelState(): { transcript: boolean; thoughts: boolean } {
  if (typeof window === 'undefined') return { transcript: true, thoughts: true };
  try {
    const saved = localStorage.getItem(PANEL_STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch { /* ignore */ }
  return { transcript: true, thoughts: true };
}

export default function Home() {
  // --- Recording state ---
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRecordingRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const startTimeRef = useRef(0);
  const restartCountRef = useRef(0);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Transcript state ---
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [interimText, setInterimText] = useState('');
  const entryIdRef = useRef(0);

  // --- Kiwi state ---
  const [kiwiState, setKiwiState] = useState<KiwiState>('idle');
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Thought bubble state ---
  const [thoughts, setThoughts] = useState<Thought[]>([]);

  // --- API trigger state ---
  const lastApiCallRef = useRef(0);
  const apiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // --- Panel collapse state ---
  const [panels, setPanels] = useState({ transcript: true, thoughts: true });

  // Load saved panel state on mount
  useEffect(() => {
    setPanels(loadPanelState());
  }, []);

  // Save panel state
  const updatePanels = useCallback((next: { transcript: boolean; thoughts: boolean }) => {
    setPanels(next);
    try { localStorage.setItem(PANEL_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, []);

  // --- Browser support check ---
  const getSpeechRecognition = useCallback((): (new () => SpeechRecognitionInstance) | null => {
    if (typeof window === 'undefined') return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }, []);

  // --- API call ---
  const callAnalyzeApi = useCallback(async (transcript: string, prevSuggestions: string[]) => {
    const now = Date.now();
    if (now - lastApiCallRef.current < 10000) return;
    lastApiCallRef.current = now;

    setKiwiState('thinking');

    // Abort any pending call
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, previousSuggestions: prevSuggestions }),
        signal: controller.signal,
      });

      const data = await res.json();

      if (data.error) {
        setError(data.error);
      } else if (data.hasSuggestion && data.message) {
        const newThought: Thought = {
          id: `t-${Date.now()}`,
          message: data.message,
          timestamp: getTimestamp(startTimeRef.current),
          dismissed: false,
        };
        setThoughts((prev) => [...prev, newThought]);
      }
    } catch {
      // Silently fail
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      // Restore kiwi state
      setKiwiState(isRecordingRef.current ? 'idle' : 'idle');
    }
  }, []);

  // --- Smart trigger: schedule API call on isFinal + 2s pause ---
  const scheduleApiCall = useCallback(() => {
    if (apiTimerRef.current) clearTimeout(apiTimerRef.current);

    apiTimerRef.current = setTimeout(() => {
      if (!isRecordingRef.current) return;

      // Build full transcript from current entries
      setEntries((currentEntries) => {
        const fullText = currentEntries.map((e) => e.text).join('\n');
        if (fullText.trim().length > 0) {
          setThoughts((currentThoughts) => {
            const prevSuggestions = currentThoughts
              .filter((t) => !t.dismissed)
              .map((t) => t.message);
            callAnalyzeApi(fullText, prevSuggestions);
            return currentThoughts;
          });
        }
        return currentEntries;
      });
    }, 2000);
  }, [callAnalyzeApi]);

  // --- Start recognition ---
  const startRecognition = useCallback(() => {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      setError('請使用 Chrome 瀏覽器以支援語音辨識');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'zh-TW';

    recognition.onstart = () => {
      restartCountRef.current = 0;
      setError(null);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0].transcript;

        if (result.isFinal) {
          const entry: TranscriptEntry = {
            id: `e-${entryIdRef.current++}`,
            text,
            timestamp: getTimestamp(startTimeRef.current),
            isFinal: true,
          };
          setEntries((prev) => [...prev, entry]);
          setInterimText('');
          scheduleApiCall();
        } else {
          interim += text;
        }
      }

      if (interim) {
        setInterimText(interim);
        // Kiwi types when receiving speech
        setKiwiState('typing');
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          if (isRecordingRef.current) setKiwiState('idle');
        }, 1000);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'no-speech') {
        return;
      }
      if (event.error === 'not-allowed') {
        setError('麥克風權限被拒絕，請在瀏覽器設定中允許');
        isRecordingRef.current = false;
        setIsRecording(false);
        return;
      }
      if (event.error === 'network') {
        setError('網路連線問題，請檢查網路');
      }
    };

    recognition.onend = () => {
      if (!isRecordingRef.current) return;

      restartCountRef.current++;
      if (restartCountRef.current > 5) {
        setError('連線不穩，請點擊重新開始');
        isRecordingRef.current = false;
        setIsRecording(false);
        setKiwiState('idle');
        return;
      }

      // Auto-restart with debounce
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      restartTimerRef.current = setTimeout(() => {
        if (isRecordingRef.current) {
          try {
            recognition.start();
          } catch {
            // Already started or other issue
          }
        }
      }, 300);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      setError('無法啟動語音辨識，請重試');
    }
  }, [getSpeechRecognition, scheduleApiCall]);

  // --- Toggle recording ---
  const toggleRecording = useCallback(() => {
    if (isRecordingRef.current) {
      // Stop
      isRecordingRef.current = false;
      setIsRecording(false);
      setKiwiState('idle');
      setInterimText('');
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      if (apiTimerRef.current) clearTimeout(apiTimerRef.current);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    } else {
      // Start
      isRecordingRef.current = true;
      setIsRecording(true);
      setError(null);
      startTimeRef.current = Date.now();
      restartCountRef.current = 0;
      startRecognition();
    }
  }, [startRecognition]);

  // --- Copy transcript ---
  const handleCopy = useCallback(() => {
    const text = entries.map((e) => `[${e.timestamp}] ${e.text}`).join('\n');
    navigator.clipboard.writeText(text).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    });
  }, [entries]);

  // --- Dismiss thought ---
  const handleDismiss = useCallback((id: string) => {
    setThoughts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, dismissed: true } : t))
    );
  }, []);

  // --- Cleanup on unmount ---
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      }
      if (abortControllerRef.current) abortControllerRef.current.abort();
      if (apiTimerRef.current) clearTimeout(apiTimerRef.current);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    };
  }, []);

  // --- Network online/offline ---
  useEffect(() => {
    const handleOffline = () => {
      if (isRecordingRef.current) {
        setError('網路已斷線，AI 分析暫停');
      }
    };
    const handleOnline = () => {
      setError(null);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return (
    <div className="app-container">
      {/* Kiwi Animation */}
      <div className="kiwi-section">
        <KiwiAnimator state={kiwiState} />
      </div>

      {/* Main Panels */}
      <div className="main-panels">
        {/* Transcript Panel */}
        <div
          className={`transcript-panel ${panels.transcript ? 'panel-expanded' : 'panel-collapsed'}`}
          onClick={!panels.transcript ? () => updatePanels({ ...panels, transcript: true }) : undefined}
          role={!panels.transcript ? 'button' : undefined}
          tabIndex={!panels.transcript ? 0 : undefined}
          aria-label={!panels.transcript ? '展開逐字稿' : undefined}
        >
          <div className="panel-header">
            <span className="panel-icon">&#x1F4DD;</span>
            <span>逐字稿</span>
            {panels.transcript && (
              <>
                <button
                  onClick={handleCopy}
                  className="copy-btn"
                  title="複製逐字稿"
                  aria-label="複製逐字稿"
                >
                  &#x1F4CB; 複製
                </button>
                <button
                  className="panel-toggle"
                  onClick={(e) => {
                    e.stopPropagation();
                    updatePanels({ ...panels, transcript: false });
                  }}
                  aria-label="收合逐字稿"
                >
                  &#x25C0;
                </button>
              </>
            )}
          </div>
          {panels.transcript && (
            <Transcript entries={entries} interimText={interimText} onCopy={handleCopy} />
          )}
        </div>

        {/* Thought Bubble Panel */}
        <div
          className={`thought-panel ${panels.thoughts ? 'panel-expanded' : 'panel-collapsed'}`}
          onClick={!panels.thoughts ? () => updatePanels({ ...panels, thoughts: true }) : undefined}
          role={!panels.thoughts ? 'button' : undefined}
          tabIndex={!panels.thoughts ? 0 : undefined}
          aria-label={!panels.thoughts ? '展開想法' : undefined}
        >
          <div className="panel-header">
            <span className="panel-icon">&#x1F4AD;</span>
            <span>想法</span>
            {panels.thoughts && (
              <button
                className="panel-toggle"
                onClick={(e) => {
                  e.stopPropagation();
                  updatePanels({ ...panels, thoughts: false });
                }}
                aria-label="收合想法"
              >
                &#x25B6;
              </button>
            )}
          </div>
          {panels.thoughts && (
            <ThoughtBubble thoughts={thoughts} onDismiss={handleDismiss} />
          )}
        </div>
      </div>

      {/* Record Button */}
      <RecordButton
        isRecording={isRecording}
        onToggle={toggleRecording}
        error={error}
      />
    </div>
  );
}
