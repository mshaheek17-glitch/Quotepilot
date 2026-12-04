import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeLine {
  tokens: { text: string; type?: 'keyword' | 'string' | 'comment' | 'plain' | 'number' }[];
}

interface CodeBlockProps {
  filename: string;
  lines: CodeLine[];
  rawText?: string;
  className?: string;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({
  filename,
  lines,
  rawText,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const text =
      rawText || lines.map((l) => l.tokens.map((t) => t.text).join('')).join('\n');
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const colorMap: Record<NonNullable<CodeLine['tokens'][number]['type']>, string> = {
    keyword: 'text-[#ff7dda]',
    string: 'text-[#28b6ff]',
    comment: 'text-[#8798c1]',
    number: 'text-[#85a6e9]',
    plain: 'text-[#c7c9d1]',
  };

  return (
    <div
      className={`rounded-[12px] bg-[#0d172b] border border-[#151e32] p-4 shadow-[0_20px_35px_0_rgba(0,0,0,0.34),0_4px_13px_0_rgba(0,0,0,0.25)] ${className}`}
    >
      <div className="mb-3 flex items-center justify-between border-b border-[#151e32] pb-2.5">
        <span className="text-[13px] text-[#abaebb] font-mono-code">{filename}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code snippet"
          className="inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-[12px] text-[#8798c1] hover:bg-white/[0.05] hover:text-white transition-colors cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#6ce0a8]" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <div className="overflow-x-auto font-mono-code leading-[1.5]">
        {lines.map((line, idx) => (
          <div key={idx} className="flex gap-4">
            <span className="w-5 shrink-0 select-none text-right text-[#3c3f44]">{idx + 1}</span>
            <span className="whitespace-pre">
              {line.tokens.map((tok, tIdx) => (
                <span key={tIdx} className={colorMap[tok.type || 'plain']}>
                  {tok.text}
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
