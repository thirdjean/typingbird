'use client';

import { useEffect, useRef } from 'react';

export interface TranscriptEntry {
  id: string;
  text: string;
  timestamp: string;
  isFinal: boolean;
}

interface TranscriptProps {
  entries: TranscriptEntry[];
  interimText: string;
  onCopy: () => void;
}

export default function Transcript({ entries, interimText }: TranscriptProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const visibleCount = 200;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries, interimText]);

  const visibleEntries = entries.length > visibleCount
    ? entries.slice(entries.length - visibleCount)
    : entries;

  return (
    <div className="transcript-content" ref={scrollRef}>
      {visibleEntries.map((entry) => (
        <div key={entry.id} className="transcript-entry">
          <span className="transcript-time">[{entry.timestamp}]</span>
          <span className="transcript-text">{entry.text}</span>
        </div>
      ))}
      {interimText && (
        <div className="transcript-entry transcript-interim">
          <span className="transcript-time">...</span>
          <span className="transcript-text">{interimText}</span>
        </div>
      )}
      {entries.length === 0 && !interimText && (
        <div className="transcript-empty">
          點擊下方按鈕開始錄音，逐字稿會顯示在這裡
        </div>
      )}
    </div>
  );
}
