import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Plus } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { Tabs } from '../components/ui/Tabs';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import type { ReminderTask } from '../types';

export const RemindersPage: React.FC = () => {
  const { reminders, toggleReminder, addReminder } = useAppState();
  const [activeTab, setActiveTab] = useState<'customer' | 'owner'>('customer');
  const [newTitle, setNewTitle] = useState('');
  const [newTag, setNewTag] = useState<ReminderTask['tag']>('Follow-up');

  const filtered = reminders.filter((r) => r.tab === activeTab);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addReminder({
      tab: activeTab,
      title: newTitle.trim(),
      customerOrContext: activeTab === 'customer' ? 'Manual Telegram follow-up' : 'Shop floor task',
      dueTime: 'Today · 6:00 PM',
      done: false,
      tag: newTag,
    });
    setNewTitle('');
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <p className="section-label">Follow-ups &amp; floor ops</p>
        <h1 className="font-display mt-1 text-[32px] leading-[1.13] tracking-[-0.02em] text-white">
          Reminders &amp; tasks
        </h1>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          tabs={[
            {
              id: 'customer',
              label: 'Customer reminders',
              count: reminders.filter((r) => r.tab === 'customer' && !r.done).length,
            },
            {
              id: 'owner',
              label: 'Owner tasks',
              count: reminders.filter((r) => r.tab === 'owner' && !r.done).length,
            },
          ]}
          activeTab={activeTab}
          onChange={(t) => setActiveTab(t as 'customer' | 'owner')}
        />
      </div>

      {/* Quick Add */}
      <form
        onSubmit={handleAdd}
        className="flex flex-col gap-2.5 rounded-[12px] border border-[#172540] bg-[#0e111b] p-4 sm:flex-row"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder={
            activeTab === 'customer'
              ? 'Add customer follow-up reminder...'
              : 'Add owner task (e.g., Restock Atta 50kg)...'
          }
          className="flex-1 rounded-[8px] border border-[#151e32] bg-[#0b0c0e] px-3 py-2 text-[14px] text-white placeholder:text-[#abaebb]"
        />
        <select
          aria-label="Task category"
          value={newTag}
          onChange={(e) => setNewTag(e.target.value as ReminderTask['tag'])}
          className="rounded-[8px] border border-[#151e32] bg-[#0b0c0e] px-3 py-2 text-[13px] text-white"
        >
          <option value="Follow-up">Follow-up</option>
          <option value="Verify stock">Verify stock</option>
          <option value="Call customer">Call customer</option>
          <option value="Chase payment">Chase payment</option>
          <option value="Restock">Restock</option>
        </select>
        <Button type="submit" variant="primary" size="sm">
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </form>

      {/* Task List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<BellRing className="h-5 w-5" />}
          title="All caught up"
          description="No reminders in this tab yet."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((task) => (
            <div
              key={task.id}
              className="flex flex-col justify-between gap-3 rounded-[12px] border border-[#172540] bg-[#0e111b] p-4 sm:flex-row sm:items-center"
            >
              <label className="flex items-start gap-3 cursor-pointer flex-1">
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={() => toggleReminder(task.id)}
                  className="mt-1 h-4 w-4 accent-[#2862d7] cursor-pointer"
                />
                <div>
                  <p
                    className={`text-[15px] font-medium ${
                      task.done ? 'line-through text-[#abaebb]' : 'text-white'
                    }`}
                  >
                    {task.title}
                  </p>
                  <p className="mt-0.5 text-[13px] text-[#abaebb]">
                    {task.customerOrContext} ·{' '}
                    <span className="font-mono-code text-[12px] text-[#85a6e9]">
                      {task.dueTime}
                    </span>
                  </p>
                </div>
              </label>

              <div className="flex items-center gap-2.5 pl-7 sm:pl-0">
                <Badge variant={task.tag === 'Restock' ? 'warning' : 'cobalt'}>
                  {task.tag}
                </Badge>
                {task.enquiryId && (
                  <Link
                    to={`/app/enquiry/${task.enquiryId}`}
                    className="text-[12px] font-medium text-[#2862d7] hover:underline"
                  >
                    Open enquiry
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
