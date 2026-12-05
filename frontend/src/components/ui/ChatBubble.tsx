import React, { useState } from 'react';
import { Image as ImageIcon, Mic, Play, Pause } from 'lucide-react';
import type { ChatMessage } from '../../types';

export const ChatBubble: React.FC<{ message: ChatMessage }> = ({ message }) => {
  const isBot = message.sender === 'bot';
  const [playing, setPlaying] = useState(false);

  return (
    <div className={`flex flex-col ${isBot ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[90%] rounded-[12px] border px-3.5 py-2.5 text-[14px] leading-relaxed ${
          isBot
            ? 'bg-[#12244f] border-[#1e2b48] text-white'
            : 'bg-[#0d172b] border-[#172540] text-[#c7c9d1]'
        }`}
      >
        <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-[#abaebb]">
          <span className="font-medium text-[#85a6e9]">
            {isBot ? 'QuotePilot Bot' : 'Customer'}
          </span>
          <span className="font-mono-code">{message.timestamp}</span>
        </div>

        {message.type === 'voice' && (
          <div className="mb-2 flex items-center gap-2.5 rounded-[8px] border border-[#172540] bg-[#0e111b] px-3 py-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause voice note' : 'Play voice note'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2862d7] text-white hover:bg-[#305fbd] transition-colors cursor-pointer"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
            </button>
            <div className="flex flex-1 items-center gap-0.5">
              {[4, 9, 6, 12, 8, 14, 10, 5, 11, 13, 7, 9, 4, 8, 6].map((h, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-full transition-colors ${
                    playing && i % 2 === 0 ? 'bg-[#ff7dda]' : 'bg-[#85a6e9]/70'
                  }`}
                  style={{ height: `${h + 4}px` }}
                />
              ))}
            </div>
            <span className="inline-flex items-center gap-1 font-mono-code text-[11px] text-[#abaebb]">
              <Mic className="h-3 w-3 text-[#85a6e9]" />
              {message.voiceDuration || '0:14'}
            </span>
          </div>
        )}

        {message.type === 'photo' && (
          <div className="mb-2 rounded-[8px] border border-[#172540] bg-[#0e111b] p-2.5">
            <div className="mb-2 flex items-center gap-2 text-[12px] text-[#abaebb]">
              <ImageIcon className="h-3.5 w-3.5 text-[#85a6e9]" />
              <span className="font-mono-code">{message.photoLabel}</span>
            </div>
            <div className="rounded-[6px] border border-[#151e32] bg-[#0b0c0e] p-2.5 font-mono-code text-[12px] text-[#c7c9d1]">
              {message.photoItems?.map((line, idx) => (
                <div key={idx} className="leading-5">
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-[14px] text-white/95">{message.text}</p>

        {message.translation && (
          <div className="mt-2 border-t border-[#24375a] pt-1.5 text-[12px] text-[#abaebb]">
            <span className="text-[#8798c1]">EN: </span>
            {message.translation}
          </div>
        )}
      </div>
    </div>
  );
};
