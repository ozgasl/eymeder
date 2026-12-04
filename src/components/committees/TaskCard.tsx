import Link from "next/link";
import { CalendarClock, FolderKanban, MessageSquare, Paperclip, Pencil } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { initials } from "@/components/committees/MemberPicker";
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  dueLabel,
  isOverdue,
  type TaskStatus,
} from "@/lib/committees/tasks";
import { cn } from "@/lib/utils";
import type { CommitteePerson } from "@/services/committeeService";
import type { CommitteeTask } from "@/services/committeeWorkService";

export function TaskStatusSelect({
  value,
  onChange,
  disabled,
  label,
}: {
  value: TaskStatus;
  onChange: (status: TaskStatus) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TaskStatus)} disabled={disabled}>
      <SelectTrigger className="h-8 w-full text-xs" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TASK_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {TASK_STATUS_LABELS[s]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface TaskCardProps {
  task: CommitteeTask;
  today: string;
  people: ReadonlyMap<string, CommitteePerson>;
  projectTitle?: string | null;
  /** Ek başlık satırı (ör. İşlerim'de komite adı). */
  context?: React.ReactNode;
  canChangeStatus: boolean;
  onStatusChange: (status: TaskStatus) => void;
  /** Görev sayfası (yorumlar, ekler). Verilirse başlık bu sayfaya gider. */
  href?: string;
  /** Başkan için: hızlı düzenleme (başlık yanında kalem). */
  onOpen?: () => void;
  busy?: boolean;
  /** İşlerim'de sorumlu zaten kullanıcının kendisi. */
  hideAssignees?: boolean;
}

export function TaskCard({
  task,
  today,
  people,
  projectTitle,
  context,
  canChangeStatus,
  onStatusChange,
  href,
  onOpen,
  busy,
  hideAssignees,
}: TaskCardProps) {
  const overdue = isOverdue(task, today);
  const due = task.status === "tamamlandi" ? null : dueLabel(task.due_on, today);

  return (
    <Card className={cn("shadow-sm", overdue && "border-destructive/60")}>
      <CardContent className="space-y-2 p-3">
        {context}
        {href ? (
          <div className="flex items-start gap-1">
            <Link
              href={href}
              className="block min-w-0 flex-1 rounded font-medium leading-snug hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {task.title}
            </Link>
            {onOpen && (
              <button
                type="button"
                onClick={onOpen}
                className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label={`"${task.title}" görevini düzenle`}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="block w-full text-left font-medium leading-snug hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            {task.title}
          </button>
        ) : (
          <p className="font-medium leading-snug">{task.title}</p>
        )}

        {projectTitle && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <FolderKanban className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{projectTitle}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {task.priority === "yuksek" && <Badge variant="destructive">{TASK_PRIORITY_LABELS.yuksek}</Badge>}
          {task.priority === "dusuk" && <Badge variant="outline">{TASK_PRIORITY_LABELS.dusuk}</Badge>}
          {due && (
            <span
              className={cn(
                "flex items-center gap-1 text-xs",
                overdue ? "font-medium text-destructive" : "text-muted-foreground",
              )}
            >
              <CalendarClock className="h-3 w-3" aria-hidden="true" />
              {due}
            </span>
          )}
          {!href && !!task.comment_count && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground" title={`${task.comment_count} yorum`}>
              <MessageSquare className="h-3 w-3" aria-hidden="true" />
              {task.comment_count}
              <span className="sr-only">yorum</span>
            </span>
          )}
          {!href && !!task.attachment_count && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground" title={`${task.attachment_count} dosya`}>
              <Paperclip className="h-3 w-3" aria-hidden="true" />
              {task.attachment_count}
              <span className="sr-only">dosya</span>
            </span>
          )}
        </div>

        {href && (
          <Link
            href={href}
            className="flex items-center gap-2 rounded text-xs font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex items-center gap-1">
              <MessageSquare className="h-3 w-3" aria-hidden="true" />
              {task.comment_count ?? 0}
            </span>
            <span className="flex items-center gap-1">
              <Paperclip className="h-3 w-3" aria-hidden="true" />
              {task.attachment_count ?? 0}
            </span>
            <span>Yorumlar ve dosyalar</span>
            <span className="sr-only">: &quot;{task.title}&quot; görev sayfası</span>
          </Link>
        )}

        {!hideAssignees && (
          <>
        <div className="flex items-center justify-between gap-2">
          <div className="flex -space-x-2">
            {task.assignee_ids.length === 0 && <span className="text-xs text-muted-foreground">Sorumlu yok</span>}
            {task.assignee_ids.slice(0, 4).map((id) => {
              const person = people.get(id);
              return (
                <Avatar key={id} className="h-6 w-6 border-2 border-background" title={person?.full_name ?? undefined}>
                  <AvatarImage src={person?.avatar_url ?? undefined} alt="" />
                  <AvatarFallback className="text-[10px]">{initials(person?.full_name)}</AvatarFallback>
                </Avatar>
              );
            })}
            {task.assignee_ids.length > 4 && (
              <span className="pl-3 text-xs text-muted-foreground">+{task.assignee_ids.length - 4}</span>
            )}
          </div>
        </div>
        <span className="sr-only">
          Sorumlular: {task.assignee_ids.map((id) => people.get(id)?.full_name ?? "üye").join(", ") || "yok"}
        </span>
          </>
        )}

        {canChangeStatus ? (
          <TaskStatusSelect
            value={task.status}
            onChange={onStatusChange}
            disabled={busy}
            label={`"${task.title}" görevinin durumu`}
          />
        ) : (
          <p className="text-xs text-muted-foreground">{TASK_STATUS_LABELS[task.status]}</p>
        )}
      </CardContent>
    </Card>
  );
}
