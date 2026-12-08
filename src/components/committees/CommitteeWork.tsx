import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarRange, Crown, GanttChart, LayoutGrid, Loader2, Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import { ProjectDialog } from "@/components/committees/ProjectDialog";
import { TaskCard } from "@/components/committees/TaskCard";
import { TaskDialog } from "@/components/committees/TaskDialog";
import { TimelineChart, type TimelineGroup } from "@/components/committees/TimelineChart";
import { useToast } from "@/hooks/use-toast";
import { formatPeriodDate } from "@/lib/committees/format";
import type { CommitteePermissions } from "@/lib/committees/permissions";
import {
  PROJECT_STATUS_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  canChangeTaskStatus,
  compareTasks,
  isOverdue,
  projectProgress,
  todayInIstanbul,
  type TaskStatus,
} from "@/lib/committees/tasks";
import type { CommitteePerson, CommitteeWithMembers } from "@/services/committeeService";
import { committeeWorkService, type CommitteeProject, type CommitteeTask } from "@/services/committeeWorkService";
import { taskLink } from "@/lib/committees/links";
import { projectTone, resolveSpan, taskTone } from "@/lib/committees/timeline";

// Komite sayfasının "Projeler" ve "Görevler" sekmeleri. <Tabs> içinde
// kullanılır; iki sekme aynı veriyi paylaştığı için tek bileşende.
// Başkan her şeyi düzenler; üye yalnızca kendi görevinin durumunu değiştirir;
// YK/DK/admin salt okur (karar 4 ve D). Asıl zorlama API route'larında.

const ALL = "__all__";
const MINE = "__mine__";
const NO_PROJECT = "__none__";

interface CommitteeWorkProps {
  committee: CommitteeWithMembers;
  periodId: string;
  userId: string;
  permissions: CommitteePermissions;
  onOpenTasks: () => void;
}

export function CommitteeWork({ committee, periodId, userId, permissions, onOpenTasks }: CommitteeWorkProps) {
  const { toast } = useToast();
  const [projects, setProjects] = useState<CommitteeProject[]>([]);
  const [tasks, setTasks] = useState<CommitteeTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>(ALL);
  const [projectView, setProjectView] = useState<"kartlar" | "cizelge">("kartlar");

  const [projectDialog, setProjectDialog] = useState<{ open: boolean; project: CommitteeProject | null }>({
    open: false,
    project: null,
  });
  const [taskDialog, setTaskDialog] = useState<{ open: boolean; task: CommitteeTask | null; projectId: string | null }>({
    open: false,
    task: null,
    projectId: null,
  });

  const today = todayInIstanbul();
  const canManage = permissions.canManageContent;

  const people = useMemo(() => {
    const map = new Map<string, CommitteePerson>();
    committee.members.forEach((m) => m.member && map.set(m.user_id, m.member));
    return map;
  }, [committee.members]);

  const projectTitles = useMemo(() => new Map(projects.map((p) => [p.id, p.title])), [projects]);

  const load = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([
        committeeWorkService.listProjects(committee.id, periodId),
        committeeWorkService.listTasks(committee.id, periodId),
      ]);
      setProjects(p);
      setTasks(t);
    } catch (e) {
      toast({ title: "Projeler yüklenemedi", description: (e as Error).message, variant: "destructive" });
    }
  }, [committee.id, periodId, toast]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const changeStatus = async (task: CommitteeTask, status: TaskStatus) => {
    setBusyTaskId(task.id);
    // İyimser güncelleme; hata olursa sunucudaki hale geri dönülür.
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, status } : t)));
    try {
      await committeeWorkService.setTaskStatus(task.id, status);
    } catch (e) {
      toast({ title: "Durum değiştirilemedi", description: (e as Error).message, variant: "destructive" });
      await load();
    } finally {
      setBusyTaskId(null);
    }
  };

  const visibleTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (filter === ALL) return true;
        if (filter === MINE) return t.assignee_ids.includes(userId);
        if (filter === NO_PROJECT) return !t.project_id;
        return t.project_id === filter;
      })
      .sort(compareTasks);
  }, [tasks, filter, userId]);

  // Zaman çizelgesi: her proje çubuğunun altında o projenin görevleri; en sonda projesiz görevler.
  const timelineGroups = useMemo<TimelineGroup[]>(() => {
    const taskRow = (t: CommitteeTask) => ({
      id: t.id,
      label: t.title,
      href: taskLink(t.id),
      kind: "task" as const,
      span: resolveSpan({ starts_on: t.starts_on, ends_on: t.due_on }),
      tone: taskTone(t, today),
      statusLabel: TASK_STATUS_LABELS[t.status],
    });
    const sortedTasks = [...tasks].sort(compareTasks);
    const groups: TimelineGroup[] = projects.map((p) => ({
      id: p.id,
      rows: [
        {
          id: p.id,
          label: p.title,
          kind: "project" as const,
          span: resolveSpan(p),
          tone: projectTone(p, today),
          statusLabel: PROJECT_STATUS_LABELS[p.status],
        },
        ...sortedTasks.filter((t) => t.project_id === p.id).map(taskRow),
      ],
    }));
    const loose = sortedTasks.filter((t) => !t.project_id);
    if (loose.length > 0) groups.push({ id: NO_PROJECT, title: "Projesiz görevler", rows: loose.map(taskRow) });
    return groups;
  }, [projects, tasks, today]);

  const openProjectTasks = (projectId: string) => {
    setFilter(projectId);
    onOpenTasks();
  };

  if (loading) {
    return (
      <>
        {["projeler", "gorevler"].map((value) => (
          <TabsContent key={value} value={value} className="mt-6">
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Yükleniyor" />
            </div>
          </TabsContent>
        ))}
      </>
    );
  }

  return (
    <>
      <TabsContent value="projeler" className="mt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1" role="group" aria-label="Görünüm">
            <Button
              variant={projectView === "kartlar" ? "default" : "outline"}
              size="sm"
              aria-pressed={projectView === "kartlar"}
              onClick={() => setProjectView("kartlar")}
            >
              <LayoutGrid className="mr-2 h-4 w-4" aria-hidden="true" />
              Kartlar
            </Button>
            <Button
              variant={projectView === "cizelge" ? "default" : "outline"}
              size="sm"
              aria-pressed={projectView === "cizelge"}
              onClick={() => setProjectView("cizelge")}
            >
              <GanttChart className="mr-2 h-4 w-4" aria-hidden="true" />
              Zaman çizelgesi
            </Button>
          </div>
          {canManage && (
            <Button onClick={() => setProjectDialog({ open: true, project: null })}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Yeni Proje
            </Button>
          )}
        </div>
        {projectView === "cizelge" ? (
          <TimelineChart
            groups={timelineGroups}
            today={today}
            emptyText="Tarihli proje ya da görev yok. Projelere başlangıç/bitiş, görevlere son tarih girildikçe burada görünür."
          />
        ) : (
          <>
            {projects.length === 0 && (
              <Card>
                <CardContent className="p-6 text-muted-foreground">Bu dönem için henüz proje yok.</CardContent>
              </Card>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {projects.map((project) => {
                const projectTasks = tasks.filter((t) => t.project_id === project.id);
                const progress = projectProgress(projectTasks);
                const overdue = projectTasks.filter((t) => isOverdue(t, today)).length;
                const owner = project.owner_id ? people.get(project.owner_id) : null;
                return (
                  <Card key={project.id} className="flex flex-col">
                    <CardHeader className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-lg leading-snug">{project.title}</CardTitle>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="-mr-2 -mt-2 shrink-0"
                            onClick={() => setProjectDialog({ open: true, project })}
                            aria-label={`"${project.title}" projesini düzenle`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant={project.status === "devam" ? "default" : "secondary"}>
                          {PROJECT_STATUS_LABELS[project.status]}
                        </Badge>
                        {overdue > 0 && <Badge variant="destructive">{overdue} gecikmiş görev</Badge>}
                      </div>
                      {project.description && <CardDescription className="line-clamp-3">{project.description}</CardDescription>}
                    </CardHeader>
                    <CardContent className="mt-auto space-y-3">
                      <div className="space-y-1 text-sm text-muted-foreground">
                        {owner && (
                          <p className="flex items-center gap-1.5">
                            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                            Sorumlu: {owner.full_name}
                          </p>
                        )}
                        {(project.starts_on || project.ends_on) && (
                          <p className="flex items-center gap-1.5">
                            <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                            {project.starts_on ? formatPeriodDate(project.starts_on) : "…"} –{" "}
                            {project.ends_on ? formatPeriodDate(project.ends_on) : "…"}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span>İlerleme</span>
                          <span className="text-muted-foreground">
                            {progress.done}/{progress.total} görev
                          </span>
                        </div>
                        <Progress value={progress.percent} aria-label={`İlerleme yüzde ${progress.percent}`} />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => openProjectTasks(project.id)}>
                          Görevleri gör
                        </Button>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setTaskDialog({ open: true, task: null, projectId: project.id })}
                          >
                            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                            Görev ekle
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </TabsContent>

      <TabsContent value="gorevler" className="mt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-full sm:w-72" aria-label="Görevleri filtrele">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tüm görevler</SelectItem>
              {permissions.isMember && <SelectItem value={MINE}>Bana atananlar</SelectItem>}
              <SelectItem value={NO_PROJECT}>Projesiz görevler</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canManage && (
            <Button
              onClick={() =>
                setTaskDialog({
                  open: true,
                  task: null,
                  projectId: filter !== ALL && filter !== MINE && filter !== NO_PROJECT ? filter : null,
                })
              }
            >
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Yeni Görev
            </Button>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {TASK_STATUSES.map((status) => {
            const column = visibleTasks.filter((t) => t.status === status);
            return (
              <section key={status} aria-labelledby={`col-${status}`} className="space-y-3 rounded-lg bg-muted/40 p-3">
                <h3 id={`col-${status}`} className="flex items-center justify-between text-sm font-semibold">
                  {TASK_STATUS_LABELS[status]}
                  <span className="rounded-full bg-background px-2 text-xs font-normal text-muted-foreground">{column.length}</span>
                </h3>
                {column.length === 0 && <p className="text-xs text-muted-foreground">Görev yok</p>}
                {column.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    today={today}
                    people={people}
                    projectTitle={task.project_id ? projectTitles.get(task.project_id) : null}
                    canChangeStatus={
                      permissions.canManageContent ||
                      (permissions.isMember &&
                        canChangeTaskStatus({ isChair: false, userId, assigneeIds: task.assignee_ids }))
                    }
                    onStatusChange={(s) => changeStatus(task, s)}
                    href={taskLink(task.id)}
                    onOpen={canManage ? () => setTaskDialog({ open: true, task, projectId: task.project_id }) : undefined}
                    busy={busyTaskId === task.id}
                  />
                ))}
              </section>
            );
          })}
        </div>
      </TabsContent>

      {canManage && (
        <>
          <ProjectDialog
            open={projectDialog.open}
            onOpenChange={(open) => setProjectDialog((d) => ({ ...d, open }))}
            project={projectDialog.project}
            members={committee.members}
            onSave={async (input) => {
              if (projectDialog.project) await committeeWorkService.updateProject(projectDialog.project.id, input);
              else await committeeWorkService.createProject(committee.id, input);
              toast({ title: "Proje kaydedildi" });
              await load();
            }}
            onDelete={(() => {
              const project = projectDialog.project;
              if (!project) return undefined;
              return async () => {
                await committeeWorkService.deleteProject(project.id);
                toast({ title: "Proje silindi" });
                if (filter === project.id) setFilter(ALL);
                await load();
              };
            })()}
          />
          <TaskDialog
            open={taskDialog.open}
            onOpenChange={(open) => setTaskDialog((d) => ({ ...d, open }))}
            task={taskDialog.task}
            pageHref={taskDialog.task ? taskLink(taskDialog.task.id) : undefined}
            defaultProjectId={taskDialog.projectId}
            projects={projects}
            members={committee.members}
            onSave={async (input) => {
              if (taskDialog.task) await committeeWorkService.updateTask(taskDialog.task.id, input);
              else await committeeWorkService.createTask(committee.id, input);
              toast({ title: "Görev kaydedildi" });
              await load();
            }}
            onDelete={(() => {
              const task = taskDialog.task;
              if (!task) return undefined;
              return async () => {
                await committeeWorkService.deleteTask(task.id);
                toast({ title: "Görev silindi" });
                await load();
              };
            })()}
          />
        </>
      )}
    </>
  );
}
