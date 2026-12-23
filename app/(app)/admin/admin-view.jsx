'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, KeyRound, Loader2, MoreVertical, Share2, ShieldCheck, Ticket, Trash2, UserX, UserCheck, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { NativeSelect } from '@/components/native-select';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Sheet, SheetContent } from '@/components/sheet';
import { useMe } from '@/lib/auth';
import {
  useAdminInvites,
  useAdminUsers,
  useCreateInvite,
  useDeleteInvite,
  useDeleteUser,
  useResetPassword,
  useUpdateUser,
} from '@/lib/queries';
import { cn } from '@/lib/utils';

function inviteStatus(inv) {
  if (inv.usedAt) return { label: `Used by ${inv.usedBy?.name || 'someone'}`, tone: 'muted' };
  if (new Date(inv.expiresAt) < new Date()) return { label: 'Expired', tone: 'muted' };
  const days = Math.ceil((new Date(inv.expiresAt) - Date.now()) / 864e5);
  return { label: `Valid for ${days} day${days === 1 ? '' : 's'}`, tone: 'active' };
}

function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      className="h-10 px-3"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error('Could not copy');
        }
      }}
    >
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {label}
    </Button>
  );
}

function Invites() {
  const { data: invites, isLoading } = useAdminInvites();
  const create = useCreateInvite();
  const remove = useDeleteInvite();
  const [note, setNote] = useState('');
  const [days, setDays] = useState('7');

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <section className="rounded-2xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Ticket className="size-4" aria-hidden /> Invites
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Friends need an invite code to create an account.</p>

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(
            { note: note.trim() || undefined, expiresInDays: Number(days) },
            {
              onSuccess: (inv) => {
                setNote('');
                toast.success(`Invite ${inv.code} created`);
              },
              onError: (err) => toast.error(err.message),
            },
          );
        }}
      >
        <Input
          value={note}
          maxLength={80}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Who is it for? (optional)"
          aria-label="Invite note"
          className="h-10 md:h-11 text-base sm:flex-1 md:text-sm"
        />
        <div className="flex gap-2">
          <div className="w-32">
            <NativeSelect aria-label="Expires in" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="1">1 day</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </NativeSelect>
          </div>
          <Button type="submit" className="h-10 md:h-11 flex-1 px-4 sm:flex-none" disabled={create.isPending}>
            {create.isPending && <Loader2 className="animate-spin" aria-hidden />}
            Create invite
          </Button>
        </div>
      </form>

      <div className="mt-4">
        {isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : !invites?.length ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No invites yet.</p>
        ) : (
          <ul className="divide-y">
            {invites.map((inv) => {
              const status = inviteStatus(inv);
              const usable = status.tone === 'active';
              return (
                <li key={inv.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className={cn('font-mono text-base font-semibold tracking-wider', !usable && 'text-muted-foreground line-through')}>
                      {inv.code}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {inv.note ? `${inv.note} · ` : ''}
                      {status.label}
                    </p>
                  </div>
                  {usable && (
                    <div className="flex gap-2">
                      <CopyButton text={inv.code} label="Code" />
                      <CopyButton text={`${origin}/register?code=${inv.code}`} label="Link" />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10"
                        aria-label={`Delete invite ${inv.code}`}
                        onClick={() => remove.mutate(inv.id, { onError: (e) => toast.error(e.message) })}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function UsersList({ meId }) {
  const { data: users, isLoading } = useAdminUsers();
  const update = useUpdateUser();
  const remove = useDeleteUser();
  const reset = useResetPassword();
  const [deleting, setDeleting] = useState(null);
  const [resetting, setResetting] = useState(null); // user to confirm a reset for
  const [tempPassword, setTempPassword] = useState(null); // { name, password } after a reset

  const act = (body, msg) =>
    update.mutate(body, { onSuccess: () => toast.success(msg), onError: (e) => toast.error(e.message) });

  return (
    <section className="rounded-2xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Users className="size-4" aria-hidden /> Users
        {users && <span className="text-sm font-normal text-muted-foreground">({users.length})</span>}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">You manage accounts. Each person&apos;s plans and history stay private.</p>
      {isLoading ? (
        <Skeleton className="mt-4 h-24 w-full" />
      ) : (
        <ul className="mt-2 divide-y">
          {users?.map((u) => {
            const isMe = u.id === meId;
            return (
              <li key={u.id} className="flex items-center gap-3 py-3">
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary',
                    !u.isActive && 'bg-muted text-muted-foreground',
                  )}
                  aria-hidden
                >
                  {u.name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="truncate">{u.name}</span>
                    {isMe && <span className="text-xs text-muted-foreground">(you)</span>}
                    {u.role === 'admin' && <Badge variant="secondary">Admin</Badge>}
                    {!u.isActive && <Badge variant="outline">Deactivated</Badge>}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                </div>
                {!isMe && (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-10" aria-label={`Actions for ${u.name}`} />}>
                      <MoreVertical className="size-5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      {u.isActive ? (
                        <DropdownMenuItem className="h-10" onClick={() => act({ id: u.id, isActive: false }, `${u.name} deactivated`)}>
                          <UserX /> Deactivate
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem className="h-10" onClick={() => act({ id: u.id, isActive: true }, `${u.name} reactivated`)}>
                          <UserCheck /> Reactivate
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        className="h-10"
                        onClick={() =>
                          act(
                            { id: u.id, role: u.role === 'admin' ? 'user' : 'admin' },
                            u.role === 'admin' ? `${u.name} is now a regular user` : `${u.name} is now an admin`,
                          )
                        }
                      >
                        <ShieldCheck /> {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
                      </DropdownMenuItem>
                      <DropdownMenuItem className="h-10" onClick={() => setResetting(u)}>
                        <KeyRound /> Reset password
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="h-10" variant="destructive" onClick={() => setDeleting(u)}>
                        <Trash2 /> Delete account
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}'s account?`}
        description="Their plans, workout history and exercises are permanently deleted. Consider deactivating instead."
        confirmLabel="Delete account"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('Account deleted');
              setDeleting(null);
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
      <ConfirmDialog
        open={!!resetting}
        onOpenChange={(o) => !o && setResetting(null)}
        title={`Reset ${resetting?.name}'s password?`}
        description="They'll be signed out on every device. You'll get a temporary password to send them, which they can change in Settings."
        confirmLabel="Reset password"
        destructive={false}
        pending={reset.isPending}
        onConfirm={() =>
          reset.mutate(resetting.id, {
            onSuccess: (password) => {
              setTempPassword({ name: resetting.name, email: resetting.email, password });
              setResetting(null);
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
      <Sheet open={!!tempPassword} onOpenChange={(o) => !o && setTempPassword(null)}>
        <SheetContent
          title="Temporary password"
          description={`Send this to ${tempPassword?.name}. It's shown only once.`}
          size="sm"
          footer={
            <Button className="h-11 w-full" onClick={() => setTempPassword(null)}>
              Done
            </Button>
          }
        >
          {tempPassword && (
            <div className="space-y-3">
              <p className="rounded-lg bg-muted px-3 py-3 text-center font-mono text-xl font-semibold tracking-wider select-all">
                {tempPassword.password}
              </p>
              <div className="flex gap-2">
                <CopyButton text={tempPassword.password} label="Copy" />
                <ShareButton
                  title="Planner sign-in"
                  text={`Your Planner password was reset. Sign in as ${tempPassword.email} with ${tempPassword.password} and change it in Settings.`}
                />
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

/** System share sheet (WhatsApp, Messages…) where supported; hidden otherwise. */
function ShareButton({ title, text }) {
  if (typeof navigator === 'undefined' || !navigator.share) return null;
  return (
    <Button
      variant="outline"
      className="h-10 px-3"
      onClick={() => navigator.share({ title, text }).catch(() => {})}
    >
      <Share2 className="size-4" aria-hidden /> Share
    </Button>
  );
}

export function AdminView() {
  const { data: me, isLoading } = useMe();
  return (
    <>
      <TopBar title="Admin" subtitle="Users & invites" size="wide" />
      <Container as="main" size="wide" className="pt-2 pb-8">
        {isLoading ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : me?.role !== 'admin' ? (
          <EmptyState icon={ShieldCheck} title="Admins only" description="You don't have access to this page." />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
            <Invites />
            <UsersList meId={me.id} />
          </div>
        )}
      </Container>
    </>
  );
}
