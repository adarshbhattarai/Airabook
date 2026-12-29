import React from 'react';
import StatusDot from '@/components/app/StatusDot';
import { initialsOf, label, memberTone, nameOf } from '@/components/administration/teamDisplay';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, listCellClass, listHeadClass } from '@/components/ui/table';
import { canChangeEnterpriseMemberRole, canManageEnterpriseMember } from '@/services/enterpriseTeamPolicy';

const actionClass = 'text-muted-foreground';

/** The members of a workspace with the actions the signed-in person may take on each. */
const MembersTable = ({ members, account, actorUserId, disabled, openAction }) => (
  <Card className="overflow-hidden">
    <Table className="min-w-[680px] text-left">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={listHeadClass}>Member</TableHead><TableHead className={listHeadClass}>Role</TableHead>
          <TableHead className={listHeadClass}>Status</TableHead><TableHead className={listHeadClass}>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((member) => (
          <TableRow key={member.userId} className="hover:bg-accent">
            <TableCell className={`${listCellClass} py-2`}>
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-selected text-tiny font-medium text-foreground">{initialsOf(member)}</span>
                <span className="min-w-0">
                  <span className="block break-words font-medium text-foreground">{nameOf(member)}{member.userId === actorUserId ? ' (you)' : ''}</span>
                  <span className="block break-words text-small text-muted-foreground">{member.email}</span>
                </span>
              </div>
            </TableCell>
            <TableCell className={listCellClass}>{label(member.role)}</TableCell>
            <TableCell className={listCellClass}><StatusDot tone={memberTone(member.status)}>{label(member.status)}</StatusDot></TableCell>
            <TableCell className={listCellClass}>
              <div className="-ml-2.5 flex flex-wrap items-center">
                {canChangeEnterpriseMemberRole(account?.role, member) && <Button size="sm" variant="ghost" className={actionClass} disabled={disabled} onClick={() => openAction('role', member)}>Change role</Button>}
                {canManageEnterpriseMember(account?.role, member) && <>
                  <Button size="sm" variant="ghost" className={actionClass} disabled={disabled} onClick={() => openAction(member.status === 'ACTIVE' ? 'suspend' : 'restore', member)}>{member.status === 'ACTIVE' ? 'Suspend' : 'Restore'}</Button>
                  <Button size="sm" variant="ghost" className={`${actionClass} hover:text-destructive`} disabled={disabled} onClick={() => openAction('remove', member)}>Remove</Button>
                </>}
                {member.role === 'OWNER' && <span className="px-2.5 text-small text-muted-foreground">Protected owner</span>}
                {member.status === 'REMOVED' && <span className="px-2.5 text-small text-muted-foreground">Requires a new invitation</span>}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
    {members.length === 0 && <p className="p-8 text-center text-control text-muted-foreground">No members match this filter.</p>}
  </Card>
);

export default MembersTable;
