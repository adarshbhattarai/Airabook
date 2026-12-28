import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { LoadingRows, MessageRow, StackedCell, StackedRow, stackedHeadClass } from '@/components/admin/StackedTable';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableHead, TableHeader, TableRow, listHeadClass } from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import { getAdminUsers } from '@/services/adminUsersService';

const COLUMNS = ['User', 'Platform role', 'Account status', 'Email verification'];

const UserRow = ({ user }) => {
  const name = user.displayName || [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || 'Unnamed user';
  const role = user.systemRole === 'SYSTEM_ADMIN' || user.systemRole === 'ADMIN'
    ? 'System Admin' : user.systemRole === 'USER' ? 'User' : user.systemRole || 'Unknown';
  return (
    <StackedRow>
      <StackedCell className="max-md:pb-2">
        <div className="flex items-center gap-3">
          <Avatar className="h-8 w-8">
            <AvatarImage src={user.avatarUrl} alt={name} />
            <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="font-medium text-foreground">{name}</p>
            <p className="text-small text-muted-foreground">{user.email || 'No email recorded'}</p>
          </div>
        </div>
      </StackedCell>
      <StackedCell label="Platform role"><Badge variant="secondary">{role}</Badge></StackedCell>
      <StackedCell label="Account status">{user.status || 'Unknown'}</StackedCell>
      <StackedCell label="Email">{user.emailVerified === true ? 'Verified' : user.emailVerified === false ? 'Not verified' : 'Unknown'}</StackedCell>
    </StackedRow>
  );
};

const AdminDashboard = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const { toast } = useToast();

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setLoadError('');
      setUsers(await getAdminUsers());
    } catch (error) {
      console.error('Error fetching users:', error);
      const message = error.status === 403
        ? 'Your account does not have permission to view this user list.'
        : error.status === 401
          ? 'Your session has expired. Please sign in again.'
          : 'Unable to load users. Please try again.';
      setLoadError(message);
      toast({ title: 'Error', description: message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  return (
    <PageContent>
      <PageTitle
        title="Application users"
        description={'Registered Airabook users across Personal and Enterprise workspaces.\nUsers appear after their Firebase account is synchronized with the backend. Plan and storage reporting are not included here.'}
        actions={(
          <Button onClick={fetchUsers} variant="outline" disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {loading ? 'Refreshing…' : 'Refresh List'}
          </Button>
        )}
      />
      <Card className="overflow-hidden" aria-busy={loading}>
        <Table className="max-md:block">
          <TableHeader className={stackedHeadClass}>
            <TableRow className="hover:bg-transparent">
              {COLUMNS.map((title) => <TableHead key={title} className={`${listHeadClass} first:pl-5 last:pr-5`}>{title}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {loading ? <LoadingRows colSpan={4}>Loading users…</LoadingRows>
              : loadError ? (
                <MessageRow colSpan={4}>
                  <p role="alert" className="mb-4 text-destructive">{loadError}</p>
                  <Button variant="outline" onClick={fetchUsers}>Retry</Button>
                </MessageRow>
              ) : users.length === 0 ? <MessageRow colSpan={4}>No users found.</MessageRow>
                : users.map((user) => <UserRow key={user.id} user={user} />)}
          </TableBody>
        </Table>
      </Card>
    </PageContent>
  );
};

export default AdminDashboard;
