import React, { useEffect, useState } from 'react';
import { Minus, Play, Plus, RotateCcw, Square, Timer } from 'lucide-react';
import { FeatureCard, HighlightedCard } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { apiRequest } from '../api/client';

const formatMs = (ms: number) => {
  if (ms <= 0) return '—';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
};

export const DemoTimerPage: React.FC = () => {
  const [manualRunning, setManualRunning] = useState(false);
  const [manualMs, setManualMs] = useState(0);
  const [manualErrors, setManualErrors] = useState(0);
  const [manualRunId, setManualRunId] = useState<number | null>(null);
  const [manualStepsDone, setManualStepsDone] = useState<boolean[]>([
    false,
    false,
    false,
    false,
    false,
    false,
  ]);

  const [pilotRunning, setPilotRunning] = useState(false);
  const [pilotMs, setPilotMs] = useState(0);
  const [pilotErrors, setPilotErrors] = useState(0);
  const [pilotRunId, setPilotRunId] = useState<number | null>(null);
  const [pilotStepsDone, setPilotStepsDone] = useState<boolean[]>([false, false, false]);

  useEffect(() => {
    if (!manualRunning) return;
    const id = setInterval(() => setManualMs((t) => t + 100), 100);
    return () => clearInterval(id);
  }, [manualRunning]);

  useEffect(() => {
    if (!pilotRunning) return;
    const id = setInterval(() => setPilotMs((t) => t + 100), 100);
    return () => clearInterval(id);
  }, [pilotRunning]);

  const manualSteps = [
    'Read Telegram message & spot missing paper size',
    'Type clarification asking A4/A5 & single/both sides',
    'Wait for reply & look up 130gsm rate card',
    'Calculate 200 × ₹4.50 + 18% GST on calculator',
    'Check Friday press queue manually',
    'Send quote & write follow-up reminder in notebook',
  ];

  const pilotSteps = [
    'Open drafted enquiry #ENQ-101 (already clarified A5, 130gsm)',
    'Check Guardrail warning: Friday deadline unconfirmed',
    'Tap Accept & send (auto-saves follow-up reminder)',
  ];

  const hasBothRuns = manualMs > 0 && pilotMs > 0 && !manualRunning && !pilotRunning;
  const timeSavedMs = hasBothRuns ? manualMs - pilotMs : 0;

  const toggleRun = async (mode: 'manual' | 'quotepilot') => {
    const running = mode === 'manual' ? manualRunning : pilotRunning;
    const runId = mode === 'manual' ? manualRunId : pilotRunId;
    try {
      if (!running) {
        const run = await apiRequest<{ id: number }>('/demo/runs', {
          method: 'POST', body: JSON.stringify({ mode }),
        });
        if (mode === 'manual') { setManualRunId(run.id); setManualRunning(true); }
        else { setPilotRunId(run.id); setPilotRunning(true); }
      } else {
        if (runId !== null) {
          const elapsed = mode === 'manual' ? manualMs : pilotMs;
          const errors = mode === 'manual' ? manualErrors : pilotErrors;
          await apiRequest(`/demo/runs/${runId}/stop`, {
            method: 'POST', body: JSON.stringify({ errors, completed_quotes: elapsed > 0 ? 1 : 0,
              time_saved_minutes: mode === 'manual' ? 0 : Math.max(0, (manualMs - pilotMs) / 60000) }),
          });
        }
        if (mode === 'manual') { setManualRunId(null); setManualRunning(false); }
        else { setPilotRunId(null); setPilotRunning(false); }
      }
    } catch (error) {
      console.error('Demo run could not be saved', error);
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <div>
        <p className="section-label">Live benchmark</p>
        <h1 className="font-display mt-1 text-[32px] leading-[1.13] tracking-[-0.02em] text-white">
          Manual vs QuotePilot timer
        </h1>
        <p className="mt-2 max-w-2xl text-[14px] text-[#abaebb]">
          Enquiry: <span className="text-white">&ldquo;Need 200 colour flyers by Friday. How much?&rdquo;</span>{' '}
          Run both timers side by side to measure actual turnaround and errors.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Manual Run */}
        <FeatureCard elevated className="flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between border-b border-[#24375a] pb-4">
              <div>
                <Badge variant="default">Without AI</Badge>
                <h2 className="mt-2 text-[20px] font-medium text-white">Manual workflow</h2>
              </div>
              <div className="text-right">
                <span className="block text-[11px] uppercase tracking-[0.02em] text-[#abaebb]">
                  Elapsed
                </span>
                <span className="font-mono-code text-[28px] font-medium text-white tabular-nums">
                  {formatMs(manualMs)}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {manualSteps.map((step, i) => (
                <label
                  key={step}
                  className="flex items-start gap-2.5 rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-2.5 text-[13px] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={manualStepsDone[i]}
                    onChange={() =>
                      setManualStepsDone((prev) =>
                        prev.map((v, idx) => (idx === i ? !v : v))
                      )
                    }
                    className="mt-0.5 h-4 w-4 accent-[#2862d7] cursor-pointer"
                  />
                  <span className={manualStepsDone[i] ? 'line-through text-[#abaebb]' : 'text-[#c7c9d1]'}>
                    {step}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#24375a] pt-4">
            <div className="flex items-center gap-2">
              <span className="text-[13px] text-[#abaebb]">Errors:</span>
              <button
                type="button"
                aria-label="Decrease manual errors"
                onClick={() => setManualErrors((e) => Math.max(0, e - 1))}
                className="rounded-full border border-[#172540] p-1 text-[#abaebb] hover:text-white cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-6 text-center font-mono-code text-[14px] text-white">
                {manualErrors}
              </span>
              <button
                type="button"
                aria-label="Increase manual errors"
                onClick={() => setManualErrors((e) => e + 1)}
                className="rounded-full border border-[#172540] p-1 text-[#abaebb] hover:text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setManualRunning(false);
                  setManualMs(0);
                  setManualErrors(0);
                  setManualStepsDone([false, false, false, false, false, false]);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void toggleRun('manual')}
              >
                {manualRunning ? (
                  <>
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Start
                  </>
                )}
              </Button>
            </div>
          </div>
        </FeatureCard>

        {/* QuotePilot Run */}
        <HighlightedCard className="flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between border-b border-[#24375a] pb-4">
              <div>
                <Badge variant="cobalt">Agentic copilot</Badge>
                <h2 className="mt-2 text-[20px] font-medium text-white">QuotePilot workflow</h2>
              </div>
              <div className="text-right">
                <span className="block text-[11px] uppercase tracking-[0.02em] text-[#abaebb]">
                  Elapsed
                </span>
                <span className="font-mono-code text-[28px] font-medium text-white tabular-nums">
                  {formatMs(pilotMs)}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {pilotSteps.map((step, i) => (
                <label
                  key={step}
                  className="flex items-start gap-2.5 rounded-[8px] border border-[#24375a] bg-[#0d172b] p-3 text-[13px] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={pilotStepsDone[i]}
                    onChange={() =>
                      setPilotStepsDone((prev) =>
                        prev.map((v, idx) => (idx === i ? !v : v))
                      )
                    }
                    className="mt-0.5 h-4 w-4 accent-[#2862d7] cursor-pointer"
                  />
                  <span className={pilotStepsDone[i] ? 'line-through text-[#abaebb]' : 'text-white'}>
                    {step}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#24375a] pt-4">
            <div className="flex items-center gap-2">
              <span className="text-[13px] text-[#abaebb]">Errors:</span>
              <button
                type="button"
                aria-label="Decrease QuotePilot errors"
                onClick={() => setPilotErrors((e) => Math.max(0, e - 1))}
                className="rounded-full border border-[#24375a] p-1 text-[#abaebb] hover:text-white cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-6 text-center font-mono-code text-[14px] text-white">
                {pilotErrors}
              </span>
              <button
                type="button"
                aria-label="Increase QuotePilot errors"
                onClick={() => setPilotErrors((e) => e + 1)}
                className="rounded-full border border-[#24375a] p-1 text-[#abaebb] hover:text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPilotRunning(false);
                  setPilotMs(0);
                  setPilotErrors(0);
                  setPilotStepsDone([false, false, false]);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void toggleRun('quotepilot')}
              >
                {pilotRunning ? (
                  <>
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Start
                  </>
                )}
              </Button>
            </div>
          </div>
        </HighlightedCard>
      </div>

      {/* Results Card — Empty until both runs are completed */}
      <FeatureCard>
        <div className="flex items-center gap-2 text-[#85a6e9]">
          <Timer className="h-4 w-4" />
          <h2 className="text-[16px] font-medium text-white">Measured comparison results</h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-4">
            <span className="text-[12px] text-[#abaebb]">Manual time</span>
            <p className="mt-1 font-mono-code text-[22px] text-white">
              {manualMs > 0 && !manualRunning ? formatMs(manualMs) : '—'}
            </p>
          </div>
          <div className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-4">
            <span className="text-[12px] text-[#abaebb]">QuotePilot time</span>
            <p className="mt-1 font-mono-code text-[22px] text-white">
              {pilotMs > 0 && !pilotRunning ? formatMs(pilotMs) : '—'}
            </p>
          </div>
          <div className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-4">
            <span className="text-[12px] text-[#abaebb]">Time saved</span>
            <p className="mt-1 font-mono-code text-[22px] text-[#6ce0a8]">
              {hasBothRuns
                ? timeSavedMs >= 0
                  ? formatMs(timeSavedMs)
                  : `-${formatMs(Math.abs(timeSavedMs))}`
                : '—'}
            </p>
          </div>
          <div className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] p-4">
            <span className="text-[12px] text-[#abaebb]">Error delta</span>
            <p className="mt-1 font-mono-code text-[22px] text-white">
              {hasBothRuns ? `${manualErrors} vs ${pilotErrors}` : '—'}
            </p>
          </div>
        </div>
      </FeatureCard>
    </div>
  );
};
