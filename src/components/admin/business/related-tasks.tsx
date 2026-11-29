import Link from "next/link";
import { Panel, RowList } from "@/components/admin/ui";
import { Badge } from "@/components/ui/layout";
import type { AdminLang } from "@/features/admin/dictionary";
import type { AdminShellDict } from "@/features/admin/shell-dictionary";
import { businessToday, formatShortDay } from "@/features/business/dates";
import { businessDict } from "@/features/business/dictionary";
import { relatedTasks } from "@/features/business/queries";

/**
 * Tasks attached to an order or a customer, with "New task" pre-attached (ADR-029 audit): the
 * follow-up of a record is visible where the record is, not only in Journal › Tasks.
 */
export async function RelatedTasksPanel({ saleId, customerId, lang, s, canAssign }: { saleId?: string; customerId?: string; lang: AdminLang; s: AdminShellDict; canAssign: boolean }) {
  const b = businessDict(lang);
  const today = businessToday();
  const tasks = await relatedTasks({ saleId, customerId });
  const newHref = `/admin/operations/tasks?${saleId ? `sale=${saleId}` : `customer=${customerId}`}#new`;
  return (
    <Panel
      title={s.related.tasks}
      actions={
        canAssign ? (
          <Link href={newHref} className="text-accent inline-flex min-h-8 items-center text-xs font-medium hover:underline pointer-coarse:min-h-11">
            + {s.related.newTask}
          </Link>
        ) : null
      }
    >
      <RowList
        empty={s.related.noTasks}
        items={tasks.map((task) => {
          const overdue = task.status !== "completed" && task.due_date !== null && task.due_date < today;
          return {
            key: task.id,
            href: `/admin/operations/tasks/${task.id}`,
            title: task.title,
            meta: task.due_date ? formatShortDay(task.due_date, lang) : b.priority[task.priority],
            muted: task.status === "completed",
            trailing: overdue ? (
              <Badge tone="danger">{b.tasks.overdue}</Badge>
            ) : (
              <Badge tone={task.status === "completed" ? "success" : task.status === "blocked" ? "warning" : task.status === "in_progress" ? "accent" : "neutral"}>{b.taskStatus[task.status]}</Badge>
            ),
          };
        })}
      />
    </Panel>
  );
}
