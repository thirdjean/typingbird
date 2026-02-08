'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';

export type KiwiState = 'idle' | 'typing' | 'thinking';

interface KiwiAnimatorProps {
  state: KiwiState;
}

const SPRITES = {
  idle: '/sprites/idle.svg',
  typing: ['/sprites/typing-1.svg', '/sprites/typing-2.svg', '/sprites/typing-3.svg'],
  thinking: '/sprites/thinking.svg',
};

export default function KiwiAnimator({ state }: KiwiAnimatorProps) {
  const [currentFrame, setCurrentFrame] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (state === 'typing') {
      intervalRef.current = setInterval(() => {
        setCurrentFrame((prev) => (prev + 1) % SPRITES.typing.length);
      }, 180);
    } else {
      setCurrentFrame(0);
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [state]);

  const getSrc = () => {
    if (state === 'typing') return SPRITES.typing[currentFrame];
    if (state === 'thinking') return SPRITES.thinking;
    return SPRITES.idle;
  };

  return (
    <div className="kiwi-container">
      <div className="kiwi-sprite">
        <Image
          src={getSrc()}
          alt="奇異鳥助手"
          width={120}
          height={120}
          priority
          unoptimized
        />
      </div>
      {state === 'thinking' && (
        <span className="kiwi-status-text">分析中...</span>
      )}
    </div>
  );
}
