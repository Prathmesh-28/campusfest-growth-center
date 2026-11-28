"use client";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Bot, Pencil, Plus, Trash2 } from "lucide-react";
import { useData } from "@/components/layout/DataProvider";
import { useGrowthStore } from "@/lib/store/useGrowthStore";
import type { Task, TaskStatus } from "@/lib/data/types";
import { addDays } from "@/lib/copilot/executor";
import { Badge, Button, Card, Field, Modal, SectionTitle, cx, inputCls } from "@/components/ui/primitives";

const COLUMNS: { key: TaskStatus; label: string; tone: string }[] = [
  { key: "todo", label: "To do", tone: "from-ink-600" },
  { key: "in_progress", label: "In progress", tone: "from-violet" },
  { key: "blocked", label: "Blocked", tone: "from-rose" },
  { key: "done", label: "Done", tone: "from-emerald" },
];
const SOURCE_TONE = { manual: "slate", copilot: "violet", "decision-engine": "cyan", "simulated-seed": "amber" } as const;

export default function TasksPage() {
  const { ds } = useData();
  const tasks = useGrowthStore((s) => s.tasks);
  const updateTask = useGrowthStore((s) => s.updateTask);
  const deleteTask = useGrowthStore((s) => s.deleteTask);
  const asOf = useGrowthStore((s) => s.asOf);
  const [edit, setEdit] = useState<Task | "new" | null>(null);
  const [owner, setOwner] = useState("");
  const [campaign, setCampaign] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const owners = useMemo(() => [...new Set(tasks.map((t) => t.owner))].sort(), [tasks]);
  const filtered = tasks.filter((t) => (!owner || t.owner === owner) && (!campaign || t.campaignId === campaign));
  const overdue = filtered.filter((t) => t.status !== "done" && t.dueDate < asOf).length;
  if (!ds) return null;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <SectionTitle
        kicker="Manage execution"
        title="Task board"
        desc={<>Owners, deadlines and action items. Tasks created by the AI analyst (after your confirmation) and by the decision engine land here. Overdue is judged against the snapshot date ({asOf}). Drag cards between columns.</>}
        right={<Button onClick={() => setEdit("new")}><Plus size={15} /> New task</Button>}
      />
      <Card className="flex flex-wrap items-center gap-3 p-3 text-xs">
        <Field label="Owner"><select className={inputCls} value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">All</option>{owners.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Campaign"><select className={inputCls} value={campaign} onChange={(e) => setCampaign(e.target.value)}><option value="">All</option>{ds.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <div className="ml-auto flex gap-2">
          <Badge>{filtered.length} tasks</Badge>
          {overdue > 0 && <Badge tone="rose">{overdue} overdue</Badge>}
          <Badge tone="violet"><Bot size={11} /> {tasks.filter((t) => t.source === "copilot").length} from AI</Badge>
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const items = filtered.filter((t) => t.status === col.key).sort((a, b) => a.priority.localeCompare(b.priority) || a.dueDate.localeCompare(b.dueDate));
          return (
            <div key={col.key} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag) updateTask(drag, { status: col.key }); setDrag(null); }} className="glass min-h-[300px] rounded-2xl p-3">
              <div className={cx("mb-3 flex items-center justify-between rounded-lg bg-gradient-to-r to-transparent px-2.5 py-1.5", col.tone)}>
                <span className="text-sm font-semibold text-white">{col.label}</span>
                <span className="tabular text-xs text-ink-200">{items.length}</span>
              </div>
              <div className="space-y-2">
                {items.map((t) => {
                  const late = t.status !== "done" && t.dueDate < asOf;
                  return (
                    <motion.div layout key={t.id} draggable onDragStart={() => setDrag(t.id)} className={cx("cursor-grab rounded-xl bg-ink-900/80 p-3 ring-1 active:cursor-grabbing", late ? "ring-rose/50" : "ring-ink-700")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-medium leading-snug text-white">{t.title}</div>
                        <Badge tone={t.priority === "P0" ? "rose" : t.priority === "P1" ? "amber" : "slate"}>{t.priority}</Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-400">
                        <span>{t.owner}</span>·<span className={late ? "font-medium text-rose-300" : ""}>due {t.dueDate}{late ? " (overdue)" : ""}</span>
                        {t.campaignId && <>·<span>{ds.campaigns.find((c) => c.id === t.campaignId)?.name ?? t.campaignId}</span></>}
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <Badge tone={SOURCE_TONE[t.source]}>{t.source === "simulated-seed" ? "simulated seed" : t.source}</Badge>
                        <div className="flex gap-1">
                          <select value={t.status} onChange={(e) => updateTask(t.id, { status: e.target.value as TaskStatus })} className="rounded bg-ink-800 px-1 py-0.5 text-[11px] text-ink-200 ring-1 ring-ink-700">
                            {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                          </select>
                          <button onClick={() => setEdit(t)} className="rounded p-1 text-ink-400 hover:text-white cursor-pointer" aria-label="Edit"><Pencil size={12} /></button>
                          <button onClick={() => deleteTask(t.id)} className="rounded p-1 text-ink-400 hover:text-rose-300 cursor-pointer" aria-label="Delete"><Trash2 size={12} /></button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {edit && <TaskModal task={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function TaskModal({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { ds } = useData();
  const addTask = useGrowthStore((s) => s.addTask);
  const updateTask = useGrowthStore((s) => s.updateTask);
  const asOf = useGrowthStore((s) => s.asOf);
  const [f, setF] = useState({
    title: task?.title ?? "", description: task?.description ?? "", owner: task?.owner ?? "", campaignId: task?.campaignId ?? "",
    dueDate: task?.dueDate ?? addDays(asOf, 7), priority: task?.priority ?? "P1", status: task?.status ?? "todo",
  });
  const save = () => {
    if (!f.title.trim()) return;
    const payload = { ...f, title: f.title.trim(), owner: f.owner || "Growth Lead", campaignId: f.campaignId || null, priority: f.priority as Task["priority"], status: f.status as TaskStatus };
    if (task) updateTask(task.id, payload);
    else addTask({ ...payload, source: "manual" });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={task ? `Edit ${task.id}` : "New task"}>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><Field label="Title"><input className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field></div>
        <div className="col-span-2"><Field label="Description"><textarea rows={3} className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
        <Field label="Owner"><input className={inputCls} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} /></Field>
        <Field label="Campaign"><select className={inputCls} value={f.campaignId} onChange={(e) => setF({ ...f, campaignId: e.target.value })}><option value="">—</option>{ds?.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Due date"><input type="date" className={`${inputCls} [color-scheme:dark]`} value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
        <Field label="Priority"><select className={inputCls} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Task["priority"] })}><option>P0</option><option>P1</option><option>P2</option></select></Field>
        <Field label="Status"><select className={inputCls} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as TaskStatus })}>{COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
      </div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!f.title.trim()}>Save</Button></div>
    </Modal>
  );
}
