'use client';

interface RecordButtonProps {
  isRecording: boolean;
  onToggle: () => void;
  error: string | null;
}

export default function RecordButton({ isRecording, onToggle, error }: RecordButtonProps) {
  return (
    <div className="record-bar">
      {error && (
        <div className="record-error" role="alert">
          {error}
        </div>
      )}
      <button
        onClick={onToggle}
        className={`record-btn ${isRecording ? 'record-btn-stop' : 'record-btn-start'}`}
        aria-label={isRecording ? '停止錄音' : '開始錄音'}
      >
        {isRecording ? (
          <>
            <span className="record-icon-stop" aria-hidden="true">&#x23F9;</span>
            <span>停止錄音</span>
            <span className="record-pulse" aria-hidden="true" />
          </>
        ) : (
          <>
            <span className="record-icon-start" aria-hidden="true">&#x1F3A4;</span>
            <span>開始錄音</span>
          </>
        )}
      </button>
      {isRecording && (
        <div className="record-status" aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          <span>錄音中</span>
        </div>
      )}
    </div>
  );
}
