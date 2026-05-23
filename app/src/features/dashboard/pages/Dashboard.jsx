import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  MenuItem,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useDispatch, useSelector } from 'react-redux';
import { useAuth } from '../../../context/AuthContext';
import { EmptyState, LoadingState, PageHeader } from '../../../components/ui/index.js';
import { setUserSearch } from '../../../store/slices/dashboardSlice';

const sectionPaperSx = {
  p: { xs: 2, sm: 3 },
  borderRadius: 2,
  border: '1px solid',
  borderColor: 'divider',
  boxShadow: 'none',
};

const kpiCardSx = {
  height: '100%',
  borderRadius: 2,
  border: '1px solid',
  borderColor: 'divider',
  boxShadow: 'none',
  transition: 'border-color 0.2s, box-shadow 0.2s',
  '&:hover': {
    borderColor: 'primary.light',
    boxShadow: 1,
  },
};

const DASHBOARD_SUMMARY_QUERY = gql`
  query DashboardSummary {
    dashboardSummary {
      totalVehicles
      userBalance
    }
  }
`;

const Dashboard = () => {
  const PRIMARY_ADMIN_EMAIL = 'anthonygerges9@gmail.com';
  const navigate = useNavigate();
  const { auth, signIn, signOut, getAuthHeaders } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [balanceInputs, setBalanceInputs] = useState({});
  const [savingUserId, setSavingUserId] = useState(null);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUser, setNewUser] = useState({
    user_email: '',
    user_password: '',
    user_first_name: '',
    user_last_name: '',
    user_phone: '',
    role: 'user',
  });
  const dispatch = useDispatch();
  const userSearch = useSelector((state) => state.dashboard.userSearch);
  const syncTick = useSelector((state) => state.dashboard.syncTick);
  const usersSyncTick = useSelector((state) => state.dashboard.usersSyncTick);
  const vehiclesSyncTick = useSelector((state) => state.dashboard.vehiclesSyncTick);
  const ticketsSyncTick = useSelector((state) => state.dashboard.ticketsSyncTick);
  const paymentsSyncTick = useSelector((state) => state.dashboard.paymentsSyncTick);
  const dashboardSyncTick = useSelector((state) => state.dashboard.dashboardSyncTick);
  const [balanceMessage, setBalanceMessage] = useState('');
  const [balanceError, setBalanceError] = useState('');
  const { data: graphData } = useQuery(DASHBOARD_SUMMARY_QUERY, {
    skip: !auth?.token
  });

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/dashboard/summary', {
          headers : { ...getAuthHeaders() },
        });
        const payload = await res.json().catch(() => ({}));
        if(!res.ok){
          setError(payload?.message || 'Failed to load dashboard data.');
          return;
        }
        setData(payload);

      }catch{
        setError('Failed to load dashboard data');
      }finally{
        setLoading(false);
      }
    };
    load();
  }, [getAuthHeaders]);

  useEffect(() => {
    const load = async () => {
      if (!auth?.token) {
        setLoading(false);
        setError('Please login to access dashboard.');
        navigate('/login');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/dashboard/summary', {
          headers: { ...getAuthHeaders() },
        });
        const payload = await res.json().catch(() => ({}));
        if (res.status === 401) {
          signOut();
          navigate('/login');
          return;
        }
        if (!res.ok) {
          setError(payload?.message || 'Failed to load dashboard data.');
          return;
        }
        setData(payload);
      } catch {
        setError('Failed to load dashboard data.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [
    auth?.token,
    getAuthHeaders,
    navigate,
    signOut,
    syncTick,
    usersSyncTick,
    vehiclesSyncTick,
    ticketsSyncTick,
    paymentsSyncTick,
    dashboardSyncTick,
  ]);

  const normalizedEmail = String(
    auth?.user_email || auth?.email || data?.account?.user_email || data?.account?.email || ''
  )
    .trim()
    .toLowerCase();
  const isPrimaryAdminEmail = normalizedEmail === PRIMARY_ADMIN_EMAIL;
  const canManageUsers = isPrimaryAdminEmail || data?.admin_actions_enabled;
  const currentRole = String(auth?.role || data?.account?.role || '').toLowerCase();
  const isProtectedRoleForSubAdmin = (role) => {
    if (currentRole !== 'sub_admin') return false;
    const normalized = String(role || '').toLowerCase();
    return normalized === 'admin' || normalized === 'sub_admin';
  };

  useEffect(() => {
    if (currentRole === 'sub_admin') {
      setNewUser((prev) => (prev.role === 'user' ? prev : { ...prev, role: 'user' }));
    }
  }, [currentRole]);

  useEffect(() => {
    const loadUsers = async () => {
      if (!canManageUsers) return;
      setUsersLoading(true);
      setBalanceError('');
      try {
        const res = await fetch('/api/users', {
          headers: { ...getAuthHeaders() },
        });
        const payload = await res.json().catch(() => ([]));
        if (!res.ok) {
          setBalanceError(payload?.message || 'Failed to load users.');
          return;
        }
        setUsers(Array.isArray(payload) ? payload : []);
      } catch {
        setBalanceError('Failed to load users.');
      } finally {
        setUsersLoading(false);
      }
    };
    loadUsers();
  }, [canManageUsers, getAuthHeaders, syncTick, usersSyncTick, dashboardSyncTick]);

  const handleAddBalance = async (user) => {
    const rawAmount = balanceInputs[user.id];
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setBalanceError('Enter a valid amount greater than 0.');
      setBalanceMessage('');
      return;
    }

    const confirmed = window.confirm(`Add $${amount} to ${user.user_email}?`);
    if (!confirmed) return;

    setSavingUserId(user.id);
    setBalanceError('');
    setBalanceMessage('');
    try {
      const res = await fetch(`/api/users/${user.id}/balance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ amount }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBalanceError(payload?.message || 'Failed to update user balance.');
        return;
      }

      const targetId = Number(user.id);
      const newBalance = Number(payload.account_balance);

      setUsers((prev) =>
        prev.map((u) => (Number(u.id) === targetId ? { ...u, ...payload } : u)),
      );
      setBalanceInputs((prev) => ({ ...prev, [user.id]: '' }));
      setBalanceMessage(`Added $${amount} to ${payload.user_email}. New balance: $${payload.account_balance}.`);

      if (auth?.token && Number(auth.id) === targetId && Number.isFinite(newBalance)) {
        signIn({
          ...auth,
          ...payload,
          token: auth.token,
          account_balance: newBalance,
        });
        setData((prev) => {
          if (!prev?.account) return prev;
          return {
            ...prev,
            account: { ...prev.account, account_balance: newBalance },
          };
        });
      }
    } catch {
      setBalanceError('Failed to update user balance.');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleRemoveUser = async (user) => {
    const confirmed = window.confirm(`Remove user ${user.user_email}? This cannot be undone.`);
    if (!confirmed) return;

    setDeletingUserId(user.id);
    setBalanceError('');
    setBalanceMessage('');
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: 'DELETE',
        headers: {
          ...getAuthHeaders(),
        },
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        setBalanceError(payload?.message || 'Failed to remove user.');
        return;
      }

      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setBalanceMessage(`User ${user.user_email} removed.`);

      if (Number(user.id) === Number(auth?.id)) {
        signOut();
        navigate('/login');
        return;
      }
    } catch {
      setBalanceError('Failed to remove user.');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setBalanceError('');
    setBalanceMessage('');
    if (!newUser.user_email || !newUser.user_first_name || !newUser.user_last_name || !newUser.user_phone) {
      setBalanceError('Email, first name, last name, and phone are required.');
      return;
    }
    if (newUser.user_password && newUser.user_password.length < 8) {
      setBalanceError('Password must be at least 8 characters.');
      return;
    }

    setCreatingUser(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          ...newUser,
          user_email: String(newUser.user_email).trim().toLowerCase(),
          role: currentRole === 'sub_admin' ? 'user' : newUser.role || 'user',
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBalanceError(payload?.message || 'Failed to create user.');
        return;
      }
      setUsers((prev) => [payload, ...prev]);
      setNewUser({
        user_email: '',
        user_password: '',
        user_first_name: '',
        user_last_name: '',
        user_phone: '',
        role: 'user',
      });
      setBalanceMessage(`User ${payload.user_email} created.`);
    } catch {
      setBalanceError('Failed to create user.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleRemoveBalance = async (user) => {
    const rawAmount = balanceInputs[user.id];
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setBalanceError('Enter a valid amount greater than 0.');
      setBalanceMessage('');
      return;
    }

    const confirmed = window.confirm(`Remove $${amount} from ${user.user_email}?`);
    if (!confirmed) return;

    setSavingUserId(user.id);
    setBalanceError('');
    setBalanceMessage('');
    try {
      const res = await fetch(`/api/users/${user.id}/balance/remove`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ amount }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBalanceError(payload?.message || 'Failed to deduct user balance.');
        return;
      }

      const targetId = Number(user.id);
      const newBalance = Number(payload.account_balance);
      setUsers((prev) =>
        prev.map((u) => (Number(u.id) === targetId ? { ...u, ...payload } : u)),
      );
      setBalanceInputs((prev) => ({ ...prev, [user.id]: '' }));
      setBalanceMessage(`Removed $${amount} from ${payload.user_email}. New balance: $${payload.account_balance}.`);

      if (auth?.token && Number(auth.id) === targetId && Number.isFinite(newBalance)) {
        signIn({
          ...auth,
          ...payload,
          token: auth.token,
          account_balance: newBalance,
        });
        setData((prev) => {
          if (!prev?.account) return prev;
          return {
            ...prev,
            account: { ...prev.account, account_balance: newBalance },
          };
        });
      }
    } catch {
      setBalanceError('Failed to deduct user balance.');
    } finally {
      setSavingUserId(null);
    }
  };

  if (loading) {
    return <LoadingState message="Loading your dashboard…" />;
  }

  if (error) {
    return (
      <Alert
        severity="error"
        sx={{ borderRadius: 2 }}
        action={
          <Button color="inherit" size="small" onClick={() => window.location.reload()}>
            Retry
          </Button>
        }
      >
        {error}
      </Alert>
    );
  }
  

  const kpis = data?.kpis || {};
  const recentPayments = data?.own_recent_payments || [];
  const paidTickets = recentPayments.filter((p) => p.ticket_status === 'paid');
  const normalizeSearch = (value) => String(value || '').toLowerCase().replace(/\s+/g, '');
  const filteredUsers = users.filter((u) => {
    const q = normalizeSearch(userSearch);
    if (!q) return true;
    const fullName = normalizeSearch(`${u.user_first_name || ''} ${u.user_last_name || ''}`);
    const email = normalizeSearch(u.user_email);
    const phone = normalizeSearch(u.user_phone);
    const userId = String(u.id || '');
    return email.includes(q) || fullName.includes(q) || phone.includes(q) || userId.includes(q);
  });

  const allVehicles = data?.all_vehicles_searched || [];
  const recentSearches = data?.own_recent_searches || [];
  const displayedBalance =
    data?.account?.account_balance ??
    auth?.account_balance ??
    graphData?.dashboardSummary?.userBalance ??
    0;

  return (
    <Stack spacing={3} sx={{ width: '100%' }}>
      <PageHeader
        title="Dashboard"
        subtitle={`Overview of your account, tickets, and ${data?.admin_actions_enabled ? 'admin tools' : 'activity'}.`}
      />

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <Card sx={kpiCardSx}>
            <CardContent>
              {data?.admin_actions_enabled ? (
                <>
                  <Typography variant="overline" color="text.secondary" fontWeight={600}>
                    Total vehicles
                  </Typography>
                  <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5 }}>
                    {graphData?.dashboardSummary?.totalVehicles ?? kpis.total_vehicles ?? 0}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Registered in the system
                  </Typography>
                </>
              ) : (
                <>
                  <Typography variant="overline" color="text.secondary" fontWeight={600}>
                    Plates you resolved today
                  </Typography>
                  <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5 }}>
                    {kpis.vehicles_searched_today ?? 0}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Distinct plates resolved today on Home
                  </Typography>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <Card sx={kpiCardSx}>
            <CardContent>
              <Typography variant="overline" color="text.secondary" fontWeight={600}>
                {data?.admin_actions_enabled ? 'Payments today (all users)' : 'Your payments today'}
              </Typography>
              <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5 }}>
                {kpis.paid_today_count ?? 0}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {data?.admin_actions_enabled
                  ? 'Completed ticket payments today by every account (users, sub-admins, admins)'
                  : 'Completed payments you made today'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <Card sx={kpiCardSx}>
            <CardContent>
              <Typography variant="overline" color="text.secondary" fontWeight={600}>
                {data?.admin_actions_enabled ? 'Amount paid today (all users)' : 'Amount you paid today'}
              </Typography>
              <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5 }}>
                ${kpis.paid_today_amount ?? 0}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {data?.admin_actions_enabled
                  ? 'Sum of today’s completed payments across all roles'
                  : 'Total from your account today'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Paper sx={sectionPaperSx}>
        <Typography variant="h6" fontWeight={600} sx={{ mb: 0.5 }}>
          Recent plate lookups
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Your latest searches with one-click re-search.
        </Typography>
        <TableContainer sx={{ maxHeight: 320, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Plate</TableCell>
                <TableCell>Searched on</TableCell>
                <TableCell align="right">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {recentSearches.map((row) => (
                <TableRow key={`search-${row.search_id}`} hover>
                  <TableCell>
                    <Typography component="span" fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {row.plate_number}
                    </Typography>
                  </TableCell>
                  <TableCell>{row.searched_at ? new Date(row.searched_at).toLocaleString() : '—'}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => navigate(`/?plate=${encodeURIComponent(String(row.plate_number || ''))}`)}
                    >
                      Search again
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!recentSearches.length ? (
                <TableRow>
                  <TableCell colSpan={3}>
                    <EmptyState message="No recent lookups yet." minHeight={96} />
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper sx={sectionPaperSx}>
        <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
          Your account
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} flexWrap="wrap">
          <Box>
            <Typography variant="caption" color="text.secondary" display="block">
              Email
            </Typography>
            <Typography fontWeight={500}>{data?.account?.user_email || '—'}</Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" display="block">
              Balance
            </Typography>
            <Typography fontWeight={600} color="primary.main">
              ${displayedBalance}
            </Typography>
          </Box>
        </Stack>
      </Paper>

      <Paper sx={sectionPaperSx}>
        <Typography variant="h6" fontWeight={600} sx={{ mb: 0.5 }}>
          Paid tickets
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Tickets you paid through your account.
        </Typography>
        <TableContainer sx={{ maxHeight: 360, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Ticket</TableCell>
                <TableCell>Vehicle ID</TableCell>
                <TableCell>Vehicle plate</TableCell>
                <TableCell>Description</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Paid on</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paidTickets.map((p) => (
                <TableRow key={`paid-${p.payment_id}`} hover>
                  <TableCell>{p.ticket_id}</TableCell>
                  <TableCell>{p.vehicle_id}</TableCell>
                  <TableCell>
                    <Typography component="span" fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {p.plate_number ?? '—'}
                    </Typography>
                  </TableCell>
                  <TableCell>{p.ticket_description}</TableCell>
                  <TableCell align="right">${p.ticket_amount}</TableCell>
                  <TableCell>
                    <Chip label={p.ticket_status} size="small" color="success" variant="outlined" />
                  </TableCell>
                  <TableCell>
                    {p.payment_created_at ? new Date(p.payment_created_at).toLocaleString() : '—'}
                  </TableCell>
                </TableRow>
              ))}
              {!paidTickets.length ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <EmptyState message="No paid tickets yet." minHeight={96} />
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {canManageUsers ? (
        <Paper sx={sectionPaperSx}>
          <Typography variant="h6" fontWeight={600} sx={{ mb: 0.5 }}>
            All vehicles
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Every vehicle on file (plate, make, color, year).
          </Typography>
          <TableContainer sx={{ maxHeight: 400, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Plate</TableCell>
                  <TableCell>Make</TableCell>
                  <TableCell>Color</TableCell>
                  <TableCell>Year</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {allVehicles.map((v) => {
                  
                  if(v.make === 'mercedes'){
                      return (
<TableRow key={`vehicle-${v.vehicle_id}`} hover>
                    <TableCell>{v.vehicle_id}</TableCell>
                    <TableCell>
                      <Typography component="span" fontWeight={600} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {v.plate_number ?? '—'}
                      </Typography>
                    </TableCell>
                    <TableCell>{v.make ?? '—'}</TableCell>
                    <TableCell>{v.color ?? v.model ?? '—'}</TableCell>
                    <TableCell>{v.year ?? '—'}</TableCell>
                  </TableRow>                      )
                  }
                }
                  
                  
                )}
                  {!allVehicles.length ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <EmptyState message="No vehicles yet." minHeight={96} />
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      ) : null}

      {canManageUsers ? (
        <Paper sx={sectionPaperSx}>
          <Typography variant="h6" fontWeight={600} sx={{ mb: 0.5 }}>
            User management
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Search users, add balance, or remove accounts.
          </Typography>
          <Stack
            component="form"
            onSubmit={handleCreateUser}
            direction={{ xs: 'column', md: 'row' }}
            spacing={1}
            sx={{ mb: 2 }}
          >
            <TextField
              size="small"
              label="Email"
              value={newUser.user_email}
              onChange={(e) => setNewUser((prev) => ({ ...prev, user_email: e.target.value }))}
            />
            <TextField
              size="small"
              label="Password (optional)"
              type="password"
              value={newUser.user_password}
              onChange={(e) => setNewUser((prev) => ({ ...prev, user_password: e.target.value }))}
            />
            <TextField
              size="small"
              label="First name"
              value={newUser.user_first_name}
              onChange={(e) => setNewUser((prev) => ({ ...prev, user_first_name: e.target.value }))}
            />
            <TextField
              size="small"
              label="Last name"
              value={newUser.user_last_name}
              onChange={(e) => setNewUser((prev) => ({ ...prev, user_last_name: e.target.value }))}
            />
            <TextField
              size="small"
              label="Phone"
              value={newUser.user_phone}
              onChange={(e) => setNewUser((prev) => ({ ...prev, user_phone: e.target.value }))}
            />
            <TextField
              size="small"
              select
              label="Role"
              value={newUser.role}
              onChange={(e) => setNewUser((prev) => ({ ...prev, role: e.target.value }))}
              sx={{ minWidth: 140 }}
              disabled={currentRole === 'sub_admin'}
              helperText={currentRole === 'sub_admin' ? 'Sub-admins can only create user accounts.' : ' '}
            >
              <MenuItem value="user">User</MenuItem>
              {currentRole !== 'sub_admin' ? <MenuItem value="sub_admin">Sub-admin</MenuItem> : null}
              {currentRole !== 'sub_admin' ? <MenuItem value="admin">Admin</MenuItem> : null}
            </TextField>
            <Button type="submit" variant="contained" disabled={creatingUser}>
              {creatingUser ? 'Creating…' : 'Add user'}
            </Button>
          </Stack>
          <TextField
            size="small"
            fullWidth
            label="Search users"
            placeholder="Email, name, phone, or user ID"
            value={userSearch}
            onChange={(e) => dispatch(setUserSearch(e.target.value))}
            sx={{ mb: 2, maxWidth: 480 }}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Showing {filteredUsers.length} of {users.length} user(s)
          </Typography>
          {balanceError ? <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>{balanceError}</Alert> : null}
          {balanceMessage ? <Alert severity="success" sx={{ mb: 2, borderRadius: 2 }}>{balanceMessage}</Alert> : null}
          {usersLoading ? (
            <LoadingState message="Loading users…" minHeight={140} />
          ) : (
            <TableContainer sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>User</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell align="right">Balance</TableCell>
                    <TableCell>Add amount</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredUsers.map((u) => (
                    <TableRow key={u.id} hover>
                      <TableCell>{u.user_email}</TableCell>
                      <TableCell>{String(u.role || 'user').replace('_', ' ')}</TableCell>
                      <TableCell align="right">${u.account_balance ?? 0}</TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          label="Amount"
                          value={balanceInputs[u.id] ?? ''}
                          onChange={(e) => setBalanceInputs((prev) => ({ ...prev, [u.id]: e.target.value }))}
                          sx={{ maxWidth: 120 }}
                          inputProps={{ min: 1, step: 1 }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap">
                          <Button
                            variant="contained"
                            size="small"
                            disabled={
                              savingUserId === u.id ||
                              deletingUserId === u.id ||
                              isProtectedRoleForSubAdmin(u.role)
                            }
                            onClick={() => handleAddBalance(u)}
                          >
                            {savingUserId === u.id ? 'Adding…' : 'Add balance'}
                          </Button>

                          
 
                          <Button
                            variant="outlined"
                            size="small"
                            disabled={
                              savingUserId === u.id ||
                              deletingUserId === u.id ||
                              isProtectedRoleForSubAdmin(u.role)
                            }
                            onClick={() => handleRemoveBalance(u)}
                          >
                            {savingUserId === u.id ? 'Updating…' : 'Remove balance'}
                          </Button>
                          <Button
                            variant="outlined"
                            color="error"
                            size="small"
                            disabled={
                              deletingUserId === u.id ||
                              isProtectedRoleForSubAdmin(u.role)
                            }
                            onClick={() => handleRemoveUser(u)}
                          >
                            {deletingUserId === u.id ? 'Removing…' : 'Remove'}
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!filteredUsers.length ? (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <EmptyState message="No users found." minHeight={96} />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      ) : null}
    </Stack>
  );
};

export default Dashboard;
