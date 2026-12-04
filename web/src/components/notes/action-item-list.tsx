'use client';

import { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import type { ActionItem } from '@/lib/types';

interface ActionItemListProps {
  items: ActionItem[];
  readOnly?: boolean;
  onUpdate?: (id: number, patch: Partial<Pick<ActionItem, 'task' | 'owner' | 'due' | 'done'>>) => Promise<void>;
}

export function ActionItemList({ items, readOnly = false, onUpdate }: ActionItemListProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [task, setTask] = useState('');
  const [owner, setOwner] = useState('');
  const [due, setDue] = useState('');

  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400 italic">
        No action items identified.
      </p>
    );
  }

  const startEdit = (item: ActionItem) => {
    setEditingId(item.id);
    setTask(item.task);
    setOwner(item.owner);
    setDue(item.due ?? '');
  };

  const saveEdit = async (id: number) => {
    if (!onUpdate || !task.trim()) return;
    await onUpdate(id, {
      task: task.trim(),
      owner: owner.trim() || 'Unassigned',
      due: due.trim() || null
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-2">
      {items.map((item) => {
        if (editingId === item.id && !readOnly) {
          return (
            <form
              key={item.id}
              onSubmit={(e) => {
                e.preventDefault();
                void saveEdit(item.id);
              }}
              className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 space-y-2"
            >
              <div>
                <label htmlFor={`ai-task-${item.id}`} className="block text-xs font-medium mb-1">
                  Task
                </label>
                <input
                  id={`ai-task-${item.id}`}
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label htmlFor={`ai-owner-${item.id}`} className="block text-xs font-medium mb-1">
                    Owner
                  </label>
                  <input
                    id={`ai-owner-${item.id}`}
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`ai-due-${item.id}`} className="block text-xs font-medium mb-1">
                    Due (optional)
                  </label>
                  <input
                    id={`ai-due-${item.id}`}
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                    placeholder="e.g. Friday"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-lg px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> Save
                </button>
              </div>
            </form>
          );
        }

        return (
          <div
            key={item.id}
            className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3.5 py-2.5"
          >
            <input
              id={`ai-done-${item.id}`}
              type="checkbox"
              checked={item.done}
              disabled={readOnly}
              onChange={(e) => onUpdate?.(item.id, { done: e.target.checked })}
              aria-label={`Mark "${item.task}" complete`}
              className="mt-1 h-4 w-4 rounded border-slate-300 accent-indigo-600 cursor-pointer disabled:cursor-default"
            />
            <div className="min-w-0 flex-1">
              <label
                htmlFor={`ai-done-${item.id}`}
                className={`block text-sm font-medium ${
                  item.done
                    ? 'line-through text-slate-400 dark:text-slate-500'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {item.task}
              </label>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Owner: {item.owner}
                </span>
                {item.due && <span>· Due: {item.due}</span>}
              </div>
            </div>
            {!readOnly && (
              <button
                type="button"
                aria-label={`Edit action item "${item.task}"`}
                onClick={() => startEdit(item)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
