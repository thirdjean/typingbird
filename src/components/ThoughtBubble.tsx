'use client';

export interface Thought {
  id: string;
  message: string;
  timestamp: string;
  dismissed: boolean;
}

interface ThoughtBubbleProps {
  thoughts: Thought[];
  onDismiss: (id: string) => void;
}

export default function ThoughtBubble({ thoughts, onDismiss }: ThoughtBubbleProps) {
  const visibleThoughts = thoughts.filter((t) => !t.dismissed);

  return (
    <div className="thought-content">
      {visibleThoughts.map((thought) => (
        <div key={thought.id} className="thought-card">
          <button
            className="thought-dismiss"
            onClick={() => onDismiss(thought.id)}
            aria-label="關閉提醒"
          >
            &times;
          </button>
          <p className="thought-message">{thought.message}</p>
          <span className="thought-time">{thought.timestamp}</span>
        </div>
      ))}
      {visibleThoughts.length === 0 && (
        <div className="thought-empty">
          奇異鳥會在這裡分享牠的想法...
        </div>
      )}
    </div>
  );
}
