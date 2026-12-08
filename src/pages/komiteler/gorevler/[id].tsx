import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { ArrowLeft, CalendarClock, Eye, FolderKanban, Loader2, Pencil, Users } from "lucide-react";
import { SEO } from "@/components/SEO";
import { Navigation } from "@/components/Navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CommitteeAccessDenied } from "@/components/committees/CommitteeAccessDenied";
import { TaskStatusSelect } from "@/components/committees/TaskCard";
import { TaskDialog } from "@/components/committees/TaskDialog";
import { TaskAttachments, TaskComments } from "@/components/committees/TaskDiscussion";
import { useCommitteeAccess } from "@/hooks/useCommitteeAccess";
import { useToast } from "@/hooks/use-toast";
import { formatPeriodDate } from "@/lib/committees/format";
import { resolveCommitteePermissions } from "@/lib/committees/permissions";
import { canContribute } from "@/lib/committees/taskFiles";
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  canChangeTaskStatus,
  dueLabel,
  isOverdue,
  todayInIstanbul,
  type TaskStatus,
} from "@/lib/committees/tasks";
import { cn } from "@/lib/utils";
import { committeeService, type CommitteeWithMembers } from "@/services/committeeService";
import {
  committeeTaskService,
  type TaskAttachment,
  type TaskComment,
  type TaskDetail,
} from "@/services/committeeTaskService";
import { committeeWorkService, type CommitteeProject } from "@/services/committeeWorkService";

// Görev sayfası (Faz 5b): ayrıntılar, durum, yorumlar ve ekler. Bildirim
// bağlantıları buraya gelir. Görünürlük komiteyle aynı (üye, YK/DK, admin);
// düzenleme başkanda, durum başkan + sorumlularda, yorum/ek komite üyelerinde.

export default function TaskPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : null;
  const { toast } = useToast();
  const { loading: accessLoading, user, access } = useCommitteeAccess();

  const [task, setTask] = useState<TaskDetail | null>(null);
  const [committee, setCommittee] = useState<CommitteeWithMembers | null>(null);
  const [projects, setProjects] = useState<CommitteeProject[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [files, setFiles] = useState<TaskAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const today = todayInIstanbul();

  const loadDiscussion = useCallback(async () => {
    if (!id) return;
    const [c, f] = await Promise.all([committeeTaskService.listComments(id), committeeTaskService.listAttachments(id)]);
    setComments(c);
    setFiles(f);
  }, [id]);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const detail = await committeeTaskService.getTask(id);
      setTask(detail);
      if (!detail) return;
      const [{ data }, p] = await Promise.all([
        detail.committee ? committeeService.getCommitteeBySlug(detail.committee.slug, detail.period_id) : Promise.resolve({ data: null }),
        committeeWorkService.listProjects(detail.committee_id, detail.period_id),
        loadDiscussion(),
      ]);
      setCommittee(data);
      setProjects(p);
    } catch (e) {
      toast({ title: "Görev yüklenemedi", description: (e as Error).message, variant: "destructive" });
    }
  }, [id, loadDiscussion, toast]);

  useEffect(() => {
    if (accessLoading || !id) return;
    load().finally(() => setLoading(false));
  }, [accessLoading, id, load]);

  const permissions = useMemo(() => (task ? resolveCommitteePermissions(access, task.committee_id) : null), [access, task]);
  const activePeriod = !!task && task.period_id === access.period?.id;
  const canEdit = !!permissions?.canManageContent && activePeriod;
  const canStatus =
    !!task &&
    !!user &&
    activePeriod &&
    (!!permissions?.canManageContent ||
      (!!permissions?.isMember && canChangeTaskStatus({ isChair: false, userId: user.id, assigneeIds: task.assignee_ids })));
  const viewer = {
    userId: user?.id ?? "",
    isChair: !!permissions?.canManageContent,
    canContribute: !!permissions && activePeriod && canContribute(permissions),
  };
  const people = useMemo(
    () => new Map((committee?.members ?? []).map((m) => [m.user_id, m.member?.full_name ?? "İsimsiz üye"])),
    [committee],
  );

  const changeStatus = async (status: TaskStatus) => {
    if (!task) return;
    setStatusBusy(true);
    try {
      await committeeWorkService.setTaskStatus(task.id, status);
      setTask({ ...task, status });
      toast({ title: `Durum: ${TASK_STATUS_LABELS[status]}` });
    } catch (e) {
      toast({ title: "Durum değiştirilemedi", description: (e as Error).message, variant: "destructive" });
    } finally {
      setStatusBusy(false);
    }
  };

  if (accessLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const backHref = task?.committee ? `/komiteler/${encodeURIComponent(task.committee.slug)}?sekme=gorevler` : "/komiteler";
  const overdue = task ? isOverdue(task, today) : false;
  const due = task && task.status !== "tamamlandi" ? dueLabel(task.due_on, today) : null;

  return (
    <>
      <SEO title={`${task?.title ?? "Görev"} - Komiteler - Mezunlar Derneği`} description="Komite görevi" />
      <div className="min-h-screen bg-background">
        <Navigation />
        {!task || !permissions?.canView ? (
          <CommitteeAccessDenied notFound />
        ) : (
          <main className="container py-8">
            <div className="mx-auto max-w-3xl space-y-6">
              <Button asChild variant="ghost" size="sm" className="-ml-2">
                <Link href={backHref}>
                  <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
                  {task.committee?.name ?? "Komiteler"} · Görevler
                </Link>
              </Button>

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={task.status === "tamamlandi" ? "secondary" : "outline"}>{TASK_STATUS_LABELS[task.status]}</Badge>
                    {task.priority !== "normal" && (
                      <Badge variant={task.priority === "yuksek" ? "destructive" : "outline"}>
                        {TASK_PRIORITY_LABELS[task.priority]} öncelik
                      </Badge>
                    )}
                    {!permissions.isMember && (
                      <Badge variant="outline" className="gap-1">
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        Salt okunur
                      </Badge>
                    )}
                  </div>
                  <h1 className="text-3xl font-heading font-bold">{task.title}</h1>
                </div>
                {canEdit && (
                  <Button onClick={() => setEditing(true)}>
                    <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
                    Düzenle
                  </Button>
                )}
              </div>

              <Card>
                <CardContent className="space-y-3 p-4 text-sm">
                  {(task.due_on || task.starts_on) && (
                    <p className="flex flex-wrap items-center gap-2">
                      <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      {task.starts_on && <span>Başlangıç {formatPeriodDate(task.starts_on)}</span>}
                      {task.starts_on && task.due_on && <span aria-hidden="true">·</span>}
                      {task.due_on && <span>Son tarih {formatPeriodDate(task.due_on)}</span>}
                      {due && <span className={cn(overdue ? "font-medium text-destructive" : "text-muted-foreground")}>({due})</span>}
                    </p>
                  )}
                  {task.project && (
                    <p className="flex items-center gap-2">
                      <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      {task.project.title}
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <Users className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {task.assignee_ids.length === 0
                      ? "Sorumlu yok"
                      : task.assignee_ids.map((uid) => people.get(uid) ?? "Eski üye").join(", ")}
                  </p>
                  {task.description && <p className="whitespace-pre-wrap pt-1 text-muted-foreground">{task.description}</p>}
                  {canStatus && (
                    <div className="max-w-xs pt-2">
                      <TaskStatusSelect
                        value={task.status}
                        onChange={changeStatus}
                        disabled={statusBusy}
                        label={`"${task.title}" görevinin durumu`}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>

              <TaskAttachments taskId={task.id} files={files} viewer={viewer} onChanged={loadDiscussion} />
              <TaskComments taskId={task.id} comments={comments} viewer={viewer} onChanged={loadDiscussion} />
            </div>
          </main>
        )}
      </div>

      {canEdit && task && committee && (
        <TaskDialog
          open={editing}
          onOpenChange={setEditing}
          task={task}
          projects={projects}
          members={committee.members}
          onSave={async (input) => {
            await committeeWorkService.updateTask(task.id, input);
            toast({ title: "Görev kaydedildi" });
            await load();
          }}
          onDelete={async () => {
            await committeeWorkService.deleteTask(task.id);
            toast({ title: "Görev silindi" });
            router.push(backHref);
          }}
        />
      )}
    </>
  );
}
