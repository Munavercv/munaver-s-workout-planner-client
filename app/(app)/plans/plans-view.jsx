'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Copy,
  LayoutTemplate,
  ListChecks,
  Loader2,
  MoreVertical,
  Plus,
  Power,
  PowerOff,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TopBar } from '@/components/top-bar';
import { Container } from '@/components/container';
import { EmptyState } from '@/components/empty-state';
import { Sheet, SheetContent } from '@/components/sheet';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { SessionTypeBadge } from '@/components/session-type-badge';
import { WeekDots } from '@/components/week-dots';
import { FormField, fieldClass } from '@/components/form-field';
import {
  useActivatePlan,
  useCopyTemplate,
  useCreatePlan,
  useDeactivatePlan,
  useDeletePlan,
  useDuplicatePlan,
  usePlans,
  useStats,
  useTemplates,
} from '@/lib/queries';
import { WEEKDAYS_SHORT, WEEK_ORDER, planSummary } from '@/lib/format';
import { weekGoalReached } from '@/lib/game';
import { cn } from '@/lib/utils';

const newPlanSchema = z.object({
  name: z.string().trim().min(1, 'Give your plan a name').max(80),
  description: z.string().trim().max(300).optional(),
});

function NewPlanSheet({ open, onOpenChange }) {
  const router = useRouter();
  const createPlan = useCreatePlan();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(newPlanSchema), defaultValues: { name: '', description: '' } });

  const onSubmit = (values) =>
    createPlan.mutate(values, {
      onSuccess: ({ plan }) => {
        reset();
        onOpenChange(false);
        router.push(`/plans/${plan.id}`);
      },
      onError: (e) => toast.error(e.message),
    });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="New plan" description="You'll add sessions for each weekday next.">
        <form id="new-plan" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormField id="plan-name" label="Name" error={errors.name?.message}>
            <Input id="plan-name" placeholder="e.g. 5K training" className={fieldClass} {...register('name')} />
          </FormField>
          <FormField id="plan-desc" label="Description (optional)">
            <Textarea id="plan-desc" rows={3} className="text-base md:text-sm" {...register('description')} />
          </FormField>
          <Button type="submit" form="new-plan" className="h-10 md:h-11 w-full" disabled={createPlan.isPending}>
            {createPlan.isPending && <Loader2 className="animate-spin" aria-hidden />}
            Create and edit
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function WeekStrip({ plan }) {
  return (
    <div className="grid grid-cols-7 gap-1" aria-label="Training days">
      {WEEK_ORDER.map((wd) => {
        const count = plan.days.find((d) => d.weekday === wd)?.sessions.length || 0;
        return (
          <div key={wd} className="text-center">
            <div className="text-[10px] uppercase text-muted-foreground">{WEEKDAYS_SHORT[wd].slice(0, 2)}</div>
            <div
              className={cn('mx-auto mt-1 h-1.5 w-full max-w-6 rounded-full', count ? 'bg-primary' : 'bg-muted')}
              title={`${WEEKDAYS_SHORT[wd]}: ${count ? `${count} session${count > 1 ? 's' : ''}` : 'rest'}`}
            />
          </div>
        );
      })}
    </div>
  );
}

/** The active plan's week as it's really going, instead of just its training days. */
function ActiveWeek({ plan }) {
  const { data: stats } = useStats();
  if (!stats) return <WeekStrip plan={plan} />;
  const { planned, completed } = stats.thisWeek;
  return (
    <div>
      <p className="mb-3 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">This week</span>
        <span className={cn('font-medium', weekGoalReached(stats) && 'text-primary')}>
          {!planned ? 'Nothing planned' : weekGoalReached(stats) ? 'Goal reached' : `${completed} of ${planned} done`}
        </span>
      </p>
      <WeekDots date={stats.today} />
    </div>
  );
}

function TemplatesSheet({ open, onOpenChange }) {
  const router = useRouter();
  const { data: templates, isLoading } = useTemplates(open);
  const copy = useCopyTemplate();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="Start from a template" description="Makes your own copy. Edit it however you like." size="lg">
        {isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : !templates?.length ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No templates yet.</p>
        ) : (
          <ul className="space-y-3">
            {templates.map((t) => {
              const { trainingDays, sessions } = planSummary(t);
              const types = [...new Set(t.days.flatMap((d) => d.sessions.map((s) => s.type)))];
              return (
                <li key={t.id} className="space-y-3 rounded-xl border p-4">
                  <div>
                    <h3 className="font-semibold">{t.name}</h3>
                    {t.description && <p className="mt-1 text-sm text-muted-foreground">{t.description}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {trainingDays} days/week · {sessions} sessions{t.author ? ` · by ${t.author}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {types.map((type) => (
                      <SessionTypeBadge key={type} type={type} />
                    ))}
                  </div>
                  <WeekStrip plan={t} />
                  <Button
                    className="h-11 w-full"
                    variant="outline"
                    disabled={copy.isPending}
                    onClick={() =>
                      copy.mutate(t.id, {
                        onSuccess: ({ plan }) => {
                          toast.success(`"${plan.name}" added to your plans`);
                          onOpenChange(false);
                          router.push(`/plans/${plan.id}`);
                        },
                        onError: (e) => toast.error(e.message),
                      })
                    }
                  >
                    Use this template
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}

function PlanCard({ plan, onDelete }) {
  const activate = useActivatePlan();
  const deactivate = useDeactivatePlan();
  const duplicate = useDuplicatePlan();
  const { trainingDays, sessions } = planSummary(plan);

  const run = (mutation, arg, msg) =>
    mutation.mutate(arg, { onSuccess: () => toast.success(msg), onError: (e) => toast.error(e.message) });

  return (
    <li className={cn('relative rounded-2xl border bg-card p-4 transition-colors hover:border-foreground/20', plan.isActive && 'border-primary/50')}>
      <Link href={`/plans/${plan.id}`} className="absolute inset-0 rounded-2xl" aria-label={`Edit ${plan.name}`} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 break-words font-semibold leading-snug">{plan.name}</h2>
          {(plan.isActive || plan.isTemplate) && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {plan.isActive && <Badge>Active</Badge>}
              {plan.isTemplate && <Badge variant="secondary">Template</Badge>}
            </div>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            {trainingDays} training day{trainingDays === 1 ? '' : 's'} · {sessions} session{sessions === 1 ? '' : 's'}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon" className="relative z-10 -mr-2 -mt-1 size-10" aria-label="Plan actions" />
            }
          >
            <MoreVertical className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {plan.isActive ? (
              <DropdownMenuItem className="h-10" onClick={() => run(deactivate, plan.id, 'Plan deactivated')}>
                <PowerOff /> Deactivate
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem className="h-10" onClick={() => run(activate, plan.id, `"${plan.name}" is now active`)}>
                <Power /> Set as active
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className="h-10" onClick={() => run(duplicate, plan.id, 'Plan duplicated')}>
              <Copy /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="h-10" variant="destructive" onClick={() => onDelete(plan)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {plan.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{plan.description}</p>}
      <div className="mt-4">
        {plan.isActive ? <ActiveWeek plan={plan} /> : <WeekStrip plan={plan} />}
      </div>
    </li>
  );
}

export function PlansView() {
  const { data: plans, isLoading } = usePlans();
  const { data: templates } = useTemplates();
  const [newOpen, setNewOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const deletePlan = useDeletePlan();

  const hasTemplates = templates?.length > 0;

  return (
    <>
      <TopBar
        title="My plans"
        size="wide"
        actions={
          plans?.length > 0 && (
            <Button className="h-10 px-3" onClick={() => setNewOpen(true)}>
              <Plus className="size-4" aria-hidden /> <span className="hidden sm:inline">New plan</span>
              <span className="sm:hidden">New</span>
            </Button>
          )
        }
      />
      <Container as="main" size="wide" className="pt-2 pb-8">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : !plans?.length ? (
          <EmptyState
            icon={ListChecks}
            title="Create your first plan"
            description="Write your weekly plan once: sessions for each day, with sets, reps or time."
            action={
              <div className="space-y-2">
                <Button className="h-11 w-full" onClick={() => setNewOpen(true)}>
                  <Plus aria-hidden /> Create a plan
                </Button>
                {hasTemplates && (
                  <Button variant="outline" className="h-11 w-full" onClick={() => setTemplatesOpen(true)}>
                    <LayoutTemplate aria-hidden /> Start from a template
                  </Button>
                )}
              </div>
            }
          />
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {plans.map((p) => (
                <PlanCard key={p.id} plan={p} onDelete={setToDelete} />
              ))}
            </ul>
            {hasTemplates && (
              <button
                type="button"
                onClick={() => setTemplatesOpen(true)}
                className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground hover:bg-muted hover:text-foreground md:w-auto md:px-6"
              >
                <LayoutTemplate className="size-4" aria-hidden /> Browse templates
              </button>
            )}
          </>
        )}
      </Container>

      <NewPlanSheet open={newOpen} onOpenChange={setNewOpen} />
      <TemplatesSheet open={templatesOpen} onOpenChange={setTemplatesOpen} />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete "${toDelete?.name}"?`}
        description="Your workout history is kept. This can't be undone."
        pending={deletePlan.isPending}
        onConfirm={() =>
          deletePlan.mutate(toDelete.id, {
            onSuccess: () => {
              toast.success('Plan deleted');
              setToDelete(null);
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </>
  );
}
